// Turns a short link into the address it points at, so dedupe sees the real
// link. Only hosts on this list are ever requested, and only their redirect
// header is read: the destination is never fetched. That keeps the function
// from being used to reach internal addresses (SSRF).

export const SHORTENER_HOSTS = new Set([
  "t.co",
  "bit.ly",
  "tinyurl.com",
  "ow.ly",
  "buff.ly",
  "lnkd.in",
  "pin.it",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "spoti.fi",
  "on.soundcloud.com",
  "fb.me",
  "a.co",
  "amzn.to",
  "dlvr.it",
  "is.gd",
  "rb.gy",
]);

const MAX_HOPS = 5;
const TIMEOUT_MS = 3000;

function isShortener(url: URL): boolean {
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    SHORTENER_HOSTS.has(url.hostname.toLowerCase())
  );
}

async function nextHop(url: URL, fetcher: typeof fetch): Promise<URL | null> {
  const request = (method: "HEAD" | "GET") =>
    fetcher(url.href, {
      method,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  let response = await request("HEAD");
  if (response.status === 405 || response.status === 501) {
    // Release the refused response's connection before opening another.
    await response.body?.cancel();
    response = await request("GET");
  }
  await response.body?.cancel();

  const location = response.headers.get("location");
  if (response.status < 300 || response.status >= 400 || !location) {
    return null;
  }
  const target = new URL(location, url);
  return target.protocol === "https:" || target.protocol === "http:"
    ? target
    : null;
}

/** Never throws: on any failure it returns the last link it reached. */
export async function resolveShortLink(
  input: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  let current: URL;
  try {
    current = new URL(input);
  } catch {
    return input;
  }
  for (let hop = 0; hop < MAX_HOPS && isShortener(current); hop++) {
    try {
      const next = await nextHop(current, fetcher);
      if (!next) break;
      current = next;
    } catch {
      break;
    }
  }
  return current.href;
}
