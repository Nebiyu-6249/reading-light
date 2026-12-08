import { MARK, STAGGER } from './engine/reader';
import type { Placed } from './engine/rhythm';
import type { Box, Field } from './types';

const FLIGHT = 700;

/** Lowercase letters and digits only, so "$513.11" matches "513.11" and "Total:" matches "total". */
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Where a field is on the page: its box if it has one, else the words that spell its value.
 * A value found in more than one place is not located: picking one would be a guess.
 */
export function locate(field: Field, words: readonly Placed[]): Box[] | null {
  if (field.box) return [field.box];
  const want = field.value.split(/\s+/).map(norm).filter(Boolean);
  if (!want.length) return null;
  const texts = words.map((q) => (q.text ? norm(q.text) : ''));
  let found: Box[] | null = null;
  for (let i = 0; i + want.length <= words.length; i++) {
    if (want.every((t, k) => texts[i + k] === t)) {
      if (found) return null;
      found = want.map((_, k) => words[i + k]!.box);
    }
  }
  return found;
}

export type Flight = {
  value: string;
  /** Where the value starts, in viewport pixels, or null to fade in at the target. */
  from: { x: number; y: number; w: number; h: number; angle: number } | null;
  target: HTMLElement;
  /** Place in the fields list; sets when it leaves, in step with its mark. */
  index: number;
};

/** The screen rectangle of the first line of a located field. */
export function onScreen(boxes: Box[], page: DOMRect): Flight['from'] {
  const first = boxes[0]!;
  const line = boxes.filter((b) => Math.abs(b.y - first.y) < first.h * 0.5);
  const x0 = Math.min(...line.map((b) => b.x)),
    x1 = Math.max(...line.map((b) => b.x + b.w));
  return {
    x: page.left + x0 * page.width,
    y: page.top + first.y * page.height,
    w: (x1 - x0) * page.width,
    h: first.h * page.height,
    angle: first.angle ?? 0,
  };
}

/**
 * Moves each value from the page to its target, one every STAGGER ms after its mark.
 * Each copy is set in the target's own font and lands where the target's text starts. It leaves
 * the page with the marker color behind it, like the highlight lifting off, and sheds it as it lands.
 * Resolves when the last one lands; the copies stay until the returned `clear` is called,
 * so the app can fill in its own values first without a flicker.
 */
export function fly(flights: Flight[], still: boolean, color: string): { done: Promise<void>; clear: () => void } {
  const els: HTMLElement[] = [];
  const anims = flights.map((f) => {
    const cs = getComputedStyle(f.target),
      to = f.target.getBoundingClientRect();
    const el = document.createElement('span');
    el.textContent = f.value;
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      margin: '0',
      padding: '0',
      pointerEvents: 'none',
      whiteSpace: 'pre',
      zIndex: '2147483647',
      transformOrigin: '0 0',
      font: cs.font,
      letterSpacing: cs.letterSpacing,
      color: cs.color,
      lineHeight: 'normal',
      opacity: '0',
    });
    document.body.appendChild(el);
    els.push(el);
    const size = el.getBoundingClientRect();
    const tx = to.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
      ty = to.top + (to.height - size.height) / 2;
    const end = `translate(${tx}px,${ty}px)`;
    const delay = MARK + f.index * STAGGER;
    if (still || !f.from) {
      return el.animate([{ opacity: 0, transform: end }, { opacity: 1, transform: end }], {
        duration: still ? 200 : FLIGHT,
        delay: still ? 0 : delay,
        fill: 'forwards',
        easing: 'ease-out',
      });
    }
    const { x, y, w, h, angle } = f.from;
    const s = Math.min(6, Math.max(0.2, w / (size.width || 1)));
    const start = `translate(${x}px,${y + (h - size.height * s) / 2}px) rotate(${angle}deg) scale(${s})`;
    return el.animate(
      [
        { opacity: 0, transform: start, backgroundColor: color },
        { opacity: 1, offset: 0.15 },
        { backgroundColor: color, offset: 0.7 },
        { opacity: 1, transform: end, backgroundColor: 'transparent' },
      ],
      { duration: FLIGHT, delay, fill: 'forwards', easing: 'cubic-bezier(.45,.05,.2,1)' },
    );
  });
  const clear = () => {
    for (const a of anims) a.cancel();
    for (const el of els) el.remove();
  };
  return { done: Promise.all(anims.map((a) => a.finished)).then(() => undefined), clear };
}
