import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: { index: 'src/index.ts', core: 'src/core.ts', pdf: 'src/pdf.ts' },
  format: 'esm',
  platform: 'neutral',
  target: 'es2020',
  dts: true,
  minify: true,
  sourcemap: false,
  clean: true,
  deps: { neverBundle: ['react', 'react/jsx-runtime', /^pdfjs-dist/] },
  // 'use client' is kept at the top of index.js; the bundler only warns that it might not be.
  inputOptions: {
    onLog(level, log, handler) {
      if (log.code !== 'MODULE_LEVEL_DIRECTIVE') handler(level, log);
    },
  },
});
