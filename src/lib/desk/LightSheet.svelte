<script lang="ts">
	// The light bulb: the window and the lamp outside the picture. Drag the sun across the sky, pull down the curtain, turn up the lamp, and the desk follows at once.
	// Below every action is an invisible native slider, so mouse, touch and arrow keys all work.
	// The clock below the window makes the light follow the real time: the sun walks by itself, and the lamp is on in the evening.
	// The sun can still be dragged then, to look at the other times of day; where the real one is stays marked.
	import { onMount } from 'svelte';
	import { LAMP_COLORS, LAMPLIT, minutesIn, TIMES, timeIn, type LightChoice, type Time } from './light';
	import { TIME_NAMES as NAMES } from './names';
	import Sheet from './Sheet.svelte';
	import type { Studio } from './studio.svelte';

	let { studio }: { studio: Studio } = $props();

	const SKY: Record<Time, [string, string]> = { dawn: ['#aebfe2', '#f7d2bb'], morning: ['#a4c9e8', '#e9f1ee'], noon: ['#74aee0', '#cde5f5'], dusk: ['#6a76ae', '#f5a269'], night: ['#121a36', '#3a4c84'] };
	/** The five places where the sun stops; the last is the risen moon */
	const STOPS: [number, number][] = [[40, 134], [92, 84], [144, 60], [196, 122], [248, 68]];
	const BULBS = ['燭光', '暖黃', '白', '粉紅', '淡藍'];

	const c = $derived(studio.choice);
	const n = $derived(TIMES.indexOf(c.time));
	const change = (part: Partial<LightChoice>) => (studio.choice = { ...studio.choice, ...part });
	const drop = $derived(20 + c.blind * 140); // The lower edge of the curtain
	const night = $derived(c.time === 'night');

	/** What the clock shows while it stands still: about the time where the sun is */
	const HOURS: Record<Time, number> = { dawn: 6.25, morning: 9.5, noon: 12.5, dusk: 17.25, night: 21 };
	let ticked = $state(new Date());
	onMount(() => {
		const timer = setInterval(() => (ticked = new Date()), 1000);
		return () => clearInterval(timer);
	});
	/** Where the real sun is, when the light follows it */
	const real = $derived(c.clock ? timeIn(c.clock, ticked).time : null);
	const live = $derived(real === c.time);
	const minutes = $derived(c.clock && live ? minutesIn(c.clock, ticked) : HOURS[c.time] * 60);
	const lamplit = $derived(!c.clock || LAMPLIT.includes(c.time));

	/** How bright the lamp was, for when the clock is started again */
	let evening = 0;
	function wind() {
		if (c.clock) {
			// It stays as it looks now
			evening = c.lamp;
			change({ clock: null, lamp: lamplit ? c.lamp : 0 });
		} else {
			const clock = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
			change({ clock, time: timeIn(clock).time, lamp: c.lamp || evening || 0.6 });
		}
	}
	/** Changes the lamp. In the daytime it would be off, so look at the evening */
	const tend = (part: Partial<LightChoice>) => change(lamplit ? part : { ...part, time: 'night' });

	let sheet = $state<HTMLElement>();
	$effect(() => sheet?.querySelector('input')?.focus({ preventScroll: true }));
</script>

<Sheet bind:element={sheet} side="right" accent={studio.light.sun.color} labelledby="light-title">
	<h2 id="light-title" class="visually-hidden">光線</h2>

	<div class="window">
		<svg viewBox="0 0 320 190" aria-hidden="true">
			<defs>
				{#each TIMES as t}
					<linearGradient id="sky-{t}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={SKY[t][0]} /><stop offset="1" stop-color={SKY[t][1]} /></linearGradient>
				{/each}
				<radialGradient id="shine"><stop offset="0.3" stop-color="#fff6dc" stop-opacity="0.85" /><stop offset="1" stop-color="#fff6dc" stop-opacity="0" /></radialGradient>
				<clipPath id="glass"><rect x="16" y="16" width="260" height="148" /></clipPath>
			</defs>
			<g clip-path="url(#glass)">
				{#each TIMES as t}<rect class="sky" x="16" y="16" width="260" height="148" fill="url(#sky-{t})" style:opacity={c.time === t ? 1 : 0} />{/each}
				<g class="stars" style:opacity={night ? 1 : 0}>
					{#each [[52, 44], [84, 96], [122, 36], [166, 92], [190, 40], [214, 128], [102, 140], [36, 118]] as [x, y]}<circle cx={x} cy={y} r="1.3" />{/each}
				</g>
				<path class="hill" d="M10 170 L10 150 C50 134 88 150 126 146 C170 138 214 152 282 140 L282 170 Z" style:opacity={night ? 0.8 : 0.34} />
				<path class="bar" d="M146 16 V164 M16 92 H276" />
				<!-- The path across the sky, drawn in front of the window frame so that every stop is visible -->
				<path class={['way', { night, runs: c.clock }]} d="M40 134 C52 106 72 88 92 84 C110 64 126 60 144 60 C166 60 184 92 196 122 C214 122 232 92 248 68" />
				{#each STOPS as [x, y], i}{#if i !== n}<circle class={['stop', { night, real: TIMES[i] === real }]} cx={x} cy={y} r={TIMES[i] === real ? 5.5 : 3.4} />{/if}{/each}
				<g class="orb" style:transform="translate({STOPS[n][0]}px, {STOPS[n][1]}px)">
					<circle r="34" fill="url(#shine)" style:opacity={night ? 0.4 : 1} />
					<circle class="sun" r="14" fill={{ dawn: '#ffcf9c', morning: '#ffe08a', noon: '#fff0b0', dusk: '#ff9a56', night: '#eef1fb' }[c.time]} />
					<g class="craters" style:opacity={night ? 1 : 0}><circle cx="-4" cy="-3" r="3.4" /><circle cx="5" cy="4" r="2.4" /><circle cx="3" cy="-7" r="1.6" /></g>
				</g>
				<!-- The curtain -->
				<g style:transform="translateY({drop - 164}px)">
					<rect class="cloth" x="16" y="10" width="260" height="154" />
					<rect class="hem" x="16" y="157" width="260" height="7" />
				</g>
			</g>
			<rect class="frame" x="12" y="12" width="268" height="156" />
			<path class="sill" d="M4 168 H288 V178 H4 Z" />
			<rect class="roller" x="10" y="8" width="272" height="12" rx="3" />
			<!-- The pull cord -->
			<path class="cord" d="M300 14 V{drop - 4}" />
			<path class="cord" d="M276 14 C286 10 294 10 300 14" />
			<circle class="ring" cx="300" cy={drop + 5} r="8" />
		</svg>
		<input class="sky-range" type="range" min="0" max="4" step="1" value={n} aria-label="時間" aria-valuetext={NAMES[c.time]} oninput={(e) => change({ time: TIMES[+e.currentTarget.value] })} />
		<input class="cord-range" type="range" min="0" max="1" step="0.05" value={c.blind} aria-label="窗簾" aria-valuetext={c.blind ? `拉下 ${Math.round(c.blind * 100)}%` : '全部拉起來'} oninput={(e) => change({ blind: +e.currentTarget.value })} />
	</div>
	<div class="time">
		<button class={['clock', 'named', { runs: c.clock }]} type="button" aria-pressed={!!c.clock} aria-label="跟著真實時間" data-name="跟著真實時間" onclick={wind}>
			<svg viewBox="0 0 64 68" aria-hidden="true">
				<path class="foot" d="M17 56 L11 65 M47 56 L53 65" />
				<path class="arm" d="M32 12 V5 M27 5 H37" />
				<path class="bell" d="M8 20 C6 11 16 4 25 9 Z M56 20 C58 11 48 4 39 9 Z" />
				<circle class="body" cx="32" cy="36" r="25" />
				<circle class="face" cx="32" cy="36" r="19.5" />
				<path class="ticks" d="M32 19.5 V23 M32 49 V52.5 M15.5 36 H19 M45 36 H48.5" />
				<g class="hands">
					<path class="hour" d="M32 38 V26" style:rotate="{minutes / 2}deg" />
					<path class="minute" d="M32 39 V21" style:rotate="{Math.floor(minutes) * 6}deg" />
					{#if c.clock && live}<path class="second" d="M32 41 V20" style:rotate="{Math.round((minutes % 1) * 60) * 6}deg" />{/if}
				</g>
				<circle class="hub" cx="32" cy="36" r="1.8" />
			</svg>
		</button>
		<span aria-hidden="true">{NAMES[c.time]}</span>
	</div>

	<div class="lamp" style:--bulb={c.lampColor} style:--level={c.lamp} style:--glow={lamplit ? c.lamp : 0}>
		<svg class="shade" viewBox="0 0 120 112" aria-hidden="true">
			<defs><linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop class="near" offset="0" /><stop class="far" offset="1" /></linearGradient></defs>
			<path class="cone" fill="url(#beam)" d="M22 58 L98 58 L120 112 L0 112 Z" />
			<path class="cord" d="M60 0 V22" />
			<circle class="bulb" cx="60" cy="59" r="11" />
			<path class="dome" d="M52 22 H68 L70 30 C90 34 102 46 104 60 C78 65 42 65 16 60 C18 46 30 34 50 30 Z" />
			<path class="gleam" d="M28 53 C32 44 40 38 50 35" />
		</svg>
		<div class="dial">
			<div class="slider">
				<svg viewBox="0 0 200 28" preserveAspectRatio="none" aria-hidden="true"><path d="M4 20 L196 8 L196 20 Z" /><path class="fill" d="M4 20 L196 8 L196 20 Z" style:clip-path="inset(0 {100 - c.lamp * 100}% 0 0)" /></svg>
				<span class="knob" aria-hidden="true"></span>
				<input type="range" min="0" max="1" step="0.05" value={c.lamp} aria-label="檯燈" aria-valuetext={c.lamp ? `${c.clock ? '傍晚以後' : ''}亮度 ${Math.round(c.lamp * 100)}%` : '關著'} oninput={(e) => tend({ lamp: +e.currentTarget.value })} />
			</div>
			<fieldset>
				<legend class="visually-hidden">檯燈的顏色</legend>
				{#each LAMP_COLORS as color, i}
					<label class="named" data-name={BULBS[i]}>
						<!-- Changing the bulb while the lamp is off also turns it on -->
						<input class="visually-hidden" type="radio" name="bulb" value={color} aria-label={BULBS[i]} checked={c.lampColor === color} onchange={() => tend({ lampColor: color, lamp: c.lamp || 0.6 })} />
						<svg viewBox="0 0 32 44" aria-hidden="true">
							<path fill={color} d="M16 3 C25 3 29 10 28 17 C27 23 22 25 21.4 31 L10.6 31 C10 25 5 23 4 17 C3 10 7 3 16 3 Z" />
							<path class="cap" d="M10.8 31 H21.2 V38 C20 41.4 12 41.4 10.8 38 Z M11 34.4 H21" />
							<path class="wire" d="M12.6 30 L13.6 18 L16 21 L18.4 18 L19.4 30" />
						</svg>
					</label>
				{/each}
			</fieldset>
		</div>
	</div>
</Sheet>

<style>
	svg {
		display: block;
		overflow: visible;
	}
	.window {
		position: relative;
		container-type: inline-size;
	}
	.window svg {
		width: 100%;
		filter: drop-shadow(1px 3px 3px rgb(45 32 20 / 0.26));
	}
	.sky,
	.stars,
	.craters,
	.hill {
		transition: opacity 420ms ease;
	}
	.stars {
		fill: #f3f0e2;
	}
	.way {
		fill: none;
		stroke: rgb(52 48 44 / 0.5);
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-dasharray: 1 6;
	}
	.stop {
		fill: rgb(251 250 247 / 0.75);
		stroke: rgb(52 48 44 / 0.55);
		stroke-width: 1.2;
	}
	.way.night {
		stroke: rgb(251 250 247 / 0.5);
	}
	.stop.night {
		fill: rgb(251 250 247 / 0.35);
		stroke: rgb(251 250 247 / 0.6);
	}
	/* The sun is on its way: the path is walked, not chosen from */
	.way.runs {
		stroke-width: 2;
		stroke-dasharray: none;
	}
	/* Where the real sun is, while another time is looked at */
	.stop.real {
		fill: #ffe08a;
		stroke: rgb(52 48 44 / 0.7);
	}
	.hill {
		fill: #2f3f3a;
	}
	.orb {
		transition: transform 420ms var(--ease-out);
	}
	.sun {
		stroke: rgb(45 32 20 / 0.28);
		stroke-width: 1;
		transition: fill 420ms ease;
	}
	.craters {
		fill: #cfd5ea;
	}
	.cloth {
		fill: #f4efe4;
		opacity: 0.9;
	}
	.hem {
		fill: #ddd4c2;
	}
	.bar {
		fill: none;
		stroke: #f3ecdc;
		stroke-width: 6;
	}
	.frame {
		fill: none;
		stroke: #f3ecdc;
		stroke-width: 9;
	}
	.sill,
	.roller {
		fill: #efe7d6;
		stroke: rgb(45 32 20 / 0.2);
		stroke-width: 0.8;
	}
	.cord {
		fill: none;
		stroke: #7a6a55;
		stroke-width: 1.8;
	}
	.ring {
		fill: none;
		stroke: #94692c;
		stroke-width: 3.6;
	}

	/* Invisible native sliders cover the drawing; their thumbs are as big as the sun and the pull ring drawn below (the drawing is 320 units wide) */
	input[type='range'] {
		position: absolute;
		margin: 0;
		appearance: none;
		background: none;
		opacity: 0;
		cursor: grab;
		touch-action: none;
	}
	input[type='range']:active {
		cursor: grabbing;
	}
	.sky-range,
	.cord-range {
		--u: calc(100cqw / 320);
		--thumb: calc(32 * var(--u));
	}
	.sky-range {
		left: calc(24 * var(--u));
		top: calc(16 * var(--u));
		width: calc(240 * var(--u));
		height: calc(148 * var(--u));
	}
	.cord-range {
		writing-mode: vertical-lr;
		left: calc(280 * var(--u));
		top: calc(9 * var(--u));
		width: calc(40 * var(--u));
		height: calc(172 * var(--u));
	}
	input::-webkit-slider-runnable-track {
		width: 100%;
		height: 100%;
	}
	input::-webkit-slider-thumb {
		appearance: none;
		inline-size: var(--thumb, 28px);
		block-size: 100%;
	}
	input::-moz-range-thumb {
		inline-size: var(--thumb, 28px);
		block-size: 100%;
		border: 0;
	}
	/* With the keyboard, the focus ring is drawn around the sun, the pull ring and the lamp */
	.window:has(.sky-range:focus-visible) .sun,
	.window:has(.cord-range:focus-visible) .ring {
		stroke: var(--graphite);
		stroke-width: 3;
	}
	.window:has(.cord-range:focus-visible) .ring {
		stroke-width: 5;
	}

	/* On a phone the window is smaller: the desk above is what the light is for */
	@media (max-width: 640px) and (orientation: portrait) {
		.window {
			width: min(100%, 17.5rem);
			margin: 0 auto;
		}
	}
	@media (pointer: coarse) {
		label {
			width: 32px;
		}
	}
	.time {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.9rem;
		margin: 0.5rem 0 1rem;
		font-size: var(--step--1);
	}
	/* Chosen the same way as the bulbs: it lifts, with a pencil line below. While it stands still it is faded */
	.clock {
		width: 54px;
		padding: 0 0 9px;
		border: 0;
		background: none;
		cursor: pointer;
		transition: translate 220ms var(--ease-out);
	}
	.clock svg {
		width: 100%;
		opacity: 0.5;
		filter: drop-shadow(1px 2px 1.5px rgb(45 32 20 / 0.32));
		transition: opacity 220ms ease;
	}
	.clock:hover {
		translate: 0 -2px;
	}
	.clock:hover svg {
		opacity: 0.8;
	}
	.clock.runs {
		translate: 0 -3px;
	}
	.clock.runs svg {
		opacity: 1;
	}
	.clock.runs::before {
		content: '';
		position: absolute;
		inset: auto 0 -1px;
		height: 6px;
		background: var(--stroke) 50% / 100% 100% no-repeat;
	}
	.clock :is(.body, .bell, .face) {
		stroke: rgb(45 32 20 / 0.4);
		stroke-width: 1;
	}
	.body,
	.bell {
		fill: #c79a4b;
	}
	.face {
		fill: #f3ecdc;
	}
	.clock path:not(.bell) {
		fill: none;
		stroke-linecap: round;
	}
	.foot,
	.arm {
		stroke: #7a5c3d;
		stroke-width: 3.4;
	}
	.ticks {
		stroke: rgb(45 32 20 / 0.5);
		stroke-width: 1.6;
	}
	.hands path {
		stroke: var(--graphite);
		stroke-width: 2.4;
		transform-origin: 32px 36px;
		transition: rotate 420ms var(--ease-out);
	}
	.hands .hour {
		stroke-width: 3.2;
	}
	.hands .second {
		stroke: #9a3b2e;
		stroke-width: 1.3;
		transition: none;
	}
	.hub {
		fill: var(--graphite);
	}

	.lamp {
		display: grid;
		grid-template-columns: 34% 1fr;
		align-items: end;
		gap: 1.4rem;
		margin-bottom: 0.8rem;
	}
	.shade {
		width: 100%;
	}
	.cone {
		opacity: var(--glow);
	}
	.near,
	.far {
		stop-color: var(--bulb);
	}
	.far {
		stop-opacity: 0;
	}
	.bulb {
		fill: color-mix(in srgb, var(--bulb) calc(30% + var(--glow) * 70%), #cfc7b8);
	}
	.dome {
		fill: #4b5a55;
		stroke: rgb(45 32 20 / 0.35);
		stroke-width: 0.8;
	}
	.gleam {
		fill: none;
		stroke: rgb(255 253 248 / 0.45);
		stroke-width: 3;
		stroke-linecap: round;
	}
	/* A stroke that goes from thin to thick: brighter to the right */
	.slider {
		position: relative;
		height: 34px;
	}
	.slider svg {
		width: 100%;
		height: 28px;
	}
	.slider path {
		fill: rgb(52 48 44 / 0.16);
		stroke: rgb(52 48 44 / 0.6);
		stroke-width: 1.2;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
	.slider .fill {
		fill: color-mix(in srgb, var(--bulb) 88%, #7a5c3d);
	}
	/* The knob: how bright it is now. At the far left when off */
	.knob {
		position: absolute;
		top: 5px;
		left: calc(2% + var(--level) * 96%);
		width: 18px;
		height: 18px;
		margin-left: -9px;
		border-radius: 50%;
		background: radial-gradient(circle at 36% 30%, #f6deb0, #c79a4b 58%, #94692c);
		box-shadow: 1px 2px 3px rgb(45 32 20 / 0.42);
	}
	.slider input {
		inset: -4px -6px;
		width: calc(100% + 12px);
		height: 42px;
		--thumb: 12px;
	}
	.slider:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 4px;
		border-radius: 2px;
	}
	fieldset {
		display: flex;
		justify-content: space-between;
		margin: 0.5rem 0 0;
		padding: 0;
		border: 0;
	}
	label {
		position: relative;
		width: 26px;
		padding-bottom: 9px;
		cursor: pointer;
		transition: translate 220ms var(--ease-out);
	}
	label svg {
		width: 100%;
		filter: drop-shadow(1px 2px 1.5px rgb(45 32 20 / 0.32));
	}
	label path {
		stroke: rgb(45 32 20 / 0.4);
		stroke-width: 1;
		stroke-linejoin: round;
	}
	.cap {
		fill: #c79a4b;
	}
	.wire {
		fill: none;
		stroke: rgb(45 32 20 / 0.45);
	}
	label:hover {
		translate: 0 -2px;
	}
	label:has(:checked) {
		translate: 0 -5px;
	}
	label:has(:checked)::before {
		content: '';
		position: absolute;
		inset: auto -3px -2px;
		height: 6px;
		background: var(--stroke) 50% / 100% 100% no-repeat;
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--graphite);
		outline-offset: 3px;
		border-radius: 2px;
	}
</style>
