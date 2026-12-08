# reading-light

<img src=".github/assets/demo.gif" width="920" alt="A two-column article with a yellow marker passing over its words in reading order. When the model answers, the section name and the title are marked on the page and move into a form beside it.">

[Live demo](https://reading-light-ochre.vercel.app)

A React component for the wait after someone uploads a document. Instead of a spinner, the words on the page light up in reading order. When your model answers, the values it found move from the page into your form.

It runs in the browser. It finds words itself, without OCR or a model, so it doesn't know what they say. It only knows where they are. The main entry is about 7 KB gzipped, with no runtime dependencies.

```sh
npm install reading-light
```

## Usage

```tsx
'use client'
import { useRef, useState } from 'react'
import { ReadingLight, type Box } from 'reading-light'
export function Receipt({ file, total }: { file: File; total?: { value: string; box: Box } }) {
  const input = useRef<HTMLInputElement>(null)
  const [landed, setLanded] = useState(false)
  return (<>
    <ReadingLight src={file} alt="Your receipt" status={total ? 'done' : 'reading'}
      fields={total ? [{ id: 'total', ...total, target: input }] : []} onComplete={() => setLanded(true)} />
    <input ref={input} value={landed ? total?.value : ''} readOnly />
  </>)
}
```

While `total` is missing, the page is read. When your model returns the total and where it found it, the rest of the page lights up, the total is marked where it was printed, and the value travels from there to the input. Then `onComplete` runs and you show the value for real.

`box` is where the value sits on the page, relative to the image (see [Where boxes come from](#where-boxes-come-from)). Without one, the component can only find a value on the page if it knows the words' text, as with a PDF. If it can't place a value, the value fades in at the input instead of traveling.

Works with React 18 and 19, in Next.js (the entry is marked `'use client'`), Vite and anything else that bundles ES modules.

## Props

| Prop | Type | |
| --- | --- | --- |
| `src` | `string \| Blob` | The page image. A `File` from an input works as is. |
| `alt` | `string` | Describes the page for screen readers. |
| `status` | `'idle' \| 'reading' \| 'done' \| 'error'` | Drive it from your request. |
| `look` | `'marker' \| 'spotlight' \| 'ink'` | Default `'marker'`. |
| `color` | `string` | Any CSS color. Defaults to yellow, or blue for ink. |
| `speed` | `number` | 1 is about 22 words a second. Default 1. |
| `words` | `Word[]` | Word boxes you already have. Skips detection. |
| `fields` | `Field[]` | Values to move into your form when `status` is `'done'`. |
| `labels` | `{ reading, done }` | What screen readers hear. Default "Reading document" and "Finished reading". |
| `onComplete` | `() => void` | Runs after the last value lands, or as soon as the page is lit when there are no fields. |
| `crossOrigin` | `'anonymous' \| 'use-credentials'` | For an image on another origin whose server allows CORS. See below. |
| `className`, `style` | | On the wrapper. It is `position: relative` unless you change that. |

A `Box` is relative to the image, 0 to 1 on each axis: `{ x, y, w, h, angle? }`, where `x` and `y` are the top left corner and `angle` is in degrees clockwise around the center. A `Word` is a `Box` with optional `text`.

A `Field` is `{ id, value, box?, target? }`. `target` is a ref to the element the value should land in.

## What happens

**Reading.** The light moves through the words in reading order. Long words take longer, and it pauses briefly at the end of a line and longer at the end of a paragraph. If it reaches the end before your model answers, it reads again, slower and fainter. It never shows a percentage, because it doesn't know one.

**Done.** The words not yet read light up within 400 ms. Each field is marked on the page, and its value moves to its target in 700 ms. Then `onComplete` runs.

To find a field on the page, it uses `box` if you give one. Otherwise it looks for `value` in the word text (which you have if you passed `words`, for example from a PDF). If the value appears once, it marks that spot. If it can't place the field, the value fades in at its target instead. It never marks a place it guessed.

**Error.** The light fades out and the page stays readable.

A new `src` starts over. Resizing keeps the light on the words. Unmounting cancels everything, including values in flight.

**No words.** On a blank page, or an image the browser won't let it read, a plain band sweeps down the page instead. Nothing is logged to the console.

An image from another origin can only be read if its server sends CORS headers and you set `crossOrigin="anonymous"` (or `"use-credentials"`). Without the prop, such an image gets the sweep. With the prop but without the headers, the browser won't load the image at all, so set it only for servers you know allow CORS. Files from an input, Blobs and same-origin URLs need nothing.

**Reduced motion.** With `prefers-reduced-motion`, nothing moves. While reading, every word is lit faintly; when done, they are lit fully, and values appear in place without traveling. On a page with no words, reading shows a still wash.

**Screen readers** hear the reading label once when reading starts and the done label once when it ends. The canvas is hidden from them; the image keeps its `alt`.

## Where boxes come from

A `box` is relative to the image you pass as `src`: 0 to 1 on each axis, measured from the top left corner. Most document models can return one with each value. Ask for it in your prompt or schema, then convert.

Gemini returns `box_2d` as `[ymin, xmin, ymax, xmax]`, scaled 0 to 1000:

```ts
const fromGemini = ([ymin, xmin, ymax, xmax]: [number, number, number, number]): Box =>
  ({ x: xmin / 1000, y: ymin / 1000, w: (xmax - xmin) / 1000, h: (ymax - ymin) / 1000 })
```

AWS Textract returns `Geometry.BoundingBox` as `{ Left, Top, Width, Height }`, already 0 to 1:

```ts
const fromTextract = (b: { Left: number; Top: number; Width: number; Height: number }): Box =>
  ({ x: b.Left, y: b.Top, w: b.Width, h: b.Height })
```

Pixel boxes from other services divide by the image's width and height. The box has to describe the same image the user sees: if you resize, crop or rotate before sending the page to the model, map the box back first.

## Words from a PDF

```ts
import { pdfToPage } from 'reading-light/pdf'

const { src, words } = await pdfToPage(file, 1)
// <ReadingLight src={src} words={words} ... />
```

Renders one page to a PNG and lists its words with their text, so fields can be found by value. It needs `pdfjs-dist` 6 as a peer (`npm install pdfjs-dist`). Set `GlobalWorkerOptions.workerSrc` from pdfjs-dist if you want parsing in a worker; without it, parsing runs on the main thread. The file never leaves the browser.

## Detection without React

```ts
import { detectWords } from 'reading-light/core'

const words = detectWords(context.getImageData(0, 0, width, height))
```

Takes an `ImageData` or anything with the same shape, and returns word boxes in reading order with `line` and `block` indexes. It works in a worker and in Node. The component loads this module only when it needs to detect.

On the test pages, drawn in code and photographed on a desk with blur and noise, it finds 98 to 100 percent of the words on printed pages, 98 on receipts, 99 on cursive and 89 to 93 on handwriting. On a blank page it finds none. Right-to-left scripts are read left to right.

## Development

```sh
npm install
npm run dev          # the demo at localhost:3000
npm test             # unit and detection tests
npm run test:e2e -w reading-light
```

Node 24. The package is in `packages/reading-light` and the demo in `apps/demo`.

## License

MIT
