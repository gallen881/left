/**
 * Photos added by the owner. The file name carries the size (photos/id-WxH.webp), with a small -s version next to it.
 * Shared by the browser and the server.
 */
export interface AlbumPhoto {
	file: string;
	caption: string;
}

export const ALBUM_MAX = 200;
/** The long side of the small version */
export const SMALL = 900;

/** The small image for grids and previews; early photos have only one size, so use that one. */
export const smallOf = (file: string) => (file.startsWith('photos/') ? file.replace(/\.webp$/, '-s.webp') : file);
