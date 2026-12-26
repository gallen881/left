/**
 * The light on the desk. The owner chooses only three things: where the sun is, how far the curtain is down, and the lamp's brightness and colour;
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
}

export interface LightChoice {
	time: Time;
	blind: number;
	lamp: number;
	lampColor: string;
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
export function lightOf({ time, blind, lamp, lampColor }: LightChoice): Light {
	const { sun, window, ...rest } = SKY[time];
	const round = (v: number) => Math.round(v * 1e4) / 1e4;
	return {
		preset: time,
		// The curtain is white cloth: it blocks direct sun and leaves soft window light
		sun: { ...sun, strength: round(sun.strength * (1 - blind) ** 2) },
		window: { ...window, power: round(window.power * (1 - 0.35 * blind)) },
		...rest,
		lamp: lamp > 0 ? { level: lamp, color: lampColor, power: round(LAMP.power * lamp ** 2), pos: LAMP.pos, aim: LAMP.aim } : null,
		...(blind > 0 ? { blind } : {})
	};
}

export function choiceOf(light: Light): LightChoice {
	return { time: TIMES.includes(light.preset) ? light.preset : 'morning', blind: light.blind ?? 0, lamp: light.lamp?.level ?? 0, lampColor: light.lamp?.color ?? LAMP_COLORS[1] };
}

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
