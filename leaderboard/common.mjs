const encoder = new TextEncoder();
export const PUBLIC_ID = /^[0-9a-f]{32}$/;
export const hex = (data) => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, '0')).join('');
export const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const hash = async (data) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(data)));
export const changed = (result) => Number(result?.meta?.changes ?? result?.changes ?? 0);
export async function limitedJson(request, max) {
  if (!request.body) return null;
  const reader = request.body.getReader(), buf = new Uint8Array(max);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > max) { await reader.cancel(); return null; }
      buf.set(value, size); size += value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, size)));
  } catch { return null; }
  finally { reader.releaseLock(); }
}
