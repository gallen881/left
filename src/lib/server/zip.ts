// A small zip writer: files are stored as they are (text is tiny and photos are already compressed), one at a time, so a large collection does not fill the memory.
import { crc32 } from 'node:zlib';

export interface ZipEntry {
	name: string;
	date: Date;
	read: () => Buffer | Promise<Buffer>;
}

/** The time as zip stores it: local time, in steps of two seconds, from 1980 on. */
function dosTime(d: Date): [time: number, date: number] {
	return [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
}

/** Yields the archive piece by piece. Beyond 4 GB or 65535 files the numbers no longer fit and it throws, rather than writing a broken archive. */
export async function* zip(entries: Iterable<ZipEntry>): AsyncGenerator<Buffer> {
	const index: Buffer[] = [];
	let at = 0;
	for (const entry of entries) {
		const data = await entry.read();
		const name = Buffer.from(entry.name, 'utf8');
		const [time, date] = dosTime(entry.date);
		// The part that is the same in front of the file and in the index at the end
		const facts = Buffer.alloc(26);
		facts.writeUInt16LE(20, 0); // Version needed: 2.0
		facts.writeUInt16LE(0x0800, 2); // The name is UTF-8
		facts.writeUInt16LE(0, 4); // Stored, not compressed
		facts.writeUInt16LE(time, 6);
		facts.writeUInt16LE(date, 8);
		facts.writeUInt32LE(crc32(data), 10);
		facts.writeUInt32LE(data.length, 14);
		facts.writeUInt32LE(data.length, 18);
		facts.writeUInt16LE(name.length, 22);
		const front = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), facts, name]);

		// Marked as made on Unix: unzip garbles names that are not English when they claim to come from DOS
		const rest = Buffer.alloc(14); // No comment, one disk
		rest.writeUInt32LE((0o100644 << 16) >>> 0, 6); // An ordinary file its owner can write
		rest.writeUInt32LE(at, 10);
		index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x03', 'latin1'), facts, rest, name]));
		at += front.length + data.length;
		yield front;
		yield data;
	}
	const list = Buffer.concat(index);
	const end = Buffer.alloc(22);
	end.write('PK\x05\x06', 'latin1');
	end.writeUInt16LE(index.length, 8);
	end.writeUInt16LE(index.length, 10);
	end.writeUInt32LE(list.length, 12);
	end.writeUInt32LE(at, 16);
	yield Buffer.concat([list, end]);
}
