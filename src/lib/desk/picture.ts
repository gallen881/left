// The site's icon and the picture on the card of a link, drawn in the browser from a file the owner picks. In this way every kind the browser can show will do, SVG and ICO included.
import { CARD, ICON } from '../site';

async function open(file: File): Promise<HTMLImageElement | null> {
	const image = new Image();
	image.src = URL.createObjectURL(file);
	try {
		await image.decode();
		return image;
	} catch {
		return null;
	} finally {
		URL.revokeObjectURL(image.src);
	}
}

/** whole: nothing is cut off; fill: no empty edges; stretch: both, but out of shape */
function draw(image: HTMLImageElement, width: number, height: number, fit: 'whole' | 'fill' | 'stretch', ground?: string) {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	if (ground) {
		ctx.fillStyle = ground;
		ctx.fillRect(0, 0, width, height);
	}
	let x = width / (image.naturalWidth || 1), y = height / (image.naturalHeight || 1);
	if (fit !== 'stretch') x = y = Math[fit === 'whole' ? 'min' : 'max'](x, y);
	const w = (image.naturalWidth || 1) * x, h = (image.naturalHeight || 1) * y;
	ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
	return { canvas, ctx };
}

/** A drawing on a transparent ground is kept whole; a photo is cut square, or it would get bars at its sides. Null if the file cannot be opened. */
export async function iconFrom(file: File): Promise<string | null> {
	const image = await open(file);
	if (!image) return null;
	const { data } = draw(image, 32, 32, 'stretch').ctx.getImageData(0, 0, 32, 32);
	const seeThrough = data.some((v, i) => i % 4 === 3 && v < 250);
	return draw(image, ICON, ICON, seeThrough ? 'whole' : 'fill').canvas.toDataURL('image/png');
}

/** The server accepts half a megabyte at once, for this and the icon together */
const MOST = 280_000;

export async function cardFrom(file: File): Promise<string | null> {
	const image = await open(file);
	if (!image) return null;
	const { canvas } = draw(image, CARD.width, CARD.height, 'fill', '#fffdf9');
	let picture = '';
	for (const quality of [0.9, 0.8, 0.65, 0.5, 0.3]) {
		picture = canvas.toDataURL('image/jpeg', quality);
		if (picture.length <= MOST) break;
	}
	return picture;
}
