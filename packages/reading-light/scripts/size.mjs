// Checks the gzipped size of the main entry and every chunk it imports
// statically. Chunks loaded with import() are reported but not counted.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const LIMIT = 8 * 1024
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length
const staticImports = (file) =>
  [...readFileSync(file, 'utf8').matchAll(/(?:^|[;\s}])(?:import|export)\s*(?:[\w*{}\s,$]+from\s*)?["'](\.[^"']+)["']/g)].map(
    (m) => join(dirname(file), m[1]),
  )
const lazyImports = (file) =>
  [...readFileSync(file, 'utf8').matchAll(/import\(\s*["'`](\.[^"'`]+)["'`]\s*\)/g)].map((m) => join(dirname(file), m[1]))

const seen = new Set()
const walk = (file) => {
  if (seen.has(file)) return
  seen.add(file)
  staticImports(file).forEach(walk)
}
const entry = join(dist, 'index.js')
walk(entry)

let total = 0
for (const file of seen) {
  const size = gz(file)
  total += size
  console.log(`${file.slice(dist.length + 1).padEnd(24)} ${size} B`)
}
for (const file of new Set([...seen].flatMap(lazyImports))) {
  if (!seen.has(file)) console.log(`${file.slice(dist.length + 1).padEnd(24)} ${gz(file)} B (loaded on demand)`)
}
console.log(`main entry total          ${total} B of ${LIMIT} B gzipped`)
if (total > LIMIT) {
  console.error('The main entry is over the size limit.')
  process.exit(1)
}
