// Draws simple pages in plain RGBA buffers, so detector tests run in Node with no canvas.
// Letters are solid blocks; that is enough to check the pipeline and the port.

export type Raw = { data: Uint8ClampedArray; width: number; height: number };

export function blank(width: number, height: number, shade = 248): Raw {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = shade - 6;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

/** Seeded random numbers, so every run draws the same page. */
export function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function block(page: Raw, x: number, y: number, w: number, h: number, ink = 20, angle = 0, ox = 0, oy = 0) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const lx = x + i - ox,
        ly = y + j - oy;
      const px = Math.round(ox + lx * cos - ly * sin),
        py = Math.round(oy + lx * sin + ly * cos);
      if (px < 0 || py < 0 || px >= page.width || py >= page.height) continue;
      const k = (py * page.width + px) * 4;
      page.data[k] = page.data[k + 1] = page.data[k + 2] = ink;
    }
}

export type Column = { x: number; width: number };

/**
 * Fills columns with lines of block letters. Returns the number of words drawn.
 * `size` is the x-height in pixels.
 */
export function text(
  page: Raw,
  { columns, top, lines, size = 10, seed = 1, angle = 0, paragraph = 7 }: {
    columns: Column[];
    top: number;
    lines: number;
    size?: number;
    seed?: number;
    angle?: number;
    paragraph?: number;
  },
): number {
  const rand = rng(seed),
    lead = Math.round(size * 2.2),
    ox = page.width / 2,
    oy = page.height / 2;
  let words = 0;
  for (const col of columns) {
    let y = top;
    for (let l = 0; l < lines; l++) {
      if (l && l % paragraph === 0) y += lead; // blank line between paragraphs
      let x = col.x;
      const end = l % paragraph === paragraph - 1 ? col.x + col.width * 0.55 : col.x + col.width;
      while (true) {
        const letters = 2 + Math.floor(rand() * 7),
          lw = Math.round(size * 0.62);
        const wordW = letters * (lw + 2);
        if (x + wordW > end) break;
        for (let c = 0; c < letters; c++) {
          const tall = rand() < 0.3,
            deep = !tall && rand() < 0.15;
          const h = tall ? Math.round(size * 1.45) : deep ? Math.round(size * 1.4) : size;
          const yy = tall ? y - (h - size) : y;
          block(page, x, yy, lw, h, 20, angle, ox, oy);
          x += lw + 2;
        }
        words++;
        x += Math.round(size * 0.75);
      }
      y += lead;
    }
  }
  return words;
}
