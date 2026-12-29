/** What the site is called and how it looks from outside: in the browser's tab, and as the card a chat shows for a link. Shared by the browser and the server. */
export interface Site {
	title: string;
	description: string;
	/** null: the desk that comes with the site */
	icon: string | null;
	/** The owner's own picture on the card; null: the photo of the desk */
	card: string | null;
	/** The photo of the desk in the shape of a card; null until the first one is taken */
	photo: string | null;
}

/** Used for whatever the owner has not written */
export const UNNAMED = { title: 'left', description: '一張書桌：書裡是文章，相簿是相簿，便利貼是隨筆，上方的布告欄是留言板。' };

export const TITLE_MAX = 40;
export const DESCRIPTION_MAX = 200;
/** In pixels. The card has the shape that chats and social sites show without cutting anything off */
export const ICON = 192;
export const CARD = { width: 1200, height: 630 };

/** What the stamp sends. Left out: stays as it is. Empty, or null for a picture: back to how the site came */
export interface SiteChange {
	title?: string;
	description?: string;
	/** Pictures as data: addresses */
	icon?: string | null;
	card?: string | null;
}
