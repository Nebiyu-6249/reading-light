// Copies the repository README into the package before packing, with the
// demo image pointed at GitHub so it shows on npm too.
import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../../../', import.meta.url)
const readme = readFileSync(new URL('README.md', root), 'utf8').replace(
  'src=".github/assets/',
  'src="https://raw.githubusercontent.com/Nebiyu-6249/reading-light/main/.github/assets/',
)
writeFileSync(new URL('../README.md', import.meta.url), readme)
