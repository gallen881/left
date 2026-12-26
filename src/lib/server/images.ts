// Opening the images people send. The library knows many more formats (SVG, TIFF and so on), each with its own code that a prepared file could attack;
// only those a photo comes in are switched on.
import sharp from 'sharp';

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
