/**
 * The darkroom: when the owner changes a colour, a material or the light, the desk is developed again in the browser at once.
 *
 * Rendering also shoots a set of film (the proof): what each lamp lights on its own, which surface each pixel belongs to,
 * and the grain of every material. New light only needs the film added up again, and a new colour only needs that surface's
 * colour replaced; put through the same display lookup table, this gives the colours Blender would produce. What is shown is
 * "the original photo + the difference between the new and old developments", so with no changes it is identical to the photo.
 * It draws only when something changes, and leaves the graphics card alone otherwise.
 */
import { expose, FILM, FILM_GAIN, FILM_SPAN, LIGHT_GAMMA, paperTint } from './film';
import { LIGHTS } from './decor';
import { across, gains, GROUPS, lightOf, lin, type Light } from './light';
import { kindsOf, type Looks } from './looks';

export interface Proof {
	light: string;
	share: string;
	parts: string;
	grain: string;
	film: string;
	/** How bright the brightest spot of each film cell is */
	tops: number[];
	/** Which surface is number 1, 2, ... in the parts image */
	surfaces: string[];
	/** The brightness of white paper on the board under each light */
	paper: [number, number, number][];
}

export interface Setting {
	looks: Looks;
	light: Light;
}

const MOST = 256; // The most surfaces there can be (an id is one byte)

const VERTEX = `#version 300 es
void main() {
	vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
	gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D photo, light, share, parts, grain, looks;
uniform sampler3D film;
uniform vec2 size;
uniform vec4 drawer;
uniform vec3 was[${GROUPS.length}], now[${GROUPS.length}];
uniform vec3 echo; // How many times stronger the light bouncing around the room becomes
uniform float hover, glow;
uniform vec2 cells; // The film cells: columns and rows
out vec4 result;

// Each column of looks is a surface: the upper row as in the photo, the lower row as it is now (colour, and which material; negative means metal)
vec4 look(float part, int row) { return texelFetch(looks, ivec2(int(part + 0.5), row), 0); }
float grained(vec4 l, vec3 g) { return l.a < -0.5 ? 1.0 : (l.a < 0.5 ? g.r : l.a < 1.5 ? g.g : g.b) * 1.275; }

vec3 develop(vec3 v) {
	vec3 t = log2(max(v, 0.0) * ${FILM_GAIN.toFixed(1)} + 1.0) / ${FILM_SPAN.toFixed(6)};
	return texture(film, (clamp(t, 0.0, 1.0) * ${(FILM - 1).toFixed(1)} + 0.5) / ${FILM.toFixed(1)}).rgb;
}

float luma(vec3 v) { return dot(v, vec3(0.2126, 0.7152, 0.0722)); }

/** The same light on a surface of another colour: scattered light changes colour, gloss keeps the colour of the lamp */
vec3 repaint(vec3 seen, vec3 before, vec3 after, float dyed) {
	vec3 falling = seen / before; // The light arriving here, before it takes on the surface's colour
	vec3 shine = min(falling / max(luma(falling), 1e-6) * luma(seen) * (1.0 - dyed), seen);
	return (seen - shine) * after / before + shine;
}

float cover(ivec2 at, float n) {
	vec3 p = texelFetch(parts, clamp(at, ivec2(0), ivec2(size) - 1), 0).rgb;
	return (abs(p.r * 255.0 - n) < 0.5 ? p.b : 0.0) + (abs(p.g * 255.0 - n) < 0.5 ? 1.0 - p.b : 0.0);
}

void main() {
	vec2 xy = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
	vec2 uv = xy / size;
	ivec2 at = ivec2(xy);
	vec3 base = texture(photo, uv).rgb;

	vec3 p = texelFetch(parts, at, 0).rgb;
	float a = p.r * 255.0, b = p.g * 255.0;
	vec3 g = texture(grain, uv).rgb;
	vec4 a0 = look(a, 0), a1 = look(a, 1), b0 = look(b, 0), b1 = look(b, 1);
	vec3 before = mix(b0.rgb * grained(b0, g), a0.rgb * grained(a0, g), p.b);
	vec3 after = mix(b1.rgb * grained(b1, g), a1.rgb * grained(a1, g), p.b);
	vec2 s = texture(share, uv).rg;
	// The surface only colours scattered light; gloss has the colour of the lamp. Metal is the opposite and colours everything
	float dyed = mix(b0.a < -0.5 ? 1.0 : s.r, a0.a < -0.5 ? 1.0 : s.r, p.b);

	vec3 old = vec3(0.0), fresh = vec3(0.0);
	vec2 inset = 0.5 / (size * 0.5);
	vec2 cell = clamp(uv, inset, 1.0 - inset);
	for (int i = 0; i < ${GROUPS.length}; i++) {
		if (dot(was[i] + now[i], vec3(1.0)) <= 0.0) continue;
		vec3 beam = pow(textureLod(light, (cell + vec2(i % int(cells.x), i / int(cells.x))) / cells, 0.0).rgb, vec3(${LIGHT_GAMMA.toFixed(1)}));
		old += beam * was[i];
		fresh += beam * now[i];
	}
	vec3 seen = repaint(fresh, max(before, vec3(0.004)), max(after, vec3(0.004)), dyed) * mix(vec3(1.0), echo, s.g);
	// The detail the photo has beyond the film. The more the light here changed, the less the old detail counts, so no edges of old shadows remain
	float kept = exp(-1.4 * abs(log2(max(luma(seen), 1e-5) / max(luma(old), 1e-5))));
	vec3 fresh_print = develop(seen), old_print = develop(old);
	vec3 c = fresh_print + (base - old_print) * kept;
	// The open drawer was shot with its own focus and is much sharper than the film: keep its detail in proportion here, so the tools do not blur
	vec2 edge = min(xy - drawer.xy, drawer.zw - xy) / 24.0;
	float inside = clamp(min(edge.x, edge.y), 0.0, 1.0);
	c = mix(c, fresh_print * clamp((base + 0.03) / (old_print + 0.03), 0.3, 3.0), inside * (1.0 - kept));

	// The surface pointed at: a little brighter, with a glow along its true outline
	if (glow > 0.0 && hover > 0.5) {
		// Blurred edges are slightly noisy; averaging the neighbourhood first keeps the line clean
		float near = cover(at, hover), halo = 0.0;
		for (int i = 0; i < 12; i++) {
			vec2 d = vec2(cos(float(i) * 0.5236), sin(float(i) * 0.5236));
			near += cover(at + ivec2(round(d * 1.5)), hover) + cover(at + ivec2(round(d * 3.0)), hover);
			halo += cover(at + ivec2(round(d * 6.0)), hover) + cover(at + ivec2(round(d * 10.0)), hover);
		}
		near /= 25.0;
		float outside = 1.0 - smoothstep(0.3, 0.7, near);
		float rim = 1.0 - smoothstep(0.0, 0.3, abs(near - 0.4));
		c = mix(c, c * 1.1 + 0.012, (1.0 - outside) * glow);
		c = mix(c, vec3(1.0, 0.99, 0.97), clamp(rim * 0.9 + halo / 24.0 * outside * 0.55, 0.0, 1.0) * glow);
	}
	float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
	result = vec4(c + noise / 255.0, 1.0);
}`;

const image = async (url: string) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

function pixels(source: CanvasImageSource, w: number, h: number) {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d', { willReadFrequently: true })!;
	ctx.drawImage(source, 0, 0);
	return ctx.getImageData(0, 0, w, h);
}

type RGB = [number, number, number];
const flat = (list: RGB[]) => new Float32Array(list.flat());

/** The average colour of the room: mostly wall, then floor and desk */
function room(looks: Looks): RGB {
	const share: [string, number][] = [['room.wall', 0.72], ['room.floor', 0.18], ['desk.top', 0.05], ['board.surface', 0.05]];
	return [0, 1, 2].map((c) => share.reduce((sum, [id, w]) => sum + w * (looks[id] ? lin(looks[id].color)[c] : 0.5), 0)) as RGB;
}

export class Darkroom {
	#gl: WebGL2RenderingContext;
	#at: Record<string, WebGLUniformLocation | null> = {};
	#proof: Proof;
	#which: ImageData;
	#film: ImageData;
	#old: Setting;
	#looks = new Float32Array(MOST * 2 * 4);
	/** The light on screen now; it moves slowly to the new one when changed */
	#gains: RGB[];
	#target: RGB[];
	#echo: RGB = [1, 1, 1];
	#hover = 0;
	#glow = 0;
	#queued = 0;
	/** When the previous frame of a light change was drawn */
	#walking = 0;
	#calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** photos: the photo, and where the patches on top of it (the open drawer) go */
	static async open(canvas: HTMLCanvasElement, base: string, proof: Proof, photos: { src: string; at: [number, number] }[], old: Setting): Promise<Darkroom> {
		const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
		if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) throw new Error('webgl2');
		const [light, share, parts, grain, film, ...layers] = await Promise.all([proof.light, proof.share, proof.parts, proof.grain, proof.film, ...photos.map((p) => p.src)].map((f) => image(base + f)));
		const whole = document.createElement('canvas');
		whole.width = canvas.width;
		whole.height = canvas.height;
		const ctx = whole.getContext('2d')!;
		layers.forEach((layer, i) => ctx.drawImage(layer, ...photos[i].at));
		const patch = photos.length > 1 ? [...photos[1].at, photos[1].at[0] + layers[1].width, photos[1].at[1] + layers[1].height] : [0, 0, 0, 0];
		return new Darkroom(gl, proof, old, patch, { photo: whole, light, share, grain }, pixels(parts, parts.width, parts.height), pixels(film, film.width, film.height));
	}

	private constructor(gl: WebGL2RenderingContext, proof: Proof, old: Setting, drawer: number[], maps: Record<string, TexImageSource>, which: ImageData, film: ImageData) {
		this.#gl = gl;
		this.#proof = proof;
		this.#old = old;
		this.#which = which;
		this.#film = film;
		this.#gains = this.#target = this.#lit(old);

		const program = gl.createProgram()!;
		for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
			const shader = gl.createShader(type)!;
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'program');
		gl.useProgram(program);
		for (const name of ['photo', 'light', 'share', 'parts', 'grain', 'looks', 'film', 'size', 'drawer', 'was', 'now', 'echo', 'hover', 'glow', 'cells']) this.#at[name] = gl.getUniformLocation(program, name);

		const texture = (unit: number, name: string, target: number, filter: number) => {
			gl.activeTexture(gl.TEXTURE0 + unit);
			gl.bindTexture(target, gl.createTexture());
			for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, side, gl.CLAMP_TO_EDGE);
			gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter);
			gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
			gl.uniform1i(this.#at[name], unit);
		};
		['photo', 'light', 'share', 'grain'].forEach((name, unit) => {
			texture(unit, name, gl.TEXTURE_2D, gl.LINEAR);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, maps[name]);
		});
		texture(4, 'parts', gl.TEXTURE_2D, gl.NEAREST);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, which.width, which.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, which.data);
		// Stack the lookup table's row of 48 slices back into a cube
		const cube = new Uint8Array(FILM ** 3 * 4);
		for (let b = 0; b < FILM; b++) for (let g = 0; g < FILM; g++) cube.set(film.data.subarray((g * FILM + b) * FILM * 4, (g * FILM + b + 1) * FILM * 4), (b * FILM + g) * FILM * 4);
		texture(5, 'film', gl.TEXTURE_3D, gl.LINEAR);
		gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, FILM, FILM, FILM, 0, gl.RGBA, gl.UNSIGNED_BYTE, cube);
		texture(6, 'looks', gl.TEXTURE_2D, gl.NEAREST);

		gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
		gl.uniform2f(this.#at.size, gl.drawingBufferWidth, gl.drawingBufferHeight);
		gl.uniform4fv(this.#at.drawer, drawer);
		const cols = across(proof.tops.length);
		gl.uniform2f(this.#at.cells, cols, Math.ceil(proof.tops.length / cols));
		gl.uniform3fv(this.#at.was, flat(this.#gains));
		this.#row(0, old.looks);
		this.#row(1, old.looks);
		this.#draw();
	}

	/** What to multiply each film cell by: the light's strength and colour, the exposure, and the peak that was divided out when saving */
	#lit = ({ light, looks }: Setting): RGB[] => gains(light, looks[LIGHTS]).map((g, i) => g.map((v) => v * 2 ** light.exposure * (this.#proof.tops[i] ?? 0)) as RGB); // Older film has no cell for the string lights

	#row(row: 0 | 1, looks: Looks) {
		this.#looks.set([1, 1, 1, 0], row * MOST * 4); // Number 0: things that cannot be changed; the grain image holds their brightness itself
		this.#proof.surfaces.forEach((id, i) => {
			const look = looks[id] ?? this.#old.looks[id];
			if (!look) return;
			// Which materials a cloth thing uses depends only on what it is now: sticky notes are paper, the others are books and albums
			const kinds = kindsOf(id, look.material === 'paper' ? 'sticky' : undefined);
			if (look.material === 'glow') return this.#looks.set([1, 1, 1, 0], (row * MOST + i + 1) * 4); // Things that glow: what changes is the light, not the surface
			this.#looks.set([...lin(look.color), look.material === 'brass' ? -1 : Math.max(0, kinds.indexOf(look.material))], (row * MOST + i + 1) * 4);
		});
	}

	#draw(at = 0) {
		this.#queued = 0;
		const gl = this.#gl;
		// One step towards the new light, by elapsed time, so slow computers arrive just as soon; stop when close enough
		const step = 1 - Math.exp(-(this.#walking ? Math.min(400, at - this.#walking) : 16) / 90);
		let moving = false;
		this.#gains = this.#gains.map((g, i) =>
			g.map((v, c) => {
				const to = this.#target[i][c];
				if (this.#calm || Math.abs(to - v) < 1e-4 + 0.004 * Math.max(to, v)) return to;
				moving = true;
				return v + (to - v) * step;
			}) as RGB
		);
		gl.activeTexture(gl.TEXTURE6);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MOST, 2, 0, gl.RGBA, gl.FLOAT, this.#looks);
		gl.uniform3fv(this.#at.now, flat(this.#gains));
		gl.uniform3fv(this.#at.echo, this.#echo);
		gl.uniform1f(this.#at.hover, this.#hover);
		gl.uniform1f(this.#at.glow, this.#glow);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		this.#walking = moving ? at : 0;
		if (moving) this.#queue();
	}

	#queue() {
		this.#queued ||= requestAnimationFrame((at) => this.#draw(at));
	}

	/** Put in the new colours and light */
	set(setting: Setting) {
		const { looks } = setting;
		this.#row(1, looks);
		this.#target = this.#lit(setting);
		// With darker walls, less light bounces around the whole room
		const [a, b] = [room(this.#old.looks), room(looks)];
		this.#echo = a.map((v, c) => (b[c] / (1 - b[c])) / (v / (1 - v))) as RGB;
		this.#queue();
	}

	point(id: string | null) {
		this.#hover = id ? this.#proof.surfaces.indexOf(id) + 1 : 0;
		this.#glow = this.#hover ? 1 : 0;
		this.#queue();
	}

	/** Which surface is at this point of the photo. For small things (handles, sticky notes) a few pixels around also count. */
	surfaceAt(x: number, y: number): string | null {
		const { width, height, data } = this.#which;
		const at = (px: number, py: number) => (px < 0 || py < 0 || px >= width || py >= height ? 0 : data[(py * width + px) * 4]);
		const [cx, cy] = [Math.floor(x), Math.floor(y)];
		const here = this.#proof.surfaces[at(cx, cy) - 1] ?? null;
		const small = (id: string | null) => !!id && (!id.includes('.') || id === 'desk.knobs' || id === 'toolDrawer.lock');
		if (small(here)) return here;
		for (const r of [2, 4, 6])
			for (let i = 0; i < 8; i++) {
				const near = this.#proof.surfaces[at(cx + Math.round(r * Math.cos(i * 0.785)), cy + Math.round(r * Math.sin(i * 0.785))) - 1] ?? null;
				if (small(near)) return near;
			}
		return here;
	}

	/** The colour of the notes on the board under this light */
	paper({ light, looks }: Setting): string {
		const film = (v: RGB) => expose(this.#film.data, 4, v);
		const under = (l: Light, string?: { color: string }) => ({ gains: gains(l, string), exposure: l.exposure });
		return paperTint(film, this.#proof.paper, under(light, looks[LIGHTS]), under(lightOf({ time: 'morning', blind: 0, lamp: 0, lampColor: '#ffffff' })));
	}

	close() {
		cancelAnimationFrame(this.#queued);
		this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}
