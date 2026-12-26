/**
 * Photos are shrunk in the browser before they are sent: faster, and never above what the server accepts at once (512 KB).
 * They are redrawn in the process, so extra data such as the place they were taken is not sent. Returns null if it cannot be opened.
 */
export async function shrinkPhoto(file: File, edge = 1200, most = 440_000): Promise<Blob | null> {
	const image = await createImageBitmap(file).catch(() => null);
	if (!image) return null;
	const scale = Math.min(1, edge / Math.max(image.width, image.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(image.width * scale));
	canvas.height = Math.max(1, Math.round(image.height * scale));
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.fillStyle = '#fffdf9'; // Transparent areas get the colour of photo paper
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close();
	for (const quality of [0.86, 0.74, 0.6, 0.45]) {
		const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
		if (blob && blob.size <= most) return blob;
	}
	return edge > 400 ? shrinkPhoto(file, edge * 0.6, most) : null;
}
