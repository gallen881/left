// Starts the built site (npm start).
//
// Unless told otherwise, the server assumes visitors use https, and then refuses forms sent from a plain http page.
// So without ORIGIN, follow the address the visitor really used: http, or whatever a reverse proxy in front says.
const follow = !process.env.ORIGIN && !process.env.PROTOCOL_HEADER;
if (follow) process.env.PROTOCOL_HEADER = 'x-forwarded-proto';

const { server } = await import('./build/index.js');

// Nothing sent here is larger than half a megabyte, so two minutes are enough even on a slow line. Left alone, Node.js
// waits five minutes, and requests that never end pile up in memory
server.requestTimeout = 120_000;

if (follow) {
	server.prependListener('request', ({ headers }) => {
		// Several proxies in a row make a list; the first one is what the visitor used
		headers['x-forwarded-proto'] = headers['x-forwarded-proto']?.split(',')[0].trim() || 'http';
	});
}
