"""Which processor takes the photos: every graphics card that really works, with the CPU helping, or the CPU alone.

A card that is listed can still fail (old driver, no access from a container, too little memory), so each kind first
takes a tiny test photo. If the card dies later, halfway through the real photos, scripts/render.mjs starts over on the CPU.
"""
import os
import tempfile

import bpy

KINDS = ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL")  # NVIDIA RTX, NVIDIA, AMD, Intel, Apple


def say(text):
    print(f"DEVICE {text}", flush=True)


def found(prefs, wanted):
    """The kinds of card on this machine that are worth trying, best first."""
    listed = [t[0] for t in prefs.get_device_types(bpy.context)]
    for kind in KINDS if wanted == "AUTO" else [wanted]:
        cards = [d for d in prefs.get_devices_for_type(kind) if d.type == kind] if kind in listed else []
        # OptiX is only faster than CUDA on cards with ray tracing hardware
        if kind == "OPTIX" and wanted == "AUTO" and not any("RTX" in d.name for d in cards):
            continue
        if cards:
            yield kind, cards


def test_photo():
    """A few pixels of a textured card. Raises when the card cannot do it, or when the picture comes out empty."""
    scene = bpy.data.scenes.new("device-test")
    world = bpy.data.worlds.new("device-test")
    world.use_nodes = True
    camera = bpy.data.objects.new("device-test", bpy.data.cameras.new("device-test"))
    camera.location = (0, 0, 6)
    mesh = bpy.data.meshes.new("device-test")
    mesh.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    paint = bpy.data.materials.new("device-test")
    paint.use_nodes = True
    nodes = paint.node_tree
    nodes.links.new(nodes.nodes.new("ShaderNodeTexNoise").outputs["Color"], nodes.nodes["Principled BSDF"].inputs["Base Color"])
    mesh.materials.append(paint)
    scene.collection.objects.link(camera)
    scene.collection.objects.link(bpy.data.objects.new("device-test", mesh))
    scene.camera, scene.world = camera, world
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = scene.render.resolution_y = 64
    scene.render.image_settings.file_format = "PNG"
    real = bpy.context.scene.cycles
    scene.cycles.device, scene.cycles.samples = "GPU", 4
    scene.cycles.use_denoising, scene.cycles.denoiser = True, "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = real.denoising_use_gpu
    file = os.path.join(tempfile.mkdtemp(), "test.png")
    scene.render.filepath = file
    try:
        bpy.ops.render.render(write_still=True, scene=scene.name)
        picture = bpy.data.images.load(file)
        dots = picture.pixels[:]
        bpy.data.images.remove(picture)
        if max((v for i, v in enumerate(dots) if i % 4 < 3), default=0) <= 0.01:  # every fourth number is the opacity
            raise RuntimeError("the test photo came out black")
    finally:
        if os.path.exists(file):
            os.remove(file)
        os.rmdir(os.path.dirname(file))
        bpy.data.scenes.remove(scene)


def choose(wanted="auto", prefs=None, test=test_photo):
    """Set up the current scene to render on the best processor. wanted: auto, cpu, or one of KINDS."""
    cycles, wanted = bpy.context.scene.cycles, wanted.upper()
    cycles.device, cycles.denoising_use_gpu = "CPU", False
    if wanted not in ("AUTO", "CPU", *KINDS):
        say(f"note unknown RENDER_DEVICE {wanted.lower()}, choosing automatically")
        wanted = "AUTO"
    if wanted != "CPU":
        prefs = prefs or bpy.context.preferences.addons["cycles"].preferences
        cards = None
        for kind, cards in found(prefs, wanted):
            names = ", ".join(d.name for d in cards)
            say(f"trying {kind} {names}")  # printed first: a broken driver can take Blender down with it
            try:
                prefs.compute_device_type = kind
                ours = {d.id for d in cards}
                for d in prefs.devices:
                    # on a Mac the processor and the card share memory and only get in each other's way
                    d.use = d.id in ours or (d.type == "CPU" and kind != "METAL")
                cycles.device, cycles.denoising_use_gpu = "GPU", prefs.has_oidn_gpu_devices()
                test()
                say(f"using {kind} {names}")
                return kind
            except Exception as problem:
                say(f"note {kind} does not work here: {str(problem).strip().splitlines()[-1] if str(problem).strip() else type(problem).__name__}")
                cycles.device, cycles.denoising_use_gpu = "CPU", False
        if not cards:
            say(f"note Blender finds no {'graphics card' if wanted == 'AUTO' else wanted + ' card'} it can use")
        prefs.compute_device_type = "NONE"
    say("using CPU")
    return "CPU"


def test_outlines():
    """The outlines of the things on the desk are drawn with OpenGL, which a server without a screen may lack (Mesa has it in software).
    Blender does not survive that, so nothing after this runs."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = scene.render.resolution_y = 16
    if not scene.camera:
        scene.camera = bpy.data.objects.new("outline-test", bpy.data.cameras.new("outline-test"))
        scene.collection.objects.link(scene.camera)
    bpy.ops.render.render()


if __name__ == "__main__":  # npm run render:device: which processor would take the photos, and does the rest work too?
    choose(os.environ.get("RENDER_DEVICE") or "auto")
    test_outlines()
    say("ready")
