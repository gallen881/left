/** What the site calls each kind of content. The code uses the keys; the names are only for display. */
export const PIECE_NAMES = { article: '文章', essay: '隨筆', album: '相簿' } as const;

/** The times of day */
export const TIME_NAMES = { dawn: '清晨', morning: '上午', noon: '正午', dusk: '傍晚', night: '夜晚' } as const;

export type PieceKind = keyof typeof PIECE_NAMES;
