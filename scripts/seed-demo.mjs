#!/usr/bin/env node
// Insert labelled demo content. Every row is marked is_demo = 1 and the
// site labels it as a demo. Running it again replaces the previous demo rows.
// The texts only describe how this desk works; they make no claims about the owner.
import Database from 'better-sqlite3';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { newCode } from '../src/lib/server/address.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(ROOT, 'data'));
const media = path.join(dataDir, 'media');
const db = new Database(path.join(dataDir, 'blog.db'));
db.pragma('foreign_keys = ON');
const day = (d) => Math.floor(Date.parse(`2026-12-${String(d).padStart(2, '0')}T09:00:00+08:00`) / 1000);

// The starting scene (scene/default.json) finds the first four by these names; the last one is in the drawer
const books = [
	{ slug: 'how-this-desk-works', title: '書桌使用手冊' },
	{ slug: 'how-the-desk-is-photographed', title: '幕後' },
	{ slug: 'board-rules', title: '布告欄' },
	{ slug: 'typesetting-test', title: '排版測試' },
	{ slug: 'drawer-archive', title: '收進抽屜的舊書' }
];

const articles = [
	{
		slug: 'how-this-desk-works',
		book: 'how-this-desk-works',
		title: '這張書桌怎麼用',
		summary: '桌上的每樣東西都是內容：書裡是文章，相簿是相簿，便利貼是隨筆，抽屜裡收著舊東西，上面的布告欄是留言板。',
		date: 20,
		body: `這個網站沒有選單，也沒有文章列表。你看到的是一張書桌，桌上的東西就是內容。

## 桌上有什麼

- **書**：一本書是一個類別，打開是目錄，裡面有好幾篇文章。
- **相簿**：一本相簿裡是一組相片。
- **便利貼**：一張便利貼是一篇短短的隨筆。
- **抽屜**：桌上放不下的舊東西，會收進右邊拉開的抽屜。
- **布告欄**：書桌上方的軟木板是留言板，大家可以在上面貼便條紙。

## 怎麼看

滑鼠移到東西上，它會微微亮起來，告訴你那是什麼。點一下，旁邊會滑出一張描圖紙讓你先看一眼；想讀完整的內容，再按「打開」。

> 這是示範文章，用來展示書桌的運作方式。`
	},
	{
		slug: 'books-and-contents',
		book: 'how-this-desk-works',
		title: '書和目錄',
		summary: '一本書放同一類的文章。打開書，左邊是書名，右邊是目錄。',
		date: 19,
		body: `同一類的文章寫在同一本書裡。

## 怎麼翻

點桌上的書，描圖紙上會先列出最新的幾篇，可以直接點進去。按「打開這本書」，整本攤開來，右邊那一頁是全部的目錄，最新的在最上面。

讀完一篇，按最下面的「回到目錄」，就能接著讀別篇。

## 書會長大

寫得越多，書就越厚。下次重新拍照的時候，就看得出來。

> 這是示範文章。`
	},
	{
		slug: 'what-is-in-the-drawer',
		book: 'how-this-desk-works',
		title: '右邊的抽屜',
		summary: '沒有擺在桌上的書、相簿和便利貼，都在右邊的抽屜裡。',
		date: 14,
		body: `桌上放不下，或主人想收起來的東西，都在右邊拉開的抽屜裡。點抽屜就看得到清單，裡面的東西一樣可以打開來讀。

剛做好的新書也會先放在這裡，等書桌重新拍好照片，才會出現在桌上。

> 這是示範文章。`
	},
	{
		slug: 'how-the-desk-is-photographed',
		book: 'how-the-desk-is-photographed',
		title: '這張書桌是怎麼拍出來的',
		summary: '書桌是在 Blender 裡用 1:12 的比例做出來的微縮模型，用真實的鏡頭和光圈算圖，所以才有微縮攝影那種淺淺的景深。',
		date: 18,
		body: `書桌不是照片，而是用 Blender 做出來的 1:12 微縮模型。

## 為什麼是 1:12

在真實世界裡，拍一張一百二十公分寬的書桌，背景不太會糊。把整個場景縮小成十二分之一，再用一樣的鏡頭和 f/4 的光圈去拍，焦點以外的地方就會像微縮模型攝影一樣，柔柔地糊開。

## 光線

光從左邊的窗戶照進來，窗框在牆上留下一道斜斜的影子。這是「早晨」的燈光設定；主人之後可以換成午後或夜晚。

## 為什麼先算好

每次主人改了書桌，伺服器就重新算一次圖。你的瀏覽器只需要載入一張圖和每樣東西的輪廓，不用跑 3D，所以打開很快。

> 這是示範文章。`
	},
	{
		slug: 'board-rules',
		book: 'board-rules',
		title: '布告欄的規矩',
		summary: '不用註冊，就能在布告欄上貼便條紙，也可以移動上面的每一張。',
		date: 15,
		body: `布告欄是這裡的留言板，誰都可以貼。

## 可以做什麼

- 不用註冊，就能把便條紙貼到布告欄上。
- 便條紙上可以寫字（支援 Markdown）、手繪塗鴉，也可以放一張相片，或只貼一張貼紙。
- 每一張便條紙都可以移動，不管是誰貼的。
- 貼上去就不能再修改，貼之前先看一眼。
- 相片要等主人看過才會出現。

## 請記得

貼便條紙的時候，別把別人的完全蓋住。不適當的內容，主人會撕掉。

> 這是示範文章。`
	},
	{
		slug: 'typesetting-test',
		book: 'typesetting-test',
		title: '一篇比較長的文章',
		summary: '用來檢查長文章的排版：標題、段落、清單、引用和程式碼，在桌上和閱讀頁面裡看起來是什麼樣子。',
		date: 10,
		body: `這篇示範文章用來檢查長文的排版，內容本身沒有特別的意思。

## 段落

一段中文的長度，大約在每行三十五到四十個字之間最好讀。太長，眼睛換行時容易找不到下一行；太短，句子會被切得零零碎碎。行距也要比英文寬一點，因為中文的字比較密。

第二段用來看段落之間的距離。段落之間留一點空白，讀者就知道一個想法結束了，下一個想法開始了。

## 清單

1. 第一項：有編號的清單。
2. 第二項：比較長的一項，用來看換行之後，第二行有沒有對齊第一行的文字，而不是對齊編號。
3. 第三項。

## 引用

> 引用的文字會縮排，左邊沒有色條，而是用比較淡的顏色和斜一點的距離區分。

## 程式碼

\`\`\`
node scripts/render.mjs --samples 64
\`\`\`

文章結束。`
	},
	{
		slug: 'drawer-archive-1',
		book: 'drawer-archive',
		title: '舊文章（一）',
		summary: '收在抽屜裡的書，一樣可以打開來讀。',
		date: 3,
		archived: true,
		body: `哪些書留在桌上、哪些收進抽屜，由主人決定。

> 這是示範文章。`
	},
	{
		slug: 'drawer-archive-2',
		book: 'drawer-archive',
		title: '舊文章（二）',
		summary: '同一本書裡的另一篇示範文章。',
		date: 1,
		archived: true,
		body: `同一本書裡的另一篇示範文章。

> 這是示範文章。`
	}
];

const essays = [
	{ body: '早上的光從左邊的窗戶照進來，剛好落在書堆上。', date: 21 },
	{ body: '抽屜拉開了一半，裡面放著幾封舊的信。', date: 19 },
	{ body: '相簿裡是這張書桌的其他樣子：夜晚、早晨、午後，還有粉色的時候。', date: 17 }
];

const album = {
	slug: 'other-moods',
	title: '這張書桌的其他樣子',
	description: '同一張書桌換上不同的顏色、燈光和小物。這些是設計時算出來的圖；之後主人可以在後台自己佈置。',
	date: 16,
	photos: [
		['desk-clean', '乾淨的起始書桌，早晨的窗光'],
		['desk-night-mixtape', '夜晚，開著檯燈，桌上散著錄音帶'],
		['desk-morning-stationery', '早晨，紙膠帶照顏色排好'],
		['desk-afternoon-sewing', '午後，攤開的紙型和線軸'],
		['desk-pink', '粉色的牆和一串小燈'],
		['desk-greybox', '還沒上色的白模，從斜前方看']
	]
};

const notes = [
	{ kind: 'text', color: '#f3e3a1', x: 6, y: 5, rotation: -4, body: '我是第一個來貼的！' },
	{ kind: 'text', color: '#cfe5d6', x: 25, y: 8, rotation: 3, body: '**想看更多**\n\n- 書桌的夜晚版\n- 相簿多放幾張' },
	{
		kind: 'doodle', color: '#f6f2ea', x: 45, y: 4, rotation: -2, body: '想放在桌上的小盆栽',
		payload: {
			viewBox: '0 0 100 100',
			paths: [
				'M34 64 L66 64 L61 90 L39 90 Z', 'M31 64 L69 64',
				'M50 64 C50 52 48 44 50 30',
				'M50 50 C41 42 31 45 28 53 C38 56 46 54 50 50',
				'M50 41 C59 32 70 33 73 41 C64 45 56 45 50 41',
				'M50 30 C45 23 47 16 52 11 C56 18 55 24 50 30'
			]
		}
	},
	{ kind: 'sticker', color: 'transparent', x: 66, y: 10, rotation: 9, body: '', payload: { sticker: 'star' } },
	{ kind: 'image', color: '#f7f5f0', x: 80, y: 3, rotation: 5, body: '夜晚的書桌', payload: { file: 'notes/demo-polaroid.webp' } },
	{ kind: 'text', color: '#f3cfc6', x: 7, y: 33, rotation: 5, body: '移動便條紙的時候，記得別把別人的蓋住喔。' },
	{ kind: 'text', color: '#cfdfee', x: 28, y: 35, rotation: -6, body: '早安～今天的光線好好。' },
	{ kind: 'text', color: '#f6f2ea', x: 50, y: 31, rotation: 2, body: '> 書裡是文章、相簿是相簿、便利貼是隨筆。\n\n記下來了。' },
	{
		kind: 'doodle', color: '#f3e3a1', x: 74, y: 34, rotation: -3, body: '',
		payload: {
			viewBox: '0 0 100 100',
			paths: [
				'M50 28 C64 28 72 38 72 50 C72 63 63 72 50 72 C36 72 28 62 28 50 C28 37 37 28 50 28 Z',
				'M42 45 L42 47', 'M58 45 L58 47', 'M41 57 C46 63 55 63 60 57',
				'M50 12 L50 20', 'M50 80 L50 88', 'M12 50 L20 50', 'M80 50 L88 50',
				'M23 23 L29 29', 'M71 71 L77 77', 'M77 23 L71 29', 'M23 77 L29 71'
			]
		}
	}
];

// ---------------------------------------------------------------- media files
// Each demo image has a .json of the same name next to it, recording which picture it was made from (never served)
const origin = (file, text) =>
	writeFileSync(path.join(media, `${file}.json`), JSON.stringify({ prompt: text, createdAt: new Date().toISOString() }, null, 2) + '\n');
mkdirSync(path.join(media, 'albums', album.slug), { recursive: true });
mkdirSync(path.join(media, 'notes'), { recursive: true });
const photoRows = [];
for (const [i, [name, caption]] of album.photos.entries()) {
	const file = `albums/${album.slug}/${name}.webp`;
	const info = await sharp(path.join(ROOT, 'design', 'demo-photos', `${name}.webp`))
		.resize({ width: 1440, withoutEnlargement: true })
		.webp({ quality: 82 })
		.toFile(path.join(media, file));
	photoRows.push({ file, caption, width: info.width, height: info.height, position: i });
	origin(file, `Demo photo: design/demo-photos/${name}.webp resized by scripts/seed-demo.mjs`);
}
await sharp(path.join(ROOT, 'design', 'demo-photos', 'desk-night-mixtape.webp'))
	.extract({ left: 330, top: 420, width: 760, height: 760 * 0.62 | 0 })
	.resize(480)
	.webp({ quality: 80 })
	.toFile(path.join(media, 'notes', 'demo-polaroid.webp'));
origin('notes/demo-polaroid.webp', 'Demo photo: crop of design/demo-photos/desk-night-mixtape.webp made by scripts/seed-demo.mjs');

// ---------------------------------------------------------------- rows
db.transaction(() => {
	for (const t of ['notes', 'articles', 'essays']) db.prepare(`DELETE FROM ${t} WHERE is_demo = 1`).run();
	db.prepare('DELETE FROM albums WHERE is_demo = 1').run();
	db.prepare('DELETE FROM books WHERE id NOT IN (SELECT book_id FROM articles)').run();

	// A demo book the owner has written in is still there, with the title they gave it
	const ib = db.prepare('INSERT INTO books (code, slug, title) VALUES (?, ?, ?) ON CONFLICT (slug) DO NOTHING');
	for (const b of books) ib.run(newCode(), b.slug, b.title);

	const ia = db.prepare(`INSERT INTO articles (book_id, code, slug, title, summary, body, published_at, archived, is_demo)
		VALUES ((SELECT id FROM books WHERE slug = ?), ?, ?, ?, ?, ?, ?, ?, 1)`);
	for (const a of articles) ia.run(a.book, newCode(), a.slug, a.title, a.summary, a.body, day(a.date), a.archived ? 1 : 0);

	// essays have no slug, so the starting scene refers to them by id: keep demo ids stable
	const ie = db.prepare('INSERT INTO essays (id, code, body, published_at, is_demo) VALUES (?, ?, ?, ?, 1)');
	for (const [i, e] of essays.entries()) ie.run(i + 1, newCode(), e.body, day(e.date));

	const albumId = db
		.prepare('INSERT INTO albums (code, slug, title, description, published_at, is_demo) VALUES (?, ?, ?, ?, ?, 1)')
		.run(newCode(), album.slug, album.title, album.description, day(album.date)).lastInsertRowid;
	const ip = db.prepare('INSERT INTO photos (album_id, file, width, height, caption, position) VALUES (?, ?, ?, ?, ?, ?)');
	for (const p of photoRows) ip.run(albumId, p.file, p.width, p.height, p.caption, p.position);

	const inote = db.prepare(`INSERT INTO notes (author_name, kind, body, payload, color, x, y, rotation, stack, created_at, is_demo)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`);
	for (const [i, n] of notes.entries()) {
		inote.run('訪客', n.kind, n.body, n.payload ? JSON.stringify(n.payload) : null, n.color, n.x, n.y, n.rotation, i, day(12 + i));
	}
})();

const count = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE is_demo = 1`).get().n;
console.log(`demo content: ${count('articles')} articles, ${count('essays')} essays, ${count('albums')} album, ${count('notes')} notes`);
