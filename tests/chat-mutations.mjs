// Proof the chat engine test catches what it claims to: two rules are broken on purpose in the real source, the test must fail each time, and
// the source is put back.   node tests/chat-mutations.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const M = [
  ['verbatim quotes', 'src/chat/engine/data.ts', 'sessionId: e.sessionId, text: e.text,', 'sessionId: e.sessionId, text: e.text.toLowerCase(),'],
  ['no percentages', 'src/chat/engine/answer.ts', "`p = ${p.toFixed(2)}`", "`p = ${p.toFixed(2)} (6%)`"],
]
const files = new Map()
process.on('exit', () => files.forEach((s, f) => writeFileSync(f, s)))
if (spawnSync('node', ['tests/chat-engine.mjs'], { encoding: 'utf8' }).status !== 0) { console.log('unmutated test fails'); process.exit(2) }
let survived = 0
for (const [rule, file, find, rep] of M) {
  if (!files.has(file)) files.set(file, readFileSync(file, 'utf8'))
  const src = files.get(file)
  if (src.split(find).length !== 2) { console.log('BAD MUTATION', rule, find.slice(0, 60)); survived++; continue }
  writeFileSync(file, src.replace(find, () => rep))
  const r = spawnSync('node', ['tests/chat-engine.mjs'], { encoding: 'utf8' })
  writeFileSync(file, src)
  const first = (r.stdout.split('\n').find((l) => l.startsWith(' - ')) ?? '').slice(0, 100)
  console.log(`${r.status !== 0 ? 'caught  ' : 'SURVIVED'} [${rule}] ${first}`)
  if (r.status === 0) survived++
}
console.log(`${M.length} mutations, ${survived} survived`)
process.exit(survived ? 1 : 0)
