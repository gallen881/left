"""Render the desk homepage from a scene file.

The scene file (see scene/default.json) is the single source of truth that the
owner's editor will write. This script builds the room, desk, bulletin board and
every content object from it at 1:12 miniature scale, so a real lens and aperture
give the shallow depth of field of miniature photography, and writes:

  desk.png, board.png       beauty renders (Cycles) for the two views
  tools.png                 a crop of the desk view with the locked drawer pulled open (owner only)
  bare.png                  a crop of the desk top with nothing on it (behind things being moved)
  <view>-<time>.png         instead of these, when the light follows the clock: every view in the light of every time of day
  proof-*.png, proof.json   what the owner's paint and light tools preview with: every light on its own,
                            which surface each pixel belongs to, and the grain of every material on offer
  ids-desk.png, ids-tools.png  flat object-index renders at 2x (Workbench, no AA), drawer locked / open
  manifest.raw.json         per-object index colours, blur radius, board corners

scripts/render.mjs turns these into the shipped images, masks and hit map.

  blender -b -P render/render_scene.py -- --scene scene/default.json \
      --out data/renders/<version>/raw --res 1440x900 --samples 96 --denoise 1
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
import OpenImageIO as oiio
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import device
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
args = {"scene": "scene/default.json", "out": "data/renders/dev/raw", "res": "1440x900",
        "samples": "96", "denoise": "1", "views": "desk,board,tools,bare", "overscan": "1.2", "crop": "",
        # for the "proof" view: {"suns": {time: sun}, "lamp": lamp, "kinds": {surface: [material, ...]}}
        "proof": "",
        # the light follows the clock: {time: light}. Every photo is then shot once, with each light apart, and printed in all of these
        "day": "",
        # auto: a graphics card if one works, otherwise the CPU; or cpu, cuda, optix, hip, oneapi, metal
        "device": "auto"}
for i in range(0, len(argv) - 1, 2):
    args[argv[i].lstrip("-")] = argv[i + 1]
# --res is the composed frame. The camera sees `overscan` times more around it (same framing in the
# middle, extra wall and floor at the edges), so wide or tall windows can crop instead of padding,
# and the push-in to the board never runs out of photo.
FRAME_X, FRAME_Y = (int(v) for v in args["res"].split("x"))
OVERSCAN = float(args["overscan"])
RES_X = int(round(FRAME_X * OVERSCAN / 2)) * 2
RES_Y = int(round(FRAME_Y * OVERSCAN / 2)) * 2
# The photo for phones held upright: taken from higher up, so the desk top opens out and everything fits side to side.
# There is wall above and floor below for the longest screens.
TALL_X, TALL_Y, TALL_FRAME = 1056, 2208, 960
OUT = os.path.abspath(args["out"])
os.makedirs(OUT, exist_ok=True)
SCENE = json.load(open(args["scene"], encoding="utf-8"))
VIEWS = [v for v in args["views"].split(",") if v]
DAY = json.loads(args["day"]) if args["day"] else None

S = 1 / 12 / 100  # author in real-world centimetres, build at 1:12 in metres


def cm(*v):
    return Vector(tuple(x * S for x in v))


def lin(hex_color, mul=1.0):
    h = hex_color.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        c = c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        out.append(min(1.0, c * mul))
    return (*out, 1.0)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


# ---------------------------------------------------------------- render setup
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = int(args["samples"])
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.02
scene.cycles.max_bounces = 8
scene.cycles.use_light_tree = False  # with this few lights the tree costs more than it saves
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.cycles.sample_clamp_indirect = 4.0
scene.cycles.use_denoising = args["denoise"] == "1"
if scene.cycles.use_denoising:
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
device.choose(args["device"])
scene.render.resolution_x, scene.render.resolution_y = RES_X, RES_Y
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = float(SCENE["light"].get("exposure", 0.2))

L = SCENE["light"]
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = lin(L["ambient"]["color"])
world.node_tree.nodes["Background"].inputs["Strength"].default_value = L["ambient"]["strength"]

# ---------------------------------------------------------------- material library
_seed = [0]


def _n(nt, kind, **props):
    node = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(node, k, v)
    return node


def _new(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def _coords(nt, rot=(0, 0, 0)):
    """Object coordinates in real centimetres, randomly offset so no two parts share a pattern."""
    _seed[0] += 1
    tc = _n(nt, "ShaderNodeTexCoord")
    mp = _n(nt, "ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1 / S / 100 * 100,) * 3  # metres -> real cm
    mp.inputs["Rotation"].default_value = tuple(math.radians(a) for a in rot)
    k = _seed[0]
    mp.inputs["Location"].default_value = ((k * 37.1) % 53, (k * 19.7) % 41, (k * 11.3) % 29)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    return mp.outputs["Vector"]


def _ramp(nt, fac, stops):
    r = _n(nt, "ShaderNodeValToRGB")
    els = r.color_ramp.elements
    els[0].position, els[0].color = stops[0]
    els[1].position, els[1].color = stops[-1]
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = col
    nt.links.new(fac, r.inputs["Fac"])
    return r.outputs["Color"]


def _multiply(nt, a, b):
    m = _n(nt, "ShaderNodeMix", data_type="RGBA", blend_type="MULTIPLY")
    m.inputs[0].default_value = 1.0
    nt.links.new(a, m.inputs[6])
    nt.links.new(b, m.inputs[7])
    return m.outputs[2]


def _bump(nt, bsdf, height, strength, distance_cm):
    b = _n(nt, "ShaderNodeBump")
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = distance_cm * S
    nt.links.new(height, b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])


def _shade(c, mul):
    return tuple(min(1.0, x * mul) for x in c[:3]) + (1.0,)


def _grey(v):
    return (v, v, v, 1.0)


GLOW = 26  # how bright the fairy lights burn
_MATS = {}
SURFACES = {}  # material name -> (surface the owner can repaint, grain axis, kind, texture seed)


def material(spec, axis="X", part=None, seed=None):
    """spec: {"color": "#rrggbb", "material": oak|cork|plaster|cloth|linen|leather|paper|pages|brass|paint|glow}.

    part names a surface the owner can repaint ("desk.top", "book-1"). Surfaces never share a material, so
    repainting one leaves the grain of everything else where it was.
    """
    kind = spec.get("material", "paint")
    key = (kind, spec["color"], axis, part, seed)
    if key in _MATS:
        return _MATS[key]
    base = lin(spec["color"])
    m, nt, bsdf = _new(f"{part or ''}|{kind}-{spec['color']}-{axis}")
    count = _seed[0]
    if seed is not None:
        _seed[0] = seed
    v = _coords(nt)
    if seed is not None:
        _seed[0] = count
    elif part:
        SURFACES[m.name] = (part, axis, kind, count)
    if kind == "oak":
        # Straight-grained oak: noise stretched along the grain gives long fine streaks and a few
        # broader figure bands; `axis` is the direction the grain runs on this part.
        along, across = 0.035, 2.2
        stretch = {"X": (along, across, across), "Y": (across, along, across), "Z": (across, across, along)}[axis]
        mp = _n(nt, "ShaderNodeMapping")
        mp.inputs["Scale"].default_value = stretch
        nt.links.new(v, mp.inputs["Vector"])
        fine = _n(nt, "ShaderNodeTexNoise")
        fine.inputs["Scale"].default_value = 1.0
        fine.inputs["Detail"].default_value = 8.0
        fine.inputs["Roughness"].default_value = 0.62
        broad_mp = _n(nt, "ShaderNodeMapping")
        broad_mp.inputs["Scale"].default_value = tuple(c * 0.18 for c in stretch)
        nt.links.new(v, broad_mp.inputs["Vector"])
        broad = _n(nt, "ShaderNodeTexNoise")
        broad.inputs["Scale"].default_value = 1.0
        broad.inputs["Detail"].default_value = 2.0
        blotch = _n(nt, "ShaderNodeTexNoise")
        blotch.inputs["Scale"].default_value = 0.05
        blotch.inputs["Detail"].default_value = 3.0
        nt.links.new(mp.outputs["Vector"], fine.inputs["Vector"])
        nt.links.new(broad_mp.outputs["Vector"], broad.inputs["Vector"])
        nt.links.new(v, blotch.inputs["Vector"])
        streaks = _ramp(nt, fine.outputs["Fac"], [(0.36, _shade(base, 0.84)), (0.5, base), (0.62, _shade(base, 1.04))])
        figure = _ramp(nt, broad.outputs["Fac"], [(0.38, _grey(0.93)), (0.62, _grey(1.03))])
        tone = _ramp(nt, blotch.outputs["Fac"], [(0.35, _grey(0.96)), (0.65, _grey(1.01))])
        nt.links.new(_multiply(nt, _multiply(nt, streaks, figure), tone), bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.5
        bsdf.inputs["Coat Weight"].default_value = 0.12
        bsdf.inputs["Coat Roughness"].default_value = 0.3
        _bump(nt, bsdf, fine.outputs["Fac"], 0.04, 0.2)
    elif kind == "cork":
        vor = _n(nt, "ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = 2.2
        speck = _n(nt, "ShaderNodeTexVoronoi")
        speck.inputs["Scale"].default_value = 7.0
        noise = _n(nt, "ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.4
        noise.inputs["Detail"].default_value = 4.0
        for t in (vor, speck, noise):
            nt.links.new(v, t.inputs["Vector"])
        granule = _ramp(nt, vor.outputs["Distance"], [(0.0, _shade(base, 1.1)), (0.45, base), (0.9, _shade(base, 0.62))])
        dots = _ramp(nt, speck.outputs["Distance"], [(0.0, _grey(0.55)), (0.12, _grey(1.0)), (1.0, _grey(1.0))])
        mottle = _ramp(nt, noise.outputs["Fac"], [(0.35, _grey(0.88)), (0.65, _grey(1.04))])
        nt.links.new(_multiply(nt, _multiply(nt, granule, dots), mottle), bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.95
        _bump(nt, bsdf, vor.outputs["Distance"], 0.55, 0.12)
    elif kind == "plaster":
        noise = _n(nt, "ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.035
        noise.inputs["Detail"].default_value = 8.0
        fine = _n(nt, "ShaderNodeTexNoise")
        fine.inputs["Scale"].default_value = 1.6
        fine.inputs["Detail"].default_value = 10.0
        nt.links.new(v, noise.inputs["Vector"])
        nt.links.new(v, fine.inputs["Vector"])
        nt.links.new(_ramp(nt, noise.outputs["Fac"], [(0.35, _shade(base, 0.96)), (0.65, _shade(base, 1.02))]),
                     bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.92
        _bump(nt, bsdf, fine.outputs["Fac"], 0.06, 0.3)
    elif kind in ("cloth", "linen"):
        noise = _n(nt, "ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.25
        noise.inputs["Detail"].default_value = 5.0
        nt.links.new(v, noise.inputs["Vector"])
        col = _ramp(nt, noise.outputs["Fac"], [(0.3, _shade(base, 0.93)), (0.7, _shade(base, 1.04))])
        nt.links.new(col, bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.86
        bsdf.inputs["Sheen Weight"].default_value = 0.45
        bsdf.inputs["Sheen Roughness"].default_value = 0.45
        if kind == "linen":
            wx = _n(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="X")
            wy = _n(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="Y")
            for w in (wx, wy):
                w.inputs["Scale"].default_value = 1.6
                w.inputs["Distortion"].default_value = 0.6
                nt.links.new(v, w.inputs["Vector"])
            add = _n(nt, "ShaderNodeMath", operation="ADD")
            nt.links.new(wx.outputs["Fac"], add.inputs[0])
            nt.links.new(wy.outputs["Fac"], add.inputs[1])
            _bump(nt, bsdf, add.outputs["Value"], 0.18, 0.05)
        else:
            fine = _n(nt, "ShaderNodeTexNoise")
            fine.inputs["Scale"].default_value = 9.0
            nt.links.new(v, fine.inputs["Vector"])
            _bump(nt, bsdf, fine.outputs["Fac"], 0.08, 0.05)
    elif kind == "leather":
        grain = _n(nt, "ShaderNodeTexVoronoi", feature="DISTANCE_TO_EDGE")
        grain.inputs["Scale"].default_value = 3.6
        worn = _n(nt, "ShaderNodeTexNoise")
        worn.inputs["Scale"].default_value = 0.3
        worn.inputs["Detail"].default_value = 4.0
        for t in (grain, worn):
            nt.links.new(v, t.inputs["Vector"])
        nt.links.new(_ramp(nt, worn.outputs["Fac"], [(0.32, _shade(base, 0.86)), (0.68, _shade(base, 1.08))]),
                     bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.4
        bsdf.inputs["Coat Weight"].default_value = 0.18
        bsdf.inputs["Coat Roughness"].default_value = 0.35
        _bump(nt, bsdf, grain.outputs["Distance"], 0.22, 0.05)
    elif kind == "pages":
        lines = _n(nt, "ShaderNodeTexWave", wave_type="BANDS", bands_direction="Z")
        lines.inputs["Scale"].default_value = 9.0
        lines.inputs["Distortion"].default_value = 1.0
        nt.links.new(v, lines.inputs["Vector"])
        nt.links.new(_ramp(nt, lines.outputs["Fac"], [(0.0, _shade(base, 0.86)), (0.5, base), (1.0, base)]),
                     bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.93
    elif kind == "brass":
        noise = _n(nt, "ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 3.0
        nt.links.new(v, noise.inputs["Vector"])
        bsdf.inputs["Base Color"].default_value = base
        bsdf.inputs["Metallic"].default_value = 1.0
        r = _n(nt, "ShaderNodeMapRange")
        r.inputs["To Min"].default_value = 0.22
        r.inputs["To Max"].default_value = 0.42
        nt.links.new(noise.outputs["Fac"], r.inputs["Value"])
        nt.links.new(r.outputs["Result"], bsdf.inputs["Roughness"])
    elif kind == "paper":
        fine = _n(nt, "ShaderNodeTexNoise")
        fine.inputs["Scale"].default_value = 14.0
        fine.inputs["Detail"].default_value = 6.0
        nt.links.new(v, fine.inputs["Vector"])
        bsdf.inputs["Base Color"].default_value = base
        bsdf.inputs["Roughness"].default_value = 0.9
        bsdf.inputs["Subsurface Weight"].default_value = 0.08
        bsdf.inputs["Subsurface Radius"].default_value = (1.0, 0.9, 0.8)
        bsdf.inputs["Subsurface Scale"].default_value = 0.3 * S
        _bump(nt, bsdf, fine.outputs["Fac"], 0.05, 0.02)
    elif kind == "photo":
        grad = _n(nt, "ShaderNodeTexGradient")
        nt.links.new(v, grad.inputs["Vector"])
        sep = _n(nt, "ShaderNodeSeparateXYZ")
        nt.links.new(v, sep.inputs["Vector"])
        mr = _n(nt, "ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = -4.0
        mr.inputs["From Max"].default_value = 4.0
        nt.links.new(sep.outputs["Y"], mr.inputs["Value"])
        nt.links.new(_ramp(nt, mr.outputs["Result"], [(0.0, lin("#6f8a5b")), (0.45, lin("#9db07a")),
                                                         (0.55, lin("#cfdbe3")), (1.0, lin("#8fb3cf"))]),
                     bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.25
    elif kind == "glow":  # a lit bulb: the colour is the light it gives
        bsdf.inputs["Base Color"].default_value = lin("#f4efe6")
        bsdf.inputs["Roughness"].default_value = 0.3
        bsdf.inputs["Emission Color"].default_value = base
        bsdf.inputs["Emission Strength"].default_value = GLOW
    else:  # paint
        bsdf.inputs["Base Color"].default_value = base
        bsdf.inputs["Roughness"].default_value = 0.6
    _MATS[key] = m
    return m


# ---------------------------------------------------------------- geometry helpers
def _bevel(o, width_cm, segments=3):
    if width_cm <= 0:
        return
    mod = o.modifiers.new("bevel", "BEVEL")
    mod.width = width_cm * S
    mod.segments = segments
    mod.limit_method = "ANGLE"


def box(center, size, mat, rot=(0, 0, 0), bevel=0.3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=cm(*center))
    o = bpy.context.active_object
    o.scale = cm(*size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    o.data.materials.append(mat)
    _bevel(o, min(bevel, min(size) / 3))
    return o


def cylinder(center, radius, depth, mat, rot=(0, 0, 0), scale=(1, 1, 1), verts=40):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius * S, depth=depth * S, location=cm(*center), vertices=verts)
    o = bpy.context.active_object
    o.scale = scale
    o.rotation_euler = tuple(math.radians(a) for a in rot)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def sphere(center, radius, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius * S, location=cm(*center), segments=32, ring_count=16)
    o = bpy.context.active_object
    o.scale = scale
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def ring(center, radius, wire, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius * S, minor_radius=wire * S, location=cm(*center),
                                     rotation=tuple(math.radians(a) for a in rot), major_segments=48, minor_segments=14)
    o = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    return o


def join(parts, name, location_cm, rot_z):
    """Join parts built around the origin into one object, then place it."""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        for mod in list(p.modifiers):
            bpy.context.view_layer.objects.active = p
            bpy.ops.object.modifier_apply(modifier=mod.name)
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.transform(o.matrix_world)  # bake: parts were built around the world origin
    o.matrix_world = Matrix.Identity(4)
    o.location = cm(*location_cm)
    o.rotation_euler = (0, 0, math.radians(rot_z))
    return o


def strip(points_cm, width_cm, mat, thickness_cm=0.03):
    """A thin ribbon following points (x, y, z) in cm, width across y."""
    bm = bmesh.new()
    rows = []
    for (x, y, z) in points_cm:
        rows.append((bm.verts.new(cm(x, y - width_cm / 2, z)), bm.verts.new(cm(x, y + width_cm / 2, z))))
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1]))
    me = bpy.data.meshes.new("strip")
    bm.to_mesh(me)
    o = bpy.data.objects.new("strip", me)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    sol = o.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = thickness_cm * S
    return o


# ---------------------------------------------------------------- room
room = SCENE["room"]
WALL = material(room["wall"], axis="Z", part="room.wall")
box((100, 64, 140), (900, 4, 280), WALL, bevel=0)
box((0, 0, -1), (900, 400, 2), material(room["floor"], axis="Y", part="room.floor"), bevel=0)
skirting = material({"color": room["wall"]["color"], "material": "paint"}, part="room.wall")
box((100, 61.4, 5), (900, 1.2, 10), skirting, bevel=0.2)
# a closed room (all out of frame) so daylight only enters through the left window
for c, sz in [((-190, -99, 47.5), (4, 326, 95)), ((-190, -99, 242.5), (4, 326, 75)),
              ((-190, -166, 150), (4, 192, 110)), ((-190, 47, 150), (4, 34, 110)),
              ((5, -264, 140), (400, 4, 280)), ((202, -99, 140), (4, 330, 280)),
              ((5, -99, 282), (400, 330, 4))]:
    box(c, sz, WALL, bevel=0)
frame_mat = material({"color": "#f2efe9", "material": "paint"})
box((-190, -20, 150), (5, 3, 110), frame_mat, bevel=0)
box((-190, -20, 150), (5, 100, 3), frame_mat, bevel=0)

# ---------------------------------------------------------------- desk
D = SCENE["desk"]
TOP_M = material(D["top"], axis="X", part="desk.top")
LEG_M = material(D["top"], axis="Z", part="desk.top")
DRAWER_M = material(D["drawers"], axis="X", part="desk.drawers")
KNOB_M = material(D["knobs"], part="desk.knobs")
DESK_W, DESK_H = 120, 75
box((0, 31, DESK_H - 1.5), (DESK_W, 60, 3), TOP_M, bevel=0.6)
for x in (-DESK_W / 2 + 3, DESK_W / 2 - 3):
    for y in (4, 58):
        box((x, y, (DESK_H - 3) / 2), (4, 4, DESK_H - 3), LEG_M, bevel=0.4)
box((0, 58, 65), (DESK_W - 6, 2, 14), TOP_M, bevel=0.3)
for x in (-DESK_W / 2 + 3, DESK_W / 2 - 3):
    box((x, 31, 65), (2, 50, 14), LEG_M, bevel=0.3)
box((0, 3.2, 65), (6, 2, 14), TOP_M, bevel=0.3)


def drawer_front(x, y):
    parts = [box((x, y, 65), (46, 2, 11), DRAWER_M, bevel=0.5),
             cylinder((x, y - 1.4, 65), 0.45, 1.2, KNOB_M, rot=(90, 0, 0)),
             sphere((x, y - 2.3, 65), 1.15, KNOB_M, scale=(1, 0.8, 1))]
    return parts


locked_parts = drawer_front(-28, 2.2)
P = D.get("drawerOpen", 22)
drawer_parts = drawer_front(28, 2.2 - P)
INSIDE = DRAWER_M
drawer_parts += [
    box((28, 24 - P, 60.6), (44, 42, 0.8), INSIDE, bevel=0),
    box((6.4, 24 - P, 64), (0.8, 42, 8), INSIDE, bevel=0.1),
    box((49.6, 24 - P, 64), (0.8, 42, 8), INSIDE, bevel=0.1),
    box((28, 44.6 - P, 64), (44, 0.8, 8), INSIDE, bevel=0.1),
]
for i, item in enumerate(SCENE.get("drawer", {}).get("contents", [])):
    dx, dy = item["pos"]
    size = (13, 9, 0.5) if item["kind"] == "envelope" else (12, 16, 0.2)
    drawer_parts.append(box((28 + dx, 24 - P + dy + 8, 61.3 + i * 0.5), size,
                            material({"color": item["color"], "material": "paper"}), rot=(0, 0, item["rot"]), bevel=0.05))
bpy.ops.object.select_all(action="DESELECT")
for p in drawer_parts:
    for mod in list(p.modifiers):
        bpy.context.view_layer.objects.active = p
        bpy.ops.object.modifier_apply(modifier=mod.name)
    p.select_set(True)
bpy.context.view_layer.objects.active = drawer_parts[0]
bpy.ops.object.join()
bpy.context.active_object.name = "drawer"

# ---------------------------------------------------------------- bulletin board (no notes: notes are live HTML)
B = SCENE["board"]
BOARD_W, BOARD_H, BOARD_Z, BOARD_Y = 104, 66, 132, 60.9
FRAME_M = material(B["frame"], axis="X", part="board.frame")
FRAME_MZ = material(B["frame"], axis="Z", part="board.frame")
CORK_W, CORK_H = BOARD_W - 6, BOARD_H - 6
board_parts = [
    box((0, BOARD_Y + 0.4, BOARD_Z), (BOARD_W - 1, 1.0, BOARD_H - 1), FRAME_M, bevel=0.1),
    box((0, BOARD_Y - 0.25, BOARD_Z), (CORK_W, 0.5, CORK_H), material(B["surface"], part="board.surface"), bevel=0),
    box((0, BOARD_Y - 0.6, BOARD_Z + BOARD_H / 2 - 1.5), (BOARD_W, 2.2, 3), FRAME_M, bevel=0.4),
    box((0, BOARD_Y - 0.6, BOARD_Z - BOARD_H / 2 + 1.5), (BOARD_W, 2.2, 3), FRAME_M, bevel=0.4),
    box((-BOARD_W / 2 + 1.5, BOARD_Y - 0.6, BOARD_Z), (3, 2.2, BOARD_H - 6), FRAME_MZ, bevel=0.4),
    box((BOARD_W / 2 - 1.5, BOARD_Y - 0.6, BOARD_Z), (3, 2.2, BOARD_H - 6), FRAME_MZ, bevel=0.4),
]
board = join(board_parts, "board", (0, 0, 0), 0)
CORK_FACE_Y = BOARD_Y - 0.5
BOARD_QUAD = [(-CORK_W / 2, CORK_FACE_Y, BOARD_Z + CORK_H / 2), (CORK_W / 2, CORK_FACE_Y, BOARD_Z + CORK_H / 2),
              (CORK_W / 2, CORK_FACE_Y, BOARD_Z - CORK_H / 2), (-CORK_W / 2, CORK_FACE_Y, BOARD_Z - CORK_H / 2)]

# ---------------------------------------------------------------- content objects
PAGES = material({"color": "#f2ede2", "material": "pages"})
CREAM = material({"color": "#efe7d6", "material": "paper"})
WHITE_CARD = material({"color": "#f6f4ef", "material": "paper"})
PHOTO = material({"color": "#888888", "material": "photo"})


def build_book(o, album=False):
    w, d, h = o["size"]
    cover = material(o["cover"], axis="X", part=o["id"])
    t = 0.6 if album else 0.22
    parts = [box((0, 0, t / 2), (w, d, t), cover, bevel=0.5 if album else 0.08),
             box((0, 0, h - t / 2), (w, d, t), cover, bevel=0.5 if album else 0.08),
             box((0, 0.15, h / 2), (w - 0.8, d - 0.7, h - 2 * t + 0.02), PAGES, bevel=0.05)]
    r = h / 2
    parts.append(cylinder((0, -d / 2 + 0.35 * r, h / 2), r, w - 0.05, cover, rot=(0, 90, 0), scale=(1, 0.35, 1)))
    if album:
        label = material({"color": o.get("label", "#efe7d6"), "material": "paper"})
        parts.append(box((0, 1.5, h + 0.03), (w * 0.42, d * 0.3, 0.08), label, bevel=0.05))
        parts.append(box((w / 2 + 0.6, 2.0, h * 0.55), (8.8, 10.7, 0.08), WHITE_CARD, rot=(0, 0, 12), bevel=0.02))
        parts.append(box((w / 2 + 0.6, 2.6, h * 0.55 + 0.05), (7.6, 7.6, 0.02), PHOTO, rot=(0, 0, 12), bevel=0))
    else:
        parts.append(box((-w * 0.18, -d / 2 - 0.005, h / 2), (w * 0.3, 0.04, h * 0.42), CREAM, bevel=0.02))
        if o.get("ribbon"):
            rib = material({"color": o["ribbon"], "material": "cloth"})
            pts = [(-w / 2 + 1, 2, h - 0.1), (-w / 2 - 0.4, 2, h - 0.3)]
            for k in range(1, 9):
                a = k / 8 * math.pi / 2
                pts.append((-w / 2 - 0.4 - math.sin(a) * 1.6, 2 + k * 0.15, h - 0.3 - (1 - math.cos(a)) * (h - 0.4) - math.sin(a) * 0.4))
            pts.append((-w / 2 - 4.5, 3.6, 0.03))
            parts.append(strip(pts, 0.7, rib))
    return parts


def build_sticky(o):
    w, d = o["size"]
    paper = material({"color": o["paper"]["color"], "material": "paper"}, part=o["id"])
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=14, y_subdivisions=14, size=1)
    g = bpy.context.active_object
    g.scale = cm(w, d, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for vtx in g.data.vertices:  # the free edge (toward the viewer) curls up a little
        f = max(0.0, (-vtx.co.y / S - d * 0.05) / (d * 0.55))
        vtx.co.z = (0.9 * f * f) * S
    g.data.materials.append(paper)
    sol = g.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = 0.03 * S
    sol.offset = 1
    bpy.ops.object.shade_smooth()
    return [g]


# ---- decorations: not content, just pretty (src/lib/desk/decor.ts lists them)
def build_box(o):
    """A small gift box: lid, ribbon and bow."""
    w, d, h = o["size"]
    card = material(o["cover"], axis="Z", part=o["id"])
    ribbon = material({"color": "#fbf4ee", "material": "cloth"})
    lid = 2.6
    bow = h - 1.6
    parts = [box((0, 0, (bow - lid + 0.3) / 2), (w - 0.7, d - 0.7, bow - lid + 0.3), card, bevel=0.25),
             box((0, 0, bow - lid / 2), (w, d, lid), card, bevel=0.3),
             box((0, 0, bow / 2), (1.3, d + 0.1, bow + 0.1), ribbon, bevel=0.05),
             box((0, 0, bow / 2), (w + 0.1, 1.3, bow + 0.1), ribbon, bevel=0.05)]
    for side in (-1, 1):
        loop = ring((0, 0, 0), 0.95, 0.24, ribbon)
        loop.scale = (1.25, 0.62, 2.2)
        loop.location = cm(side * 1.15, 0, bow + 0.62)
        loop.rotation_euler = (math.radians(68), 0, math.radians(side * 16))
        parts.append(loop)
    parts.append(sphere((0, 0, bow + 0.5), 0.55, ribbon))
    return parts


def build_ball(o):
    r = o["size"][0] / 2
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r * S, location=cm(0, 0, r), segments=72, ring_count=36)
    ball = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    ball.data.materials.append(material(o["cover"], axis="X", part=o["id"]))
    return [ball]


HOOK_Y, HOOK_Z = 58, 167.4  # same as HOOK in decor.ts


def build_lights(o):
    """Fairy lights on two nails above the board, sagging along its top edge. Every bulb really gives light."""
    w, _, sag = o["size"]
    bulb = material(o["cover"], part=o["id"])
    wire = material({"color": "#d8cfc2", "material": "paint"})
    nail = material({"color": "#c79a4b", "material": "brass"})
    drop = lambda t: -sag * math.sin(math.pi * t)
    curve = bpy.data.curves.new("wire", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution = "3D", 0.13 * S, 3
    line = curve.splines.new("POLY")
    line.points.add(88)
    for i, p in enumerate(line.points):
        t = i / 88
        p.co = (*cm(w * (t - 0.5), 0.3, drop(t) + 1.15), 1)
    cord = bpy.data.objects.new("wire", curve)
    scene.collection.objects.link(cord)
    bpy.ops.object.select_all(action="DESELECT")
    cord.select_set(True)
    bpy.context.view_layer.objects.active = cord
    bpy.ops.object.convert(target="MESH")
    cord = bpy.context.active_object
    cord.data.materials.append(wire)
    parts = [cord]
    for i in range(23):
        t = i / 22
        x, z = w * (t - 0.5), drop(t)
        parts += [sphere((x, 0, z), 0.72, bulb, scale=(1, 1, 1.15)), cylinder((x, 0.1, z + 0.95), 0.3, 0.55, wire, verts=12)]
    for side in (-1, 1):
        parts.append(cylinder((side * w / 2, 1.3, 1.2), 0.42, 3.0, nail, rot=(90, 0, 0), verts=20))
    return parts


BUILD = {"box": build_box, "ball": build_ball, "lights": build_lights}

objects = {o["id"]: o for o in SCENE["objects"]}
placed = {}


def place(oid):
    if oid in placed:
        return placed[oid]
    o = objects[oid]
    if o["kind"] == "lights":
        placed[oid] = {"obj": join(build_lights(o), oid, (0, HOOK_Y, HOOK_Z), 0)}
        return placed[oid]
    x, y = o["pos"]
    z = 75.0
    if o.get("on"):
        below = place(o["on"])
        x, y, z = below["x"] + x, below["y"] + y, below["top"]
    if o["kind"] in ("book", "album"):
        parts = build_book(o, album=o["kind"] == "album")
        top = z + o["size"][2]
    elif o["kind"] in BUILD:
        parts = BUILD[o["kind"]](o)
        top = z + o["size"][2]
    else:
        parts = build_sticky(o)
        top = z + 0.04
    obj = join(parts, oid, (x, y, z), o.get("rot", 0))
    placed[oid] = {"x": x, "y": y, "top": top, "obj": obj}
    return placed[oid]


for oid in objects:
    place(oid)

# ---------------------------------------------------------------- the owner's drawer (left)
# Two states share one place: locked (what everybody sees) and pulled open with the tools in it. Built last,
# so its materials do not shift the random texture offsets of everything above.
T = SCENE.get("toolDrawer", {})
LOCK_M = material({"color": T.get("lock", "#c79a4b"), "material": "brass"}, part="toolDrawer.lock")
STEEL = material({"color": "#b9bcc0", "material": "brass"})
DARK = material({"color": "#2b2622", "material": "paint"})
LINING = material(T.get("lining", {"color": "#56675f", "material": "cloth"}), part="toolDrawer.lining")


def padlock(opened):
    """A padlock standing on the origin, facing -y."""
    lift = 1.5 if opened else 0
    parts = [box((0, 0, 2.0), (4.6, 1.9, 4.0), LOCK_M, bevel=0.5),
             box((0, -0.97, 2.0), (3.7, 0.06, 3.1), material({"color": "#a97c36", "material": "brass"}), bevel=0.02),
             cylinder((0, -1.02, 2.3), 0.5, 0.12, DARK, rot=(90, 0, 0)),
             box((0, -1.02, 1.55), (0.36, 0.12, 1.1), DARK, bevel=0),
             cylinder((-1.35, 0, 4.4 + lift / 2), 0.36, 1.6 + lift, STEEL),
             cylinder((1.35, 0, 4.9 + lift), 0.36, 0.6 if opened else 1.6, STEEL)]
    arch = ring((0, 0, 5.1 + lift), 1.35, 0.36, STEEL, rot=(90, 0, 0))
    bm = bmesh.new()  # keep the upper half of the ring: the shackle
    bm.from_mesh(arch.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (arch.matrix_world @ v.co).z < cm(0, 0, 5.05 + lift).z], context="VERTS")
    bm.to_mesh(arch.data)
    bm.free()
    parts.append(arch)
    return parts


LOCK_X = -28 + 12.5
hang = join(padlock(False), "hang", (LOCK_X, -0.4, 61.6), 0)
hasp = [box((LOCK_X, 0.75, 72.2), (3.4, 0.5, 2.6), LOCK_M, bevel=0.15),
        box((LOCK_X, 0.85, 69.0), (2.6, 0.35, 5.0), LOCK_M, bevel=0.15),
        ring((LOCK_X, 0.2, 67.6), 0.85, 0.26, STEEL, rot=(0, 90, 0))]
join(locked_parts + hasp + [hang], "tools", (0, 0, 0), 0)

Q = T.get("open", 31)
TRAY = 65.0  # the lining sits high in the drawer, so the tools show above its front
join(drawer_front(-28, 2.2 - Q) + [
    box((-49.6, 24 - Q, 64), (0.8, 42, 8), INSIDE, bevel=0.1),
    box((-6.4, 24 - Q, 64), (0.8, 42, 8), INSIDE, bevel=0.1),
    box((-28, 44.6 - Q, 64), (44, 0.8, 8), INSIDE, bevel=0.1),
    box((-28, 24 - Q, TRAY - 0.4), (42.6, 41, 0.8), LINING, bevel=0),
], "tools-open", (0, 0, 0), 0)


def tool_write():
    parts = [box((0.5 * i, 0.25 * i, 0.1 + i * 0.16), (15, 20, 0.14), WHITE_CARD, rot=(0, 0, (4, -3, 0)[i]), bevel=0.02) for i in range(3)]
    wood = material({"color": "#d9a441", "material": "paint"})
    parts += [cylinder((0, 0, 1.05), 0.55, 15, wood, rot=(0, 90, 24), verts=6)]
    a = math.radians(24)
    along = lambda d: (d * math.cos(a), d * math.sin(a), 1.05)
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.52 * S, radius2=0.06 * S, depth=2.2 * S, location=cm(*along(-8.6)),
                                    rotation=(0, math.radians(-90), a))
    tip = bpy.context.active_object
    tip.data.materials.append(material({"color": "#e8d3ac", "material": "paint"}))
    parts += [tip, cylinder(along(-9.5), 0.17, 0.7, DARK, rot=(0, 90, 24)),
              cylinder(along(7.9), 0.58, 1.0, STEEL, rot=(0, 90, 24)),
              cylinder(along(8.9), 0.55, 1.2, material({"color": "#c77a6c", "material": "paint"}), rot=(0, 90, 24))]
    return parts


def tool_tape():
    """A roll of paper tape lying on its side, with a short end sticking out."""
    tape = material({"color": T.get("tape", "#8fb3a6"), "material": "paper"}, part="toolDrawer.tape")
    card = material({"color": "#d8c6a4", "material": "paper"})
    def tube(r_out, r_in, h, mat):
        bm = bmesh.new()
        n = 64
        loops = [[bm.verts.new(cm(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)]
                 for r, z in ((r_out, 0), (r_out, h), (r_in, h), (r_in, 0))]
        for a, b in zip(loops, loops[1:] + loops[:1]):
            for k in range(n):
                bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new("tube")
        bm.to_mesh(me)
        o = bpy.data.objects.new("tube", me)
        scene.collection.objects.link(o)
        o.data.materials.append(mat)
        return o
    end = box((3.4, -4.75, 1.3), (6.8, 0.06, 2.6), tape, rot=(0, 0, -4), bevel=0)
    return [tube(4.8, 3.5, 2.6, tape), tube(3.5, 3.1, 2.7, card), end]


def sheet(points_cm, z, mat, thickness_cm=0.1):
    """A flat piece of card cut to an outline (x, y) in cm, lying at height z."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(cm(x, y, z)) for x, y in points_cm])
    me = bpy.data.meshes.new("sheet")
    bm.to_mesh(me)
    o = bpy.data.objects.new("sheet", me)
    scene.collection.objects.link(o)
    o.data.materials.append(mat)
    sol = o.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = thickness_cm * S
    return o


def envelope():
    """An open kraft envelope with two instant photos sticking out: pictures visitors sent in, waiting for the owner."""
    kraft = material({"color": "#c79f66", "material": "paper"})
    inside = material({"color": "#a98655", "material": "paper"})
    parts = [sheet([(-5.4, -3.8), (5.4, -3.8), (5.4, 3.6), (-5.4, 3.6)], 0.1, inside),
             sheet([(-5.4, 3.6), (5.4, 3.6), (0.8, 7.6), (-0.8, 7.6)], 0.1, inside)]
    for (x, y, z, r) in ((1.7, 2.7, 0.3, -9), (-1.5, 3.4, 0.5, 6)):
        parts.append(box((x, y, z), (6, 7.2, 0.1), WHITE_CARD, rot=(0, 0, r), bevel=0.02))
        a = math.radians(r)
        parts.append(box((x - 0.5 * math.sin(a), y + 0.5 * math.cos(a), z + 0.07), (5, 5, 0.04), PHOTO, rot=(0, 0, r), bevel=0))
    # the front has the V-shaped mouth of an envelope, bulging a little over the photos
    parts += [sheet([(-5.4, -3.8), (5.4, -3.8), (5.4, 3.6), (0, 0.3), (-5.4, 3.6)], 0.78, kraft, 0.12),
              sheet([(-5.4, -3.8), (0, 0.7), (0, 0.3), (-4.9, -3.8)], 0.84, inside, 0.04),
              sheet([(5.4, -3.8), (4.9, -3.8), (0, 0.3), (0, 0.7)], 0.84, inside, 0.04)]
    return parts


def tool_paint():
    """A small open tin of paint with a flat brush resting across it."""
    colour = {"color": "#4f7f9c", "material": "paint"}
    wet = material(colour)
    wet.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.22
    wood = material({"color": "#c9824a", "material": "paint"})
    parts = [cylinder((0, 0, 2.2), 3.1, 4.4, STEEL), ring((0, 0, 4.4), 3.0, 0.22, STEEL),
             cylinder((0, 0, 2.2), 3.16, 2.6, material({"color": "#efe7d6", "material": "paper"})),
             cylinder((0, 0, 2.2), 3.2, 1.0, wet), cylinder((0, 0, 4.35), 2.8, 0.16, wet)]
    # paint that ran down the side when the brush was wiped
    parts += [box((-1.1, -3.05, 3.5), (0.8, 0.35, 1.9), wet, bevel=0.1), box((-0.3, -3.1, 3.9), (0.6, 0.3, 1.1), wet, bevel=0.1)]
    turn = 26
    a = math.radians(turn)
    at = lambda d: (d * math.cos(a), d * math.sin(a), 5.1)
    parts += [box(at(-3.6), (2.9, 2.5, 0.7), wet, rot=(0, 0, turn), bevel=0.25),
              box(at(-1.7), (1.5, 2.6, 0.9), STEEL, rot=(0, 0, turn), bevel=0.12),
              box(at(0.6), (3.4, 1.7, 0.75), wood, rot=(0, 0, turn), bevel=0.35),
              box(at(4.4), (5.4, 1.05, 0.7), wood, rot=(0, 0, turn), bevel=0.33)]
    return parts


def tool_light():
    """A frosted bulb lying on its side."""
    glass = material({"color": "#fffaf0", "material": "paint"}, seed=901)
    shader = glass.node_tree.nodes["Principled BSDF"].inputs
    shader["Roughness"].default_value = 0.16
    shader["Emission Color"].default_value = lin("#ffd9a0")
    shader["Emission Strength"].default_value = 0.35  # just enough to look warm, not enough to light the drawer
    cap = material({"color": "#c79a4b", "material": "brass"})
    r = 2.9
    parts = [sphere((-1.6, 0, r), r, glass)]
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=2.35 * S, radius2=1.25 * S, depth=2.6 * S, location=cm(1.4, 0, r),
                                    rotation=(0, math.radians(90), 0))
    neck = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    neck.data.materials.append(glass)
    parts += [neck, cylinder((3.7, 0, r), 1.2, 2.2, cap, rot=(0, 90, 0)), cylinder((5.0, 0, r), 0.6, 0.6, DARK, rot=(0, 90, 0))]
    parts += [ring((2.9 + 0.55 * k, 0, r), 1.22, 0.15, cap, rot=(0, 90, 0)) for k in range(4)]
    return parts


def tool_decor():
    """An open box of small ornaments: a coil of fairy lights, a ball and a star."""
    card = material({"color": "#dd9dab", "material": "paper"})
    inside = material({"color": "#f4dfe0", "material": "paper"})
    w, d, h = 7.4, 5.8, 2.9
    parts = [box((0, 0, 0.12), (w, d, 0.24), card, bevel=0.05), box((0, 0, 0.7), (w - 0.5, d - 0.5, 1.0), inside, bevel=0.1)]
    for side in (-1, 1):
        parts += [box((side * (w / 2 - 0.12), 0, h / 2), (0.24, d, h), card, bevel=0.06),
                  box((0, side * (d / 2 - 0.12), h / 2), (w, 0.24, h), card, bevel=0.06)]
    parts.append(sphere((-1.9, 0.9, 2.5), 1.55, material({"color": "#f7f4f1", "material": "paint"})))
    warm = material({"color": "#ffd9a8", "material": "paint"}, seed=902)
    shader = warm.node_tree.nodes["Principled BSDF"].inputs
    shader["Emission Color"].default_value = lin("#ffd9a8")
    shader["Emission Strength"].default_value = 1.6
    wire = material({"color": "#8a7a68", "material": "paint"})
    for k, r in ((0, 1.35), (1, 1.05)):
        parts.append(ring((1.5, 0.2 + 0.2 * k, 2.2 + 0.45 * k), r, 0.09, wire, rot=(14, 8 * k, 0)))
    for k in range(7):
        a = k / 7 * 2 * math.pi
        parts.append(sphere((1.5 + 1.4 * math.cos(a), 0.25 + 1.4 * math.sin(a), 2.45 + 0.3 * math.sin(a)), 0.36, warm))
    star = [((1.5 if k % 2 == 0 else 0.68) * math.sin(k * math.pi / 5), (1.5 if k % 2 == 0 else 0.68) * math.cos(k * math.pi / 5)) for k in range(10)]
    gold = sheet(star, 0, material({"color": "#e0b34f", "material": "paint"}), 0.3)
    gold.rotation_euler = (math.radians(62), 0, math.radians(-8))
    gold.location = cm(-0.3, -1.9, 2.5)
    return parts + [gold]


def tool_usb():
    """A memory stick with a cord through its end: the articles, to take away."""
    shell = material({"color": "#cf6f5e", "material": "paint"}, seed=903)
    plug = material({"color": "#dfe2e6", "material": "paint"}, seed=905)  # painted: bare metal would only mirror the dark drawer
    cord = material({"color": "#efe7d6", "material": "paper"}, seed=904)
    parts = [box((-1.2, 0, 1.1), (6.6, 3.9, 2.0), shell, bevel=0.6),
             box((-1.0, 0, 2.12), (3.4, 2.3, 0.06), WHITE_CARD, bevel=0.02),
             box((3.5, 0, 1.1), (3.4, 2.9, 1.3), plug, bevel=0.1)]
    parts += [box((3.9, side * 0.7, 1.75), (1.1, 0.75, 0.06), DARK, bevel=0) for side in (-1, 1)]
    parts += [ring((-4.7, 0, 1.1), 0.75, 0.2, STEEL), ring((-6.6, 0.5, 0.3), 1.7, 0.2, cord, rot=(0, 5, 0))]
    return parts


def tool_stamp():
    """A rubber stamp with a turned handle, and the mark it just left on the paper: the site's name and sign."""
    wood = material({"color": "#a8663a", "material": "paint"}, seed=906)
    wood.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.32  # lacquered
    ink = material({"color": "#b23a2e", "material": "paint"}, seed=907)
    parts = [box((0, 0, 0.35), (4.9, 3.5, 0.7), ink, bevel=0.08),
             box((0, 0, 1.3), (5.3, 3.9, 1.3), wood, bevel=0.3),
             cylinder((0, 0, 2.5), 0.75, 1.4, wood), ring((0, 0, 2.1), 0.85, 0.24, wood),
             sphere((0, 0, 4.1), 1.45, wood, scale=(1, 1, 0.95))]
    x, y, r = -6.0, -0.6, 1.9
    circle = [(x + r * math.cos(2 * math.pi * k / 40), y + r * math.sin(2 * math.pi * k / 40)) for k in range(40)]
    star = [(x + d * math.sin(k * math.pi / 5), y + d * math.cos(k * math.pi / 5)) for k, d in enumerate((1.35, 0.6) * 5)]
    return parts + [sheet(circle, 0.02, ink, 0.02), sheet(star, 0.05, WHITE_CARD, 0.02)]


# two rows: what lies flat in front, what stands up behind it
front = 24 - Q
join(tool_write(), "tool-write", (-40.4, front + 0.6, TRAY), 14)
join(tool_tape(), "tool-tape", (-23.6, front + 7.4, TRAY + 0.5), 0)
join(envelope(), "envelope", (-12.9, front - 3.9, TRAY), 4)
join(tool_decor(), "tool-decor", (-22.4, front - 4.6, TRAY), -4)
join(tool_paint(), "tool-paint", (-29.4, front - 4.4, TRAY), 0)
join(tool_light(), "tool-light", (-14.8, front + 9.4, TRAY), -24)
lying = join(padlock(True), "tool-lock", (-9.3, front + 5.2, TRAY), -10)
join(tool_usb(), "tool-usb", (-36.0, front + 13.6, TRAY), 8)
join(tool_stamp(), "tool-stamp", (-36.4, front - 6.4, TRAY + 0.5), 12)  # on the paper
OPEN = ["tools-open", "tool-write", "tool-tape", "tool-paint", "tool-light", "tool-decor", "envelope", "tool-usb", "tool-stamp", "tool-lock"]
STATES = {"desk": ["tools"], "board": ["tools"], "tools": OPEN}
STATES["bare"] = STATES["tools"]
STATES["tall"], STATES["tall-tools"] = STATES["desk"], STATES["tools"]
STATES["unhung"] = STATES["desk"]  # the wall without the fairy lights, for when the owner takes them down
HUNG = [oid for oid, o in objects.items() if o["kind"] == "lights"]


def show(state):
    for names in STATES.values():
        for n in names:
            scene.objects[n].hide_render = n not in STATES[state]
    for oid in objects:
        scene.objects[oid].hide_render = state == ("unhung" if oid in HUNG else "bare")

# ---------------------------------------------------------------- light
def look_at(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area(name, loc, target, size, color, power):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = size[0] * S, size[1] * S
    data.energy, data.color = power, lin(color)[:3]
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = cm(*loc)
    look_at(o, cm(*target))
    return o


def shine(name, sun):
    az, el = math.radians(sun["azimuth"]), math.radians(sun["elevation"])
    d = Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), -math.sin(el)))
    data = bpy.data.lights.new("sun", "SUN")
    data.energy, data.color, data.angle = sun["strength"], lin(sun["color"])[:3], math.radians(sun["softness"])
    o = bpy.data.objects.new("sun", data)
    scene.collection.objects.link(o)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return o


def hang_lamp(name, lamp):
    """A shaded lamp hanging just above the picture: a soft pool on the desk, a glow on the wall."""
    data = bpy.data.lights.new(name, "SPOT")
    data.energy, data.color, data.shadow_soft_size = lamp["power"], lin(lamp["color"])[:3], 5 * S
    data.spot_size, data.spot_blend = math.radians(118), 0.75
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = cm(*lamp["pos"])
    look_at(o, cm(*lamp["aim"]))
    return o


if L.get("sun"):
    shine("sun", L["sun"])
WINDOW = ((-186, -20, 150), (10, 30, 90), (100, 110))
FILL = ((120, -220, 220), (0, 30, 100), (160, 160))
area("window", *WINDOW, L["window"]["color"], L["window"]["power"])
area("fill", *FILL, L["fill"]["color"], L["fill"]["power"])
if L.get("lamp"):
    hang_lamp("lamp", L["lamp"])

# ---------------------------------------------------------------- cameras
CAMS = {
    # name: location, look-at, lens mm, f-stop, focus point (cm)
    "desk": ((0, -200, 150), (0, 40, 98), 38, 4.0, (0, 20, 78)),
    "board": ((0, -105, 134), (0, 62, 133), 45, 4.0, (0, CORK_FACE_Y, 133)),
}
# the open drawer is much closer to the lens than the desk top: pull focus to the tools
CAMS["tools"] = (*CAMS["desk"][:4], (-28, 23 - Q, TRAY + 1))
cams = {}
for name, (loc, target, lens, fstop, focus) in CAMS.items():
    data = bpy.data.cameras.new(name)
    # a wider lens for the overscan; the f-stop follows so the blur in pixels stays the same
    data.lens, data.sensor_width = lens / OVERSCAN, 36
    data.dof.use_dof, data.dof.aperture_fstop = True, fstop / OVERSCAN
    cam = bpy.data.objects.new(name, data)
    scene.collection.objects.link(cam)
    cam.location = cm(*loc)
    look_at(cam, cm(*target))
    reach = cm(*focus) - cam.location
    # the tools are off to the left, so measure their distance along the lens axis, as the lens does
    data.dof.focus_distance = reach.dot(cam.rotation_euler.to_matrix() @ Vector((0, 0, -1))) if name == "tools" else reach.length
    cams[name] = cam

data = bpy.data.cameras.new("tall")
data.sensor_fit, data.sensor_width, data.lens = "HORIZONTAL", 36, 65 * TALL_FRAME / TALL_X
data.dof.use_dof, data.dof.aperture_fstop = True, 11 * TALL_FRAME / TALL_X
cams["tall"] = bpy.data.objects.new("tall", data)
scene.collection.objects.link(cams["tall"])
cams["tall"].location = cm(0, -177.5, 238.5)
look_at(cams["tall"], cm(0, 27.5, 96))
data.dof.focus_distance = (cm(0, 17, 78) - cams["tall"].location).length
bpy.context.view_layer.update()


def size_of(cam):
    return (TALL_X, TALL_Y) if cam.name == "tall" else (RES_X, RES_Y)


def aim(cam):
    """Look through this camera, at the size of its photo."""
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = size_of(cam)


def project(cam, p_cm):
    aim(cam)  # the proportions of the photo count too
    p = world_to_camera_view(scene, cam, cm(*p_cm))
    w, h = size_of(cam)
    return [round(p.x * w, 2), round((1 - p.y) * h, 2)]


def around(cam, points, pad):
    """The part of the photo these points take up, with some room on every side."""
    seen = [project(cam, p) for p in points]
    w, h = size_of(cam)
    return [max(0, int(min(x for x, _ in seen) - pad[0])), max(0, int(min(y for _, y in seen) - pad[1])),
            min(w, int(max(x for x, _ in seen) + pad[2])), min(h, int(max(y for _, y in seen) + pad[3]))]


def blur_px(cam, obj):
    """Thin-lens circle of confusion at the object's centre, in output pixels."""
    data = cam.data
    f = data.lens / 1000 * 1  # metres in the scaled world: the lens is a real lens
    centre = sum((obj.matrix_world @ Vector(c) for c in obj.bound_box), Vector()) / 8
    reach = centre - cam.location
    s = reach.dot(cam.matrix_world.to_3x3().normalized() @ Vector((0, 0, -1))) if cam.name == "tools" else reach.length
    sf = data.dof.focus_distance
    coc = (f * f / (data.dof.aperture_fstop * (sf - f))) * abs(s - sf) / s  # metres on the sensor
    return round(coc * 1000 / data.sensor_width * size_of(cam)[0], 2)


# ---------------------------------------------------------------- every light on its own
# With more lights in the room, each gets fewer of the samples: how many more the photo of a whole day needs
DAY_SAMPLES = 1.5


def group(name):
    """A record of what one light does. Everything assigned to it is left out of the others."""
    layer = scene.view_layers[0]
    if name not in layer.lightgroups:
        layer.lightgroups.add(name=name)
    return name


def set_apart(rig, ambient):
    """Light the room with these lights instead of its own, and record each of them, the sky and the string lights separately.
    Returns what puts the room's own lights back."""
    own = [o for o in scene.objects if o.type == "LIGHT" and o not in rig.values()]
    sky = world.node_tree.nodes["Background"].inputs
    was = tuple(sky["Color"].default_value), sky["Strength"].default_value
    for o in own:
        o.hide_render = True
    for name, o in rig.items():
        o.lightgroup = group(name)
    for oid in HUNG:
        scene.objects[oid].lightgroup = group("lights")
    group("lights")
    world.lightgroup = group("ambient")
    sky["Color"].default_value, sky["Strength"].default_value = (1, 1, 1, 1), ambient
    scene.view_layers[0].cycles.denoising_store_passes = True
    scene.cycles.use_denoising = scene.cycles.use_adaptive_sampling = False

    def put_back():
        for o in rig.values():
            bpy.data.objects.remove(o)
        for o in own:
            o.hide_render = False
        sky["Color"].default_value, sky["Strength"].default_value = was
    return put_back


def develop(name, outputs, denoise=()):
    """Render, and read the named passes back as arrays (height, width, channels), top row first."""
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()
    layers = nt.nodes.new("CompositorNodeRLayers")
    out = nt.nodes.new("CompositorNodeOutputFile")
    out.format.file_format, out.format.color_depth = "OPEN_EXR_MULTILAYER", "32"
    out.base_path = os.path.join(OUT, name)
    out.layer_slots.clear()
    for k, pass_name in enumerate(outputs):
        out.layer_slots.new(f"p{k}")
        source = layers.outputs[pass_name]
        if pass_name in denoise:
            clean = nt.nodes.new("CompositorNodeDenoise")
            nt.links.new(source, clean.inputs["Image"])
            nt.links.new(layers.outputs["Denoising Normal"], clean.inputs["Normal"])
            nt.links.new(layers.outputs["Denoising Albedo"], clean.inputs["Albedo"])
            source = clean.outputs["Image"]
        nt.links.new(source, out.inputs[k])
    bpy.ops.render.render()
    scene.use_nodes = False
    file = os.path.join(OUT, f"{name}{scene.frame_current:04d}.exr")
    exr = oiio.ImageInput.open(file)
    found, index = {}, 0
    while exr.seek_subimage(index, 0):
        spec = exr.spec()
        pixels = np.asarray(exr.read_image(index, 0, 0, spec.nchannels, "float")).reshape(spec.height, spec.width, spec.nchannels)
        for c, channel in enumerate(spec.channelnames):
            layer, letter = channel.rsplit(".", 1)
            found.setdefault(layer.split(".")[0], {})[letter.upper()] = pixels[:, :, c]
        index += 1
    exr.close()
    os.remove(file)
    print(f"RENDERED {file}", flush=True)
    order = lambda have: [have[c] for c in ("RGBA" if "R" in have else "XYZW" if "X" in have else have) if c in have]
    return [np.stack(order(found[f"p{k}"]), axis=-1) for k in range(len(outputs))]


def finish(name, pixels, exposure):
    """Linear light to a finished photo, through the same view transform as any other render."""
    h, w = pixels.shape[:2]
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = pixels
    photo = bpy.data.images.new("print", w, h, float_buffer=True, alpha=False)
    photo.colorspace_settings.name = "Linear Rec.709"
    photo.pixels.foreach_set(rgba[::-1].ravel())  # Blender keeps the bottom row first
    was, scene.view_settings.exposure = scene.view_settings.exposure, exposure
    photo.save_render(os.path.join(OUT, name), scene=scene)
    scene.view_settings.exposure = was
    bpy.data.images.remove(photo)


def light_day(day):
    """All the light of a whole day at once: the sun at every time, and the rest as strong as it ever gets. Returns how much of each belongs to each time."""
    most = {key: max(light[key][power] for light in day.values()) for key, power in (("window", "power"), ("fill", "power"), ("ambient", "strength"))}
    lamp = next((light["lamp"] for light in day.values() if light.get("lamp")), None)
    rig = {f"sun-{time}": shine(f"day-{time}", light["sun"]) for time, light in day.items()}
    rig["window"] = area("day-window", *WINDOW, "#ffffff", most["window"])
    rig["fill"] = area("day-fill", *FILL, "#ffffff", most["fill"])
    if lamp:
        rig["lamp"] = hang_lamp("day-lamp", lamp)
    shares = {}
    for time, light in day.items():
        part = lambda key, power: [c * light[key][power] / most[key] for c in lin(light[key]["color"])[:3]]
        shares[time] = {f"sun-{time}": [1] * 3, "window": part("window", "power"), "fill": part("fill", "power"), "ambient": part("ambient", "strength")}
        if light.get("lamp"):
            shares[time]["lamp"] = [1] * 3
        if HUNG:
            shares[time]["lights"] = [1] * 3
    return set_apart(rig, most["ambient"]), shares


def print_day(name, day, shares):
    """One photo in the light of every time of day: <name>-<time>.png"""
    groups = sorted({g for share in shares.values() for g in share})
    passes = [f"Combined_{g}" for g in groups]
    beams = dict(zip(groups, develop(name, passes, denoise=passes if args["denoise"] == "1" else ())))
    for time, share in shares.items():
        finish(f"{name}-{time}.png", sum(np.maximum(beams[g][:, :, :3], 0) * np.array(gain, dtype=np.float32) for g, gain in share.items()), day[time]["exposure"])


# ---------------------------------------------------------------- beauty renders
# everything the open drawer changes in the picture: the drawer itself plus its shadow on the wall below
TOOLS_CROP = [int(v) for v in (0.19 * RES_X, 0.695 * RES_Y, 0.81 * RES_X, 1.0 * RES_Y)]
# the desk top and the air above it, up to the bulletin board
BARE_CROP = [int(v) for v in (0.245 * RES_X, 0.477 * RES_Y, 0.755 * RES_X, 0.718 * RES_Y)]
# the wall above the bulletin board and the top of its frame
UNHUNG_CROP = [int(v) for v in (0.2 * RES_X, 0, 0.8 * RES_X, 0.17 * RES_Y)]
# from the front edge of the desk top down to where the drawer's shadow ends on the floor; to the left the shadow leaves the picture
TALL_TOOLS_CROP = [0, *around(cams["tall"], [(60, 1, 75), (45, -50, 0)], (0, 12, 0, 0))[1:]]
# all that has to stay in view: the desk down to its feet, the board, and the string lights whether they hang or not
TALL_FRAME_BOX = around(cams["tall"], [(x, y, z) for x in (-60, 60) for y in (1, 61) for z in (0, 75)]
                        + [(x, HOOK_Y, HOOK_Z + 2) for x in (-59, 59)], (34, 40, 34, 40))
CROPS = {"tools": TOOLS_CROP, "bare": BARE_CROP, "unhung": UNHUNG_CROP, "tall-tools": TALL_TOOLS_CROP}
if DAY:
    put_back, SHARES = light_day(DAY)
    scene.cycles.samples = int(float(args["samples"]) * DAY_SAMPLES)
for name in VIEWS:
    if name == "proof":
        continue
    show(name)
    cam = cams[{"bare": "desk", "unhung": "desk", "tall-tools": "tall"}.get(name, name)]
    aim(cam)
    full_x, full_y = size_of(cam)
    crop = CROPS[name] if name in CROPS else [int(v) for v in args["crop"].split(",")] if args["crop"] else None
    scene.render.use_border = scene.render.use_crop_to_border = crop is not None
    if crop:
        # Blender truncates border * resolution; a small nudge keeps rounding from losing a row
        scene.render.border_min_x, scene.render.border_max_x = ((x + 0.1) / full_x for x in (crop[0], crop[2]))
        scene.render.border_min_y, scene.render.border_max_y = ((full_y - y + 0.1) / full_y for y in (crop[3], crop[1]))
    if DAY:
        print_day(name, DAY, SHARES)
        continue
    scene.render.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {scene.render.filepath}", flush=True)
if DAY:
    put_back()

scene.render.use_border = scene.render.use_crop_to_border = False
aim(cams["desk"])


# ---------------------------------------------------------------- the proof: what the owner's tools preview with
def crypto_id(name):
    """The number Cryptomatte gives a material: MurmurHash3 of its name, read as a float."""
    data, h, mask = name.encode(), 0, 0xFFFFFFFF
    rotl = lambda x, r: ((x << r) | (x >> (32 - r))) & mask
    whole = len(data) // 4 * 4
    for i in range(0, whole, 4):
        k = int.from_bytes(data[i:i + 4], "little")
        h = (rotl(h ^ (rotl(k * 0xCC9E2D51 & mask, 15) * 0x1B873593 & mask), 13) * 5 + 0xE6546B64) & mask
    if len(data) > whole:
        h ^= rotl(int.from_bytes(data[whole:], "little") * 0xCC9E2D51 & mask, 15) * 0x1B873593 & mask
    h ^= len(data)
    h = (h ^ h >> 16) * 0x85EBCA6B & mask
    h = (h ^ h >> 13) * 0xC2B2AE35 & mask
    h ^= h >> 16
    if (h >> 23) & 255 in (0, 255):
        h ^= 1 << 23
    return np.array([h], dtype=np.uint32).view(np.float32)[0]


def save_png(name, pixels):
    pixels = np.ascontiguousarray(np.clip(np.round(pixels), 0, 255).astype(np.uint8))
    out = oiio.ImageOutput.create(os.path.join(OUT, name))
    out.open(os.path.join(OUT, name), oiio.ImageSpec(pixels.shape[1], pixels.shape[0], pixels.shape[2], "uint8"))
    out.write_image(pixels)
    out.close()


def shave(materials):
    """Take the fuzz off cloth. Returns what to put back: [(socket, weight)]"""
    fuzz = []
    for m in {m.name: m for m in materials if m.use_nodes}.values():
        for node in m.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and node.inputs["Sheen Weight"].default_value > 0:
                fuzz.append((node.inputs["Sheen Weight"], node.inputs["Sheen Weight"].default_value))
                node.inputs["Sheen Weight"].default_value = 0
    return fuzz


def shoot_proof(ask):
    """Photograph the desk (owner's drawer open) so that a browser can relight and repaint it exactly:

    proof-light.png   4 frames across at half size: each light alone, white, strength 1; ((value / top) ** (1/2.5))
    proof-share.png   half size: how much of the light is scattered by the surface colour (the rest is gloss),
                      and how much of it has already bounced around the room
    proof-parts.png   which two surfaces each pixel shows (R, G) and how much of it the first one covers (B)
    proof-grain.png   half size: the grain of each surface in its first, second and third material (R, G, B; 200 = its colour)
    proof-film.png    the film: linear light to screen colour, 48 slices of 48x48
    """
    show("tools")
    scene.camera = cams["desk"]
    layer = scene.view_layers[0]
    layer.use_pass_diffuse_color = layer.use_pass_diffuse_direct = layer.use_pass_diffuse_indirect = True

    # ---- every light in its own group, white and of strength 1
    rig = {f"sun-{time}": shine(f"proof-{time}", {**sun, "color": "#ffffff", "strength": 1}) for time, sun in ask["suns"].items()}
    rig["window"] = area("proof-window", *WINDOW, "#ffffff", 1)
    rig["fill"] = area("proof-fill", *FILL, "#ffffff", 1)
    rig["lamp"] = hang_lamp("proof-lamp", {**ask["lamp"], "color": "#ffffff", "power": 1})
    put_back = set_apart(rig, 1)
    for oid in HUNG:
        for slot in scene.objects[oid].material_slots:
            if SURFACES.get(slot.material.name, ("", "", ""))[2] == "glow":
                slot.material.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1, 1, 1, 1)
    order = [*(f"sun-{t}" for t in ask["suns"]), "window", "fill", "ambient", "lamp", "lights"]
    scene.render.resolution_percentage = 50
    scene.cycles.samples = max(12, int(args["samples"]) // 2)  # denoised, and at half size
    groups = [f"Combined_{n}" for n in order]
    *beams, scattered, first, bounced = develop("light", [*groups, "DiffCol", "DiffDir", "DiffInd"], denoise=[*groups, "DiffDir", "DiffInd"])
    tops, frames = [], []
    for name, beam in zip(order, beams):
        beam = np.maximum(beam[:, :, :3], 0)
        top = float(np.percentile(beam, 99.95)) or 1.0
        if name == "lights":
            top = min(top, 3.0)  # the bulbs are far brighter than their glow on the wall: keep the glow
        tops.append(top)
        frames.append(255 * np.clip(beam / top, 0, 1) ** (1 / 2.5))
    cols = math.ceil(math.sqrt(len(frames)))
    frames += [np.zeros_like(frames[0])] * (-len(frames) % cols)
    save_png("proof-light.png", np.concatenate([np.concatenate(frames[r:r + cols], axis=1) for r in range(0, len(frames), cols)], axis=0))
    luma = lambda a: a[:, :, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    whole = luma(sum(b[:, :, :3] for b in beams))
    # the pale fuzz on cloth counts as scattered light, but it does not take the dye: photograph the colours without it
    bounces, scene.cycles.max_bounces = scene.cycles.max_bounces, 0
    fuzz = shave([slot.material for o in scene.objects if o.type == "MESH" for slot in o.material_slots if slot.material])
    dye = np.minimum(develop("dye", ["DiffCol"], denoise=["DiffCol"])[0][:, :, :3], scattered[:, :, :3])
    for socket, weight in fuzz:
        socket.default_value = weight
    scene.cycles.max_bounces = bounces
    matte = np.clip(luma(dye * (first + bounced)[:, :, :3]) / np.maximum(whole, 1e-6), 0, 1)
    echo = np.clip(luma(bounced) / np.maximum(luma(first + bounced), 1e-6), 0, 1)
    save_png("proof-share.png", 255 * np.stack([matte, echo, np.zeros_like(matte)], axis=-1))
    put_back()

    # ---- the surfaces, once for every material they can be made of
    scene.cycles.max_bounces = 0
    layer.use_pass_cryptomatte_material = True
    parts = sorted({part for part, *_ in SURFACES.values()})
    slots = [(slot, slot.material) for o in scene.objects if o.type == "MESH" for slot in o.material_slots if slot.material and slot.material.name in SURFACES]
    grains, tint = [], "#bcbcbc"  # linear 0.5
    for option in range(max(len(k) for k in ask["kinds"].values())):
        # the first one also measures how surfaces share a pixel, at full size; grain is fine at half
        scene.render.resolution_percentage, scene.cycles.samples = (100, 20) if option == 0 else (50, 20)
        owner = {}
        for slot, original in slots:
            part, axis, own, seed = SURFACES[original.name]
            kinds = ask["kinds"].get(part) or [own]
            kind = kinds[min(option, len(kinds) - 1)]
            # metal has no scattered colour to photograph: its grain is flat
            slot.material = material({"color": tint, "material": "paint" if kind == "brass" else kind}, axis, f"proof-{part}", seed)
            shave([slot.material])
            owner[slot.material.name] = parts.index(part) + 1
        passes = develop(f"grain{option}", ["DiffCol"] + (["CryptoMaterial00"] if option == 0 else []), denoise=["DiffCol"])
        grain = luma(passes[0]) / 0.5 * 200
        if option == 0:
            grain = (grain[::2, ::2] + grain[1::2, ::2] + grain[::2, 1::2] + grain[1::2, 1::2]) / 4
        grains.append(grain)
        if option == 0:
            ranks = passes[1]
            number = {crypto_id(name): n for name, n in owner.items()}
            which = [np.zeros(ranks.shape[:2], dtype=np.uint8) for _ in range(2)]
            for value, n in number.items():
                for r in (0, 1):
                    which[r][ranks[:, :, r * 2] == value] = n
            total = np.maximum(ranks[:, :, 1] + ranks[:, :, 3], 1e-6)
            save_png("proof-parts.png", np.stack([which[0], which[1], 255 * ranks[:, :, 1] / total], axis=-1))
    while len(grains) < 3:
        grains.append(grains[0])
    save_png("proof-grain.png", np.stack(grains[:3], axis=-1))
    for slot, original in slots:
        slot.material = original
    layer.use_pass_cryptomatte_material = layer.cycles.denoising_store_passes = False
    scene.render.resolution_percentage = 100

    # ---- the film: Blender's own view transform as a table, at exposure 0
    n = 48
    step = (2 ** (np.arange(n) / (n - 1) * math.log2(1024 * 64 + 1)) - 1) / 1024
    table = np.ones((n, n * n, 4), dtype=np.float32)
    table[:, :, 0] = np.tile(step, n)[None, :]
    table[:, :, 1] = step[:, None]
    table[:, :, 2] = np.repeat(step, n)[None, :]
    film = bpy.data.images.new("film", n * n, n, float_buffer=True, alpha=False)
    film.colorspace_settings.name = "Linear Rec.709"
    film.pixels.foreach_set(table[::-1].ravel())  # Blender keeps the bottom row first
    exposure, scene.view_settings.exposure = scene.view_settings.exposure, 0
    film.save_render(os.path.join(OUT, "proof-film.png"), scene=scene)
    scene.view_settings.exposure = exposure

    with open(os.path.join(OUT, "proof.json"), "w") as fh:
        json.dump({"groups": order, "tops": tops, "parts": parts}, fh)


if "proof" in VIEWS:
    shoot_proof(json.loads(args["proof"]))

# ---------------------------------------------------------------- object-index pass (desk views)
TOOLS = STATES["tools"][1:]
interactive = [oid for oid in objects] + ["drawer", "board", "tools"] + TOOLS
codes = {}
for i, oid in enumerate(interactive, start=1):
    codes[oid] = [(i % 16) * 16 + 8, (i // 16) * 16 + 8, 200]
for ob in scene.objects:
    if ob.type == "MESH":
        code = codes.get(ob.name)
        ob.color = (srgb_to_lin(code[0] / 255), srgb_to_lin(code[1] / 255), srgb_to_lin(code[2] / 255), 1) if code else (0, 0, 0, 1)
scene.render.engine = "BLENDER_WORKBENCH"
sh = scene.display.shading
sh.light = "FLAT"
sh.color_type = "OBJECT"
sh.show_shadows = sh.show_cavity = sh.show_object_outline = sh.show_specular_highlight = False
sh.use_dof = False
scene.display.render_aa = "OFF"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
scene.render.dither_intensity = 0
scene.render.film_transparent = False
world.color = (0, 0, 0)
scene.render.resolution_percentage = 200
for cam, prefix in ((cams["desk"], "ids"), (cams["tall"], "ids-tall")):
    aim(cam)
    for state in ("desk", "tools"):
        show(state)
        scene.render.filepath = os.path.join(OUT, f"{prefix}-{state}.png")
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED {scene.render.filepath}", flush=True)
scene.render.resolution_percentage = 100


def camera_matrix(cam):
    """3x4 matrix from real centimetres to image pixels: the owner's tape tool moves things with it."""
    clip = cam.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(), x=RES_X, y=RES_Y) @ cam.matrix_world.inverted() @ Matrix.Scale(S, 4)
    # the homogeneous row must be scaled like the others: Matrix.Scale(S, 4) leaves w alone, which is what we want
    x, y, w = clip[0], clip[1], clip[3]
    return [[round((x[i] + w[i]) / 2 * RES_X, 6) for i in range(4)],
            [round((w[i] - y[i]) / 2 * RES_Y, 6) for i in range(4)],
            [round(w[i], 9) for i in range(4)]]


manifest = {
    "size": [RES_X, RES_Y],
    "frame": [(RES_X - FRAME_X) / 2, (RES_Y - FRAME_Y) / 2, (RES_X + FRAME_X) / 2, (RES_Y + FRAME_Y) / 2],
    "views": {
        name: {"image": f"{name}.png", "boardQuad": [project(cams[name], p) for p in BOARD_QUAD]}
        for name in ("desk", "board")
    },
    "tools": {"image": "tools.png", "box": TOOLS_CROP},
    "bare": {"image": "bare.png", "box": BARE_CROP},
    "unhung": {"image": "unhung.png", "box": UNHUNG_CROP},
    "camera": camera_matrix(cams["desk"]),
    "ids": {"image": "ids-desk.png", "toolsImage": "ids-tools.png", "scale": 2,
            "objects": [{"id": oid, "code": codes[oid], "tool": oid in TOOLS,
                         "blur": blur_px(cams["tools" if oid in TOOLS else "desk"], scene.objects[oid])}
                        for oid in interactive]},
    "boardSize": [CORK_W, CORK_H],
    "tall": {
        "size": [TALL_X, TALL_Y],
        "frame": TALL_FRAME_BOX,
        "image": "tall.png",
        "boardQuad": [project(cams["tall"], p) for p in BOARD_QUAD],
        "tools": {"image": "tall-tools.png", "box": TALL_TOOLS_CROP},
        "ids": {"image": "ids-tall-desk.png", "toolsImage": "ids-tall-tools.png",
                "objects": [{"id": oid, "tool": oid in TOOLS, "blur": blur_px(cams["tall"], scene.objects[oid])} for oid in interactive]},
    },
}
with open(os.path.join(OUT, "manifest.raw.json"), "w") as fh:
    json.dump(manifest, fh, indent=1)
print("DONE", flush=True)
