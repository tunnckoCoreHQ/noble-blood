interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/** From `vite.config.ts`, because the response of an asset does not say how long it is. */
declare const FILM_BYTES: number;

/** Of the Workers runtime. It gives the response a `Content-Length`. */
declare const FixedLengthStream: new (length: number) => TransformStream<Uint8Array, Uint8Array>;

/**
 * Cloudflare answers a request for a part of a static file with the whole file. Safari needs the part to play a video,
 * so this gives the parts of the film. Every other file goes out without this code, see `cloudflare.config.ts`.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: request.method }));
    if (asset.status !== 200) {
      return asset;
    }

    const headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");
    const range = request.headers.get("Range")?.match(/^bytes=(\d*)-(\d*)$/);
    if (!range || (!range[1] && !range[2])) {
      headers.set("Content-Length", `${FILM_BYTES}`);
      return new Response(asset.body && part(asset.body, 0, FILM_BYTES), { headers });
    }

    const start = range[1] ? Number(range[1]) : Math.max(0, FILM_BYTES - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]) + 1, FILM_BYTES) : FILM_BYTES;
    if (start >= end) {
      await asset.body?.cancel();
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${FILM_BYTES}` } });
    }

    headers.set("Content-Range", `bytes ${start}-${end - 1}/${FILM_BYTES}`);
    headers.set("Content-Length", `${end - start}`);
    return new Response(asset.body && part(asset.body, start, end), { status: 206, headers });
  },
};

/** The bytes of a stream from `start` up to `end`, without the whole file in memory. */
function part(body: ReadableStream<Uint8Array>, start: number, end: number) {
  const { readable, writable } = new FixedLengthStream(end - start);
  copy(body, writable, start, end).catch(() => {
    // The browser left, which it does often with a video.
  });

  return readable;
}

async function copy(body: ReadableStream<Uint8Array>, writable: WritableStream<Uint8Array>, start: number, end: number) {
  const reader = body.getReader();
  const writer = writable.getWriter();
  let position = 0;

  try {
    while (position < end) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      const wanted = value.subarray(Math.max(0, start - position), end - position);
      position += value.length;
      if (wanted.length) {
        await writer.write(wanted);
      }
    }
    await writer.close();
  } finally {
    await reader.cancel();
  }
}
