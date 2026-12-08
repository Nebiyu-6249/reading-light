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
  external: ['react', 'react/jsx-runtime', /^pdfjs-dist/],
});
