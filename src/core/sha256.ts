// Small synchronous SHA-256, so the same audit chain works in the browser demo and on the server.
const K = new Uint32Array(64)
const H0 = new Uint32Array(8)
{
  const primes: number[] = []
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n)
  const frac = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0
  primes.forEach((p, i) => { K[i] = frac(Math.cbrt(p)); if (i < 8) H0[i] = frac(Math.sqrt(p)) })
}
const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n))

export function sha256(text: string): string {
  const src = new TextEncoder().encode(text)
  const buf = new Uint8Array(((src.length + 72) >> 6) << 6)
  buf.set(src); buf[src.length] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(buf.length - 8, Math.floor(src.length / 2 ** 29)); view.setUint32(buf.length - 4, (src.length << 3) >>> 0)
  const h = H0.slice(); const w = new Uint32Array(64)
  for (let o = 0; o < buf.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2]
      w[i] = w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0
    }
    ;[a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] += v })
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('')
}
