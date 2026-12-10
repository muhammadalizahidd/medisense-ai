import "server-only";

/**
 * A recording as an HTTP response that supports byte ranges. Browsers ask for ranges when they
 * play or skip through audio, and some refuse a file that cannot answer them.
 */
export function audioResponse(request: Request, bytes: Buffer, mime: string) {
  const size = bytes.length;
  const base = {
    "content-type": mime,
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range || (range[1] === "" && range[2] === ""))
    return new Response(new Uint8Array(bytes), {
      headers: { ...base, "content-length": String(size) },
    });
  let start = range[1] === "" ? Math.max(0, size - Number(range[2])) : Number(range[1]);
  let end = range[1] === "" || range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
  if (start >= size || start > end) {
    return new Response(null, {
      status: 416,
      headers: { ...base, "content-range": `bytes */${size}` },
    });
  }
  start = Math.max(0, start);
  end = Math.min(end, size - 1);
  return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
    status: 206,
    headers: {
      ...base,
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": String(end - start + 1),
    },
  });
}
