// Writes the code from the repository README into test/readme/, so the browser test runs
// and the type check covers exactly what the README shows.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8');
const blocks = [...readme.matchAll(/```(tsx?)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], code: m[2] }));

const example = blocks.find((b) => b.lang === 'tsx' && b.code.includes('<ReadingLight'));
const converters = blocks.filter((b) => /^const from\w+/.test(b.code)).map((b) => b.code);
if (!example || converters.length !== 2) throw new Error('README code blocks not found');
const lines = example.code.trimEnd().split('\n').length;
if (lines > 12) throw new Error(`The README example has ${lines} lines; the limit is 12`);

const pkg = '../../src/index';
const dir = new URL('./readme/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('Receipt.tsx', dir), example.code.replace("from 'reading-light'", `from '${pkg}'`));
writeFileSync(
  new URL('boxes.ts', dir),
  `import type { Box } from '${pkg}'\n\n` + converters.map((c) => 'export ' + c).join('\n'),
);
