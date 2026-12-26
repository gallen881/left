import { shrinkPhoto } from './shrink-photo';

/** The size of one piece: below what the server (512 KB) and a typical reverse proxy (1 MB) accept at once */
const PIECE = 400_000;

/** Shrink the photo before sending it; null if it cannot be opened. */
export const readyPhoto = (file: File) => shrinkPhoto(file, 2400, 5_000_000);

/** Sends it to the server in pieces and returns the saved file name. Throws the reason if it fails. */
export async function sendPhoto(photo: Blob, progress: (share: number) => void = () => {}): Promise<string> {
	const upload = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('');
	for (let at = 0; ; at += PIECE) {
		const res = await fetch(`/tools/photos?upload=${upload}&at=${at}&of=${photo.size}`, {
			method: 'POST',
			headers: { 'content-type': 'application/octet-stream', accept: 'application/json' },
			body: photo.slice(at, at + PIECE)
		}).catch(() => null);
		const reply = await res?.json().catch(() => null);
		if (!res?.ok) throw new Error(reply?.message ?? '相片沒有傳成，請再試一次。');
		progress(Math.min(1, (at + PIECE) / photo.size));
		if (reply?.file) return reply.file;
		if (at + PIECE >= photo.size) throw new Error('相片沒有傳成，請再試一次。');
	}
}

/** Picks the images out of chosen files, or of what was dropped or pasted. */
export const imagesIn = (list: FileList | null | undefined) => [...(list ?? [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
