/** What the site calls each kind of content. The code uses the keys; the names are only for display. */
export const PIECE_NAMES = { article: '文章', essay: '隨筆', album: '相簿' } as const;

export type PieceKind = keyof typeof PIECE_NAMES;
