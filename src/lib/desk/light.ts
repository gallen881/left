/**
 * The light on the desk. The owner chooses only a few things: where the sun is, or that it follows the clock, how far the curtain is down, and the lamp's brightness and colour;
 * the real light values in the scene file are all computed from these here. Shared by the browser (preview), the server (saving) and the render script.
 */
export const TIMES = ['dawn', 'morning', 'noon', 'dusk', 'night'] as const;
export type Time = (typeof TIMES)[number];

interface Lamp {
	/** The brightness the owner chose, 0 to 1 */
	level: number;
	color: string;
	power: number;
	pos: number[];
	aim: number[];
}

/** The light section of the scene file; render_scene.py sets up its lamps straight from it. */
export interface Light {
	preset: Time;
	sun: { color: string; strength: number; azimuth: number; elevation: number; softness: number };
	window: { color: string; power: number };
	fill: { color: string; power: number };
	ambient: { color: string; strength: number };
	lamp: Lamp | null;
	exposure: number;
	/** How far the curtain is down, 0 to 1; missing means fully open */
	blind?: number;
	/** The light follows the real time in this time zone. The values above are then the morning's, with the lamp as it is in the evening; lightAt gives those of any other time */
	clock?: string;
}

export interface LightChoice {
	time: Time;
	blind: number;
	lamp: number;
	lampColor: string;
	/** The time zone of the clock the light follows; null when it stays at one time */
	clock: string | null;
}

type Sky = Pick<Light, 'sun' | 'window' | 'fill' | 'ambient' | 'exposure'>;

const SKY: Record<Time, Sky> = {
	dawn: {
		sun: { color: '#ffc6a0', strength: 3.4, azimuth: 19, elevation: 15, softness: 1.6 },
		window: { color: '#e2e6ff', power: 0.16 },
		fill: { color: '#e4e9ff', power: 0.085 },
		ambient: { color: '#d2dcf0', strength: 0.045 },
		exposure: 0.3
	},
	// The morning light of the starting desk, with the same values as scene/default.json
	morning: {
		sun: { color: '#fff0de', strength: 4.8, azimuth: 22, elevation: 30, softness: 1.2 },
		window: { color: '#fff3e2', power: 0.2 },
		fill: { color: '#eef3ff', power: 0.11 },
		ambient: { color: '#e4ecf2', strength: 0.05 },
		exposure: 0.2
	},
	noon: {
		sun: { color: '#fffaf2', strength: 6, azimuth: 30, elevation: 52, softness: 1 },
		window: { color: '#f6f9ff', power: 0.34 },
		fill: { color: '#f2f6ff', power: 0.17 },
		ambient: { color: '#e8f0f6', strength: 0.07 },
		exposure: 0.1
	},
	dusk: {
		sun: { color: '#ff9c56', strength: 4.4, azimuth: 26, elevation: 10, softness: 1.8 },
		window: { color: '#ffd4b4', power: 0.11 },
		fill: { color: '#dccbe6', power: 0.06 },
		ambient: { color: '#cbbad8', strength: 0.035 },
		exposure: 0.3
	},
	// The sun is replaced by the moon
	night: {
		sun: { color: '#9db8ff', strength: 0.6, azimuth: 24, elevation: 34, softness: 1.4 },
		window: { color: '#8ba6e6', power: 0.034 },
		fill: { color: '#93a8dc', power: 0.013 },
		ambient: { color: '#7388c0', strength: 0.012 },
		exposure: 1
	}
};

export const LAMP_COLORS = ['#ffa65c', '#ffc98f', '#fff1e0', '#ffb0b8', '#bcd2ff'];
export const LAMP = { power: 0.16, pos: [24, 0, 206], aim: [10, 30, 75] };

/** Turns the light the owner chose into the values in the scene file. */
export function lightOf({ time: chosen, blind, lamp, lampColor, clock }: LightChoice): Light {
	const time = clock ? 'morning' : chosen; // Whatever time it was when the owner started the clock makes no difference
	const { sun, window, ...rest } = SKY[time];
	const round = (v: number) => Math.round(v * 1e4) / 1e4;
	return {
		preset: time,
		// The curtain is white cloth: it blocks direct sun and leaves soft window light
		sun: { ...sun, strength: round(sun.strength * (1 - blind) ** 2) },
		window: { ...window, power: round(window.power * (1 - 0.35 * blind)) },
		...rest,
		lamp: lamp > 0 ? { level: lamp, color: lampColor, power: round(LAMP.power * lamp ** 2), pos: LAMP.pos, aim: LAMP.aim } : null,
		...(blind > 0 ? { blind } : {}),
		...(clock ? { clock } : {})
	};
}

export function choiceOf(light: Light): LightChoice {
	return { time: TIMES.includes(light.preset) ? light.preset : 'morning', blind: light.blind ?? 0, lamp: light.lamp?.level ?? 0, lampColor: light.lamp?.color ?? LAMP_COLORS[1], clock: light.clock ?? null };
}

/** When each time of day begins, in minutes after midnight */
const BEGINS: Record<Time, number> = { dawn: 5 * 60, morning: 8 * 60, noon: 11 * 60, dusk: 16 * 60, night: 18 * 60 + 30 };
/** When a light that follows the clock has its lamp on */
export const LAMPLIT: Time[] = ['dusk', 'night'];

export function isZone(zone: unknown): zone is string {
	try {
		return typeof zone === 'string' && zone.length < 60 && !!new Intl.DateTimeFormat('en', { timeZone: zone });
	} catch {
		return false;
	}
}

/** What a clock on the wall there shows now, in minutes after midnight */
export function minutesIn(zone: string, now = new Date()): number {
	const parts = new Intl.DateTimeFormat('en', { timeZone: zone, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(now);
	const [h, m, s] = ['hour', 'minute', 'second'].map((type) => Number(parts.find((p) => p.type === type)?.value));
	return h * 60 + m + s / 60;
}

/** What time of day it is there now, and in how many milliseconds the next one begins */
export function timeIn(zone: string, now = new Date()): { time: Time; left: number } {
	const minutes = minutesIn(zone, now);
	const time = TIMES.findLast((t) => BEGINS[t] <= minutes) ?? 'night'; // Before dawn it is still last night
	const next = TIMES.map((t) => BEGINS[t]).find((at) => at > minutes) ?? BEGINS.dawn + 24 * 60;
	return { time, left: Math.ceil((next - minutes) * 60_000) };
}

/** The light at one time of day. The same at any time, unless it follows the clock */
export const lightAt = (light: Light, time: Time): Light =>
	light.clock ? lightOf({ ...choiceOf(light), time, clock: null, lamp: LAMPLIT.includes(time) ? (light.lamp?.level ?? 0) : 0 }) : light;

/** The light of the whole day; null when it stays at one time */
export const dayOf = (light: Light) => (light.clock ? (Object.fromEntries(TIMES.map((t) => [t, lightAt(light, t)])) as Record<Time, Light>) : null);

/** The light the desk had at first. How dark the notes get is measured against it */
export const FIRST = lightOf({ time: 'morning', blind: 0, lamp: 0, lampColor: '#ffffff', clock: null });

/** The lights shot separately on film, in the order of their cells in the proof-light image. The last is the string lights. */
export const GROUPS = [...TIMES.map((t) => `sun-${t}`), 'window', 'fill', 'ambient', 'lamp', 'lights'];
/** Cells per row */
export const across = (groups: number) => Math.ceil(Math.sqrt(groups));
export const suns = () => Object.fromEntries(TIMES.map((t) => [t, SKY[t].sun]));

export function lin(hex: string): [number, number, number] {
	const v = parseInt(hex.slice(1), 16);
	return [v >> 16, (v >> 8) & 255, v & 255].map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
}

/** How bright each light should be now and in what colour (linear), in the order of GROUPS; the film was shot with white light of strength 1. string is the look of the string lights, left out when not hung. */
export function gains(light: Light, string?: { color: string }): [number, number, number][] {
	const g = (color: string, power: number) => lin(color).map((c) => c * power) as [number, number, number];
	return [
		...TIMES.map((t) => (t === light.preset ? g(light.sun.color, light.sun.strength) : ([0, 0, 0] as [number, number, number]))),
		g(light.window.color, light.window.power),
		g(light.fill.color, light.fill.power),
		g(light.ambient.color, light.ambient.strength),
		light.lamp ? g(light.lamp.color, light.lamp.power) : [0, 0, 0],
		string ? g(string.color, 1) : [0, 0, 0]
	];
}
