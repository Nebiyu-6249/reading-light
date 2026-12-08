import type { RefObject } from 'react';

/** A rectangle relative to the page: 0 to 1 on each axis. `x` and `y` are the top left corner before rotation. */
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, around the box center. */
  angle?: number;
};

export type Word = Box & { text?: string };

/** A word as the detector returns it, with its place in the reading order. */
export type DetectedWord = Word & {
  /** Index of the line, counted across the whole page in reading order. */
  line: number;
  /** Index of the block (paragraph or column section) the line belongs to. */
  block: number;
};

export type Field = {
  id: string;
  value: string;
  box?: Box;
  target?: RefObject<HTMLElement | null>;
};

export type Status = 'idle' | 'reading' | 'done' | 'error';
export type Look = 'marker' | 'spotlight' | 'ink';

export type ReadingLightProps = {
  src: string | Blob;
  alt: string;
  status: Status;
  look?: Look;
  color?: string;
  /** 1 is about 22 words a second. */
  speed?: number;
  /** Skips detection. */
  words?: Word[];
  fields?: Field[];
  labels?: { reading: string; done: string };
  onComplete?: () => void;
};
