// Fisher's exact test, two-sided, computed from the hypergeometric distribution. No library.
const logFact = (() => {
  const t = [0]
  return (n: number) => { for (let i = t.length; i <= n; i++) t[i] = t[i - 1] + Math.log(i); return t[n] }
})()
const logC = (n: number, k: number) => logFact(n) - logFact(k) - logFact(n - k)

/** Rows are the two groups, columns are yes and no: [[a, b], [c, d]]. The probability of every table at least as unlikely as this one. */
export function fisherExact(a: number, b: number, c: number, d: number): number {
  const row1 = a + b, col1 = a + c, n = a + b + c + d
  const prob = (x: number) => Math.exp(logC(row1, x) + logC(n - row1, col1 - x) - logC(n, col1))
  const lo = Math.max(0, col1 - (n - row1)), hi = Math.min(row1, col1)
  const observed = prob(a)
  let p = 0
  for (let x = lo; x <= hi; x++) { const px = prob(x); if (px <= observed * (1 + 1e-9)) p += px }
  return Math.min(1, p)
}
