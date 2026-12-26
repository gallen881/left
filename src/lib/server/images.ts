// Opening the images people send. The library knows many more formats (SVG, TIFF and so on), each with its own code that a prepared file could attack;
// only those a photo comes in are switched on.
import sharp from 'sharp';
import { CARD, ICON } from '#lib/site.ts';

sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({ operation: ['Jpeg', 'Png', 'Webp', 'Nsgif', 'Heif'].map((format) => `VipsForeignLoad${format}`) });

/** Turned upright and as WebP, which leaves out extra data such as the place it was taken. Null when it cannot be opened, or is larger than `most` pixels. */
export async function toWebp(data: Buffer, { most, edge, quality }: { most: number; edge: number; quality: number }) {
	try {
		return await sharp(data, { limitInputPixels: most })
			.rotate()
			.resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality })
			.toBuffer({ resolveWithObject: true });
	} catch {
		return null;
	}
}

const drawn = (data: Buffer) => sharp(data, { limitInputPixels: 4_000_000 });

/** For the browser's tab. PNG, because not every browser shows other kinds there; few colours, because every page has it. */
export const toIcon = (data: Buffer) =>
	drawn(data)
		.resize(ICON, ICON, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
		.png({ palette: true, effort: 10 })
		.toBuffer()
		.catch(() => null);

/** For the card of a link. JPEG, because that is what every chat can show. frame: the part of the picture to take it from */
export async function toCard(data: Buffer, frame?: [number, number, number, number]) {
	try {
		const image = drawn(data);
		if (frame) {
			const [left, top, right, bottom] = frame.map(Math.round);
			image.extract({ left, top, width: right - left, height: bottom - top });
		}
		return await image.resize(CARD.width, CARD.height).flatten({ background: '#fffdf9' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
	} catch {
		return null;
	}
}
