// src/detect/detect-words.ts
const MAX_SIDE = 1100;
const NONE = {
	words: [],
	angle: 0,
	score: 0
};
function detectPixelWords(image, { maxSide = MAX_SIDE } = {}) {
	const page = toGray(image, maxSide);
	let best = attempt(page);
	if (page.dark) {
		const flipped = attempt({
			...page,
			gray: page.gray.map((v) => 255 - v)
		});
		if (flipped.score > best.score) best = flipped;
	}
	return {
		words: best.words,
		angle: best.angle
	};
}
function attempt(page) {
	const first = scan(page);
	if (!first.noisy) return first;
	const second = scan({
		...page,
		gray: smooth(smooth(page.gray, page.w, page.h), page.w, page.h)
	});
	return second.noisy ? NONE : second;
}
function scan({ gray, w, h, scale }) {
	const { ink, paperAt } = threshold(gray, w, h);
	const comps = components(ink, w, h);
	const noisy = comps.length > 900 && comps.filter((c) => c.n < 14).length > comps.length * .6;
	if (noisy) return {
		...NONE,
		noisy
	};
	const sizes = comps.filter((c) => c.h >= 5 && c.w <= c.h * 7 && c.h <= h * .08 && c.w <= w * .2).map((c) => c.h);
	if (sizes.length < 8) return NONE;
	const unit = median(sizes);
	const glyphs = comps.filter((c) => {
		const rule = c.n / (c.w * c.h) > .9 && Math.max(c.w, c.h) > unit * 3.2;
		const streak = c.w > c.h * 7;
		c.tiny = c.h < unit * .42;
		return !rule && !streak && c.h >= unit * .14 && c.h <= unit * 7 && c.w <= unit * 22;
	});
	if (glyphs.length < 8 || glyphs.length > 12e3) return NONE;
	const angle = skew(glyphs, unit), cos = Math.cos(angle), sin = Math.sin(angle);
	for (const g of glyphs) {
		const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2, u = cx * cos + cy * sin, v = cy * cos - cx * sin;
		const gw = Math.max(1, g.w - Math.abs(sin) * g.h * .5), gh = Math.max(1, g.h - Math.abs(sin) * g.w * .8);
		Object.assign(g, {
			l: u - gw / 2,
			r: u + gw / 2,
			t: v - gh / 2,
			b: v + gh / 2,
			paper: paperAt(cx, cy)
		});
	}
	const words = dropStrays(joinGlyphs(glyphs, unit), unit);
	const solid = words.filter((q) => q.n > 2 || q.r - q.l > unit * 1.8).length;
	if (words.length < 3 || solid < 3 || solid < words.length * .3) return NONE;
	if (median(words.map((q) => q.paper)) < brightest(gray) * .5) return NONE;
	return {
		angle,
		score: solid * solid / words.length,
		words: readingOrder(words, unit).map((q) => {
			const pad = unit * .18, l = q.l - pad, r = q.r + pad, t = q.t - pad * 1.6, b = q.b + pad, u = (l + r) / 2, v = (t + b) / 2;
			return {
				cx: (u * cos - v * sin) / scale,
				cy: (u * sin + v * cos) / scale,
				w: (r - l) / scale,
				h: (b - t) / scale,
				angle,
				line: q.line,
				block: q.block
			};
		})
	};
}
function brightest(gray) {
	const hist = /* @__PURE__ */ new Uint32Array(256);
	for (const v of gray) hist[v]++;
	let acc = 0, v = 255;
	while (v > 0 && (acc += hist[v]) < gray.length * .2) v--;
	return v;
}
function smooth(gray, w, h) {
	const out = new Uint8Array(gray);
	for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
		const i = y * w + x;
		out[i] = (gray[i - w - 1] + gray[i - w] + gray[i - w + 1] + gray[i - 1] + gray[i] + gray[i + 1] + gray[i + w - 1] + gray[i + w] + gray[i + w + 1]) / 9;
	}
	return out;
}
function toGray({ data, width, height }, maxSide) {
	const scale = Math.min(1, maxSide / Math.max(width, height));
	const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
	const sum = new Float32Array(w * h), cnt = new Uint16Array(w * h);
	for (let y = 0; y < height; y++) {
		const row = Math.min(h - 1, y * scale | 0) * w;
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4, k = row + Math.min(w - 1, x * scale | 0);
			sum[k] += data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
			cnt[k]++;
		}
	}
	const gray = new Uint8Array(w * h), hist = /* @__PURE__ */ new Uint32Array(256);
	for (let i = 0; i < gray.length; i++) {
		gray[i] = cnt[i] ? sum[i] / cnt[i] : 255;
		hist[gray[i]]++;
	}
	let acc = 0, mid = 0;
	while (acc < gray.length / 2) acc += hist[mid++];
	return {
		gray,
		w,
		h,
		scale,
		dark: mid < 120
	};
}
function threshold(gray, w, h) {
	const W = w + 1, I = new Float64Array(W * (h + 1));
	for (let y = 0; y < h; y++) {
		let s = 0;
		for (let x = 0; x < w; x++) {
			s += gray[y * w + x];
			I[(y + 1) * W + x + 1] = I[y * W + x + 1] + s;
		}
	}
	const r = Math.max(8, Math.round(Math.max(w, h) / 44)), ink = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
		for (let x = 0; x < w; x++) {
			const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
			const mean = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
			const g = gray[y * w + x];
			if (g < mean * .86 && mean - g > 14) ink[y * w + x] = 1;
		}
	}
	const paperAt = (cx, cy) => {
		const x0 = Math.max(0, cx - r | 0), x1 = Math.min(w, cx + r + 1 | 0), y0 = Math.max(0, cy - r | 0), y1 = Math.min(h, cy + r + 1 | 0);
		return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
	};
	return {
		ink,
		paperAt
	};
}
function components(ink, w, h) {
	const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), out = [];
	for (let s = 0; s < ink.length; s++) {
		if (!ink[s] || seen[s]) continue;
		let top = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
		stack[top++] = s;
		seen[s] = 1;
		while (top) {
			const p = stack[--top], x = p % w, y = p / w | 0;
			n++;
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
			for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
				const a = x + dx, b = y + dy;
				if (a < 0 || b < 0 || a >= w || b >= h) continue;
				const q = b * w + a;
				if (ink[q] && !seen[q]) {
					seen[q] = 1;
					stack[top++] = q;
				}
			}
		}
		if (n >= 4) out.push({
			x0,
			x1: x1 + 1,
			y0,
			y1: y1 + 1,
			w: x1 - x0 + 1,
			h: y1 - y0 + 1,
			n,
			tiny: false,
			l: 0,
			r: 0,
			t: 0,
			b: 0,
			paper: 0
		});
	}
	return out;
}
function skew(glyphs, unit) {
	const pts = glyphs.filter((g) => !g.tiny && g.h < unit * 2.2).map((g) => [(g.x0 + g.x1) / 2, g.y1]);
	const bin = Math.max(1.5, unit * .22);
	const score = (deg) => {
		const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), m = /* @__PURE__ */ new Map();
		let t = 0;
		for (const [x, y] of pts) {
			const k = Math.round((y * c - x * s) / bin);
			m.set(k, (m.get(k) || 0) + 1);
		}
		for (const v of m.values()) t += v * v;
		return t;
	};
	let best = 0, top = score(0) * 1.02;
	for (let d = -12; d <= 12; d += .5) {
		const s = score(d);
		if (s > top) {
			top = s;
			best = d;
		}
	}
	const base = best;
	for (let d = base - .4; d <= base + .41; d += .1) {
		const s = score(d);
		if (s > top) {
			top = s;
			best = d;
		}
	}
	return best * Math.PI / 180;
}
function joinGlyphs(glyphs, unit) {
	const order = [...glyphs].sort((a, b) => a.l - b.l), parent = order.map((_, i) => i);
	const find = (i) => {
		while (parent[i] !== i) i = parent[i] = parent[parent[i]];
		return i;
	};
	const join = gapLimit(order, unit), cell = unit * 2, rows = /* @__PURE__ */ new Map();
	order.forEach((g, i) => {
		for (let k = Math.floor(g.t / cell); k <= Math.floor(g.b / cell); k++) {
			if (!rows.has(k)) rows.set(k, []);
			rows.get(k).push(i);
		}
	});
	for (const row of rows.values()) for (let a = 0; a < row.length; a++) {
		const g = order[row[a]];
		for (let b = a + 1; b < row.length; b++) {
			const q = order[row[b]], gap = q.l - g.r;
			if (gap > unit * 3) break;
			const overlap = Math.min(g.b, q.b) - Math.max(g.t, q.t), small = Math.min(g.b - g.t, q.b - q.t);
			if (overlap < small * .4) continue;
			if (gap <= Math.max(unit * .8, small) * join) parent[find(row[b])] = find(row[a]);
		}
	}
	const groups = /* @__PURE__ */ new Map();
	order.forEach((g, i) => {
		const k = find(i), q = groups.get(k);
		if (!q) groups.set(k, {
			l: g.l,
			r: g.r,
			t: g.t,
			b: g.b,
			n: g.tiny ? 0 : 1,
			paper: g.paper
		});
		else {
			q.l = Math.min(q.l, g.l);
			q.r = Math.max(q.r, g.r);
			q.t = Math.min(q.t, g.t);
			q.b = Math.max(q.b, g.b);
			if (!g.tiny) q.n++;
			q.paper = Math.max(q.paper, g.paper);
		}
	});
	return [...groups.values()].filter((q) => q.n > 0);
}
function gapLimit(order, unit) {
	const gaps = [];
	for (let i = 0; i < order.length; i++) {
		const g = order[i];
		let best = 1e400, size = 0;
		if (g.tiny) continue;
		for (let j = i + 1; j < order.length && order[j].l - g.r < unit * 2; j++) {
			const q = order[j], small = Math.min(g.b - g.t, q.b - q.t);
			if (q.tiny || Math.min(g.b, q.b) - Math.max(g.t, q.t) < small * .5 || q.r <= g.r) continue;
			if (q.l - g.r < best) {
				best = q.l - g.r;
				size = Math.max(unit * .8, small);
			}
		}
		if (best < unit * 2) gaps.push(Math.max(0, best / size));
	}
	if (median(order.filter((g) => !g.tiny).map((g) => (g.r - g.l) / (g.b - g.t))) > 1.35) return .1;
	if (gaps.length < 30) return .36;
	let limit = .36, top = -1;
	for (let t = .24; t <= .8; t += .02) {
		const a = gaps.filter((v) => v <= t), b = gaps.filter((v) => v > t);
		if (a.length < 8 || b.length < 8) continue;
		const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length, score = a.length * b.length * (mean(a) - mean(b)) ** 2;
		if (score > top) {
			top = score;
			limit = t;
		}
	}
	return Math.min(.62, Math.max(.3, limit * .9));
}
function dropStrays(words, unit) {
	const solid = words.filter((q) => q.n > 2 || q.r - q.l > unit * 1.8);
	if (!solid.length) return [];
	const paper = median(solid.map((q) => q.paper)) * .5, real = solid.filter((q) => q.paper >= paper);
	const L = Math.min(...real.map((q) => q.l)) - unit, R = Math.max(...real.map((q) => q.r)) + unit;
	const inRow = (q) => real.some((o) => Math.min(o.b, q.b) - Math.max(o.t, q.t) > Math.min(q.b - q.t, o.b - o.t) * .5);
	return words.filter((q) => q.paper >= paper && (real.includes(q) || q.l >= L && q.r <= R && inRow(q)));
}
function toLines(words) {
	const lines = [];
	for (const q of [...words].sort((a, b) => a.t + a.b - b.t - b.b)) {
		const mid = (q.t + q.b) / 2;
		const line = lines.find((l) => Math.abs((l.t + l.b) / 2 - mid) < Math.max(l.b - l.t, q.b - q.t) * .5);
		if (line) {
			line.words.push(q);
			const k = line.words.length;
			line.t += (q.t - line.t) / k;
			line.b += (q.b - line.b) / k;
		} else lines.push({
			t: q.t,
			b: q.b,
			words: [q]
		});
	}
	for (const l of lines) l.words.sort((a, b) => a.l - b.l);
	return lines.sort((a, b) => a.t - b.t);
}
function gutter(lines, unit) {
	if (lines.length < 6) return null;
	const all = lines.flatMap((l) => l.words), L = Math.min(...all.map((q) => q.l)), R = Math.max(...all.map((q) => q.r));
	let best = null;
	for (let x = L + (R - L) * .25; x < L + (R - L) * .75; x += unit * .5) {
		const crossing = lines.filter((l) => l.words.some((q) => q.l < x + unit * .7 && q.r > x - unit * .7));
		if (crossing.length > lines.length * .25) continue;
		const rest = lines.filter((l) => !crossing.includes(l));
		const count = (side) => median(rest.map((l) => l.words.filter((q) => side ? q.l > x : q.r < x).length));
		if (count(0) < 3 || count(1) < 3) continue;
		if (!best || crossing.length < best.crossing.length) best = {
			x,
			crossing
		};
	}
	return best;
}
function readingOrder(words, unit) {
	let line = 0, block = 0;
	const out = [];
	const emit = (lines) => {
		for (const l of lines) {
			for (const q of l.words) out.push({
				...q,
				line,
				block
			});
			line++;
		}
		block++;
	};
	const walk = (set, depth) => {
		const lines = toLines(set), g = depth < 3 ? gutter(lines, unit) : null;
		if (!g) return emit(lines);
		let zone = [];
		const flush = () => {
			if (!zone.length) return;
			const all = zone.flatMap((l) => l.words);
			walk(all.filter((q) => (q.l + q.r) / 2 < g.x), depth + 1);
			walk(all.filter((q) => (q.l + q.r) / 2 >= g.x), depth + 1);
			zone = [];
		};
		for (const l of lines) if (g.crossing.includes(l)) {
			flush();
			emit([l]);
		} else zone.push(l);
		flush();
	};
	walk(words, 0);
	return out;
}
function median(a) {
	if (!a.length) return 0;
	const s = [...a].sort((x, y) => x - y);
	return s[s.length >> 1];
}

// src/core.ts
/**
* Finds word boxes in an image of a document, in reading order.
* Pass an `ImageData` or anything with the same shape (RGBA bytes, width, height).
* Returns an empty array when the image holds no text.
*/
function detectWords(image, options) {
	const { width, height } = image;
	if (!width || !height) return [];
	const { words } = detectPixelWords(image, options);
	return words.map((q) => ({
		x: (q.cx - q.w / 2) / width,
		y: (q.cy - q.h / 2) / height,
		w: q.w / width,
		h: q.h / height,
		angle: q.angle * 180 / Math.PI,
		line: q.line,
		block: q.block
	}));
}

export { detectWords };