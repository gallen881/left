// The board light map.
//
// Notes are page elements, not part of the photo, so the light in the scene does not reach them. This takes the cork
// out of the board close-up, straightens it into a flat picture (98×60 cm at 2 pixels per cm) and blurs away the grain,
// leaving only light and shade: grey 128 is the cork's average brightness, brighter places (window light) are above 128,
// and the shadow of the window frame is below it.
// On the page every note is overlaid with its own part of this map (soft-light), as if the same light fell on the paper.
import sharp from 'sharp';

const PX_PER_CM = 2;

/**
 * @param {string} photo the board close-up
 * @param {[number, number][]} quad the four corners of the cork in the photo (top left, top right, bottom right, bottom left)
 * @param {[number, number]} boardSize size of the cork, in cm
 * @param {string} out the PNG to write
 */
export async function boardLightMap(photo, quad, boardSize, out) {
	const xs = quad.map((p) => p[0]);
	const ys = quad.map((p) => p[1]);
	// The close-up faces the board almost squarely, so cropping to the bounding box and resizing is accurate enough
	const inset = 3;
	const left = Math.ceil(Math.min(...xs)) + inset;
	const top = Math.ceil(Math.min(...ys)) + inset;
	const width = Math.floor(Math.max(...xs)) - inset - left;
	const height = Math.floor(Math.max(...ys)) - inset - top;
	const w = boardSize[0] * PX_PER_CM;
	const h = boardSize[1] * PX_PER_CM;
	const { data } = await sharp(photo)
		.extract({ left, top, width, height })
		.greyscale()
		.resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
		.blur(4)
		.raw()
		.toBuffer({ resolveWithObject: true });
	const sorted = [...data].sort((a, b) => a - b);
	const median = sorted[sorted.length >> 1] || 1;
	const outPx = Buffer.alloc(data.length);
	for (let i = 0; i < data.length; i++) {
		// Soft-light is gentle around 128, so stretch the contrast a little to make the window light visible
		const rel = data[i] / median;
		outPx[i] = Math.max(0, Math.min(255, Math.round(128 + (rel - 1) * 150)));
	}
	await sharp(outPx, { raw: { width: w, height: h, channels: 1 } }).png({ compressionLevel: 9 }).toFile(out);
}
