import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { SMALL } from '#lib/photos.ts';

const ARTICLE = {
	allowedTags: ['p', 'br', 'hr', 'h2', 'h3', 'h4', 'strong', 'em', 'del', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'img'],
	allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'title', 'width', 'height'] },
	allowedSchemes: ['http', 'https', 'mailto'],
	allowedSchemesByTag: { img: ['https'] },
	transformTags: {
		a: sanitizeHtml.simpleTransform('a', { rel: 'noopener' })
	}
} satisfies sanitizeHtml.IOptions;

/** Notes written by visitors: no headings or images, and every link gets nofollow ugc. */
const NOTE = {
	allowedTags: ['p', 'br', 'strong', 'em', 'del', 'a', 'ul', 'ol', 'li', 'blockquote', 'code'],
	// rel and target must be listed, or what is added below would be removed again
	allowedAttributes: { a: ['href', 'rel', 'target'] },
	allowedSchemes: ['http', 'https'],
	transformTags: {
		a: sanitizeHtml.simpleTransform('a', { rel: 'nofollow ugc noopener', target: '_blank' })
	}
} satisfies sanitizeHtml.IOptions;

const OWN_PHOTO = /<img src="(\/media\/photos\/[0-9a-f]+-(\d+)x(\d+))\.webp"/g;

/** The owner's own photos: the size is in the file name, so room is reserved first; small screens load the small version. */
function paste(_: string, base: string, w: string, h: string) {
	const small = Math.round(Number(w) * Math.min(1, SMALL / Math.max(Number(w), Number(h))));
	return `<img class="pasted" src="${base}.webp" srcset="${base}-s.webp ${small}w, ${base}.webp ${w}w" sizes="(max-width: 46rem) 92vw, 38rem" width="${w}" height="${h}" style="--w: ${w}; --h: ${h}" loading="lazy"`;
}

export function articleHtml(md: string): string {
	return sanitizeHtml(marked.parse(md, { async: false, gfm: true, breaks: false }), ARTICLE).replace(OWN_PHOTO, paste);
}

export function noteHtml(md: string): string {
	return sanitizeHtml(marked.parse(md.slice(0, 600), { async: false, gfm: true, breaks: true }), NOTE);
}

const CODED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"' };

/** A plain text excerpt, for labels and aria-label. It is text, not HTML: never put it on a page with @html. */
export function plain(md: string, max = 60): string {
	const html = marked.parse(md, { async: false });
	const words = html.replace(/<img [^>]*?alt="([^"]*)"[^>]*>/g, '$1'); // Keep only the description of images
	const text =
		sanitizeHtml(words, { allowedTags: [], allowedAttributes: {} })
			.replace(/&(amp|lt|gt|quot);/g, (_, name) => CODED[name])
			.replace(/\s+/g, ' ')
			.trim() || (words !== html ? '相片' : '');
	const start = [...text.slice(0, max * 2 + 2)]; // Whole characters: an emoji is two units long and must not be cut in half
	return start.length > max ? `${start.slice(0, max).join('')}…` : text;
}

/** The same text always gives the same result, and the front page needs it for every note on every visit: keep what was worked out before. */
export function remember<T>(work: (md: string) => T, most = 1000): (md: string) => T {
	const known = new Map<string, T>();
	return (md) => {
		let result = known.get(md);
		if (result === undefined) {
			result = work(md);
			if (known.size >= most) known.delete(known.keys().next().value!);
			known.set(md, result);
		}
		return result;
	};
}

/** Essays have no title of their own; in lists they go by how they begin. */
export const essayTitle = remember((md) => plain(md, 24));
