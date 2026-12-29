// Situation links (ADR 026, 7): the payload JSON, deflate-raw, then
// base64url with no padding. The browser has CompressionStream, so no
// library; Go's compress/flate reads the same bytes (11.3).

// linkWarnAt: above this many characters some chats cut a link.
export const linkWarnAt = 2000;

// maxLinkData is the most bytes a link may unpack to, 1 MB: a real
// situation is a few KB, and a small link can hold hundreds of MB.
export const maxLinkData = 1_000_000;

// compact gives the payload with no spaces when it is JSON, so links
// stay short; text that is no JSON stays as it is.
export function compact(payload: string): string {
  try {
    return JSON.stringify(JSON.parse(payload));
  } catch {
    return payload;
  }
}

// pieceSize is how much a link unpacks at a time: deflate grows data up
// to 1032 times, so one piece never gives much more than maxLinkData.
const pieceSize = 1000;

// inflate unpacks a link's bytes, and stops with an error once they grow
// above maxLinkData (37.8, FR-105).
async function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  let at = 0;
  const pieces = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(out) {
      if (at >= bytes.length) {
        out.close();
        return;
      }
      out.enqueue(bytes.slice(at, at + pieceSize));
      at += pieceSize;
    },
  });
  let size = 0;
  const limit = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
    transform(chunk, out) {
      size += chunk.byteLength;
      if (size > maxLinkData) {
        throw new Error(`a link holds more than ${String(maxLinkData)} bytes`);
      }
      out.enqueue(chunk);
    },
  });
  return new Response(pieces.pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(limit)).arrayBuffer();
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// toBase64url is base64 with - and _, and no = at the end.
export function toBase64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// fromBase64url reverses toBase64url; it throws on other characters.
export function fromBase64url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) {
    throw new Error('not base64url');
  }
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// encodePayload is the <data> of a check link.
export async function encodePayload(payload: string): Promise<string> {
  return toBase64url(await deflate(new TextEncoder().encode(payload)));
}

// decodePayload is the payload of a check link's <data>; it throws
// when the data is cut, broken or too much.
export async function decodePayload(data: string): Promise<string> {
  const bytes = await inflate(fromBase64url(data));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
