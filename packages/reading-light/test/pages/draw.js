// Draws test pages in the browser and records where every word is.
// Loaded into Chromium by the detection tests. Plain JavaScript on purpose: it runs as a page script.
//
// window.drawPage(name, { desk, seed }) returns
//   { width, height, rgba: base64, words: [[x0, y0, x1, y1, x2, y2, x3, y3], ...] }
// The image is scaled so its longest side is at most 1100 pixels, the same way the component does it,
// and the word corners are in the pixels of that image.

(() => {
  const MAX_SIDE = 1100;

  const rng = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  // ---------- Text with known boxes ----------

  function writer(ctx) {
    const words = [],
      texts = [];
    const put = (text, x, y, { rot = 0, align = 'left' } = {}) => {
      const m = ctx.measureText(text);
      if (align === 'right') x -= m.width;
      else if (align === 'center') x -= m.width / 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillText(text, 0, 0);
      ctx.restore();
      const l = -m.actualBoundingBoxLeft,
        r = m.actualBoundingBoxRight,
        t = -m.actualBoundingBoxAscent,
        b = m.actualBoundingBoxDescent;
      const c = Math.cos(rot),
        s = Math.sin(rot);
      const corner = (px, py) => [x + px * c - py * s, y + px * s + py * c];
      words.push([...corner(l, t), ...corner(r, t), ...corner(r, b), ...corner(l, b)]);
      texts.push(text);
      return m.width;
    };
    /** Writes text left to right, wrapping at maxW. Returns the y of the next line. */
    const flow = (text, x, y, maxW, lineH, opts = {}) => {
      const space = ctx.measureText(' ').width;
      let cx = x;
      for (const w of text.split(/\s+/).filter(Boolean)) {
        const width = ctx.measureText(w).width;
        if (cx > x && cx + width > x + maxW) {
          cx = x;
          y += lineH;
        }
        const jitter = opts.jitter ? opts.jitter() : null;
        put(w, cx + (jitter ? jitter.dx : 0), y + (jitter ? jitter.dy : 0), { rot: jitter ? jitter.rot : 0 });
        cx += width + space * (opts.spacing || 1);
      }
      return y + lineH;
    };
    return { words, texts, put, flow };
  }

  function paper(ctx, W, H, color, rand, grain = 5) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    // A little fibre texture, so the paper is never perfectly flat.
    const img = ctx.getImageData(0, 0, W, H),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rand() - 0.5) * grain;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }

  // ---------- Pages ----------

  const PROSE = [
    'Most of the paper that crosses a desk is read in a hurry. A form arrives, someone looks for the name, the date and the total, and the rest of the page is left for later or for never.',
    'That habit works until the page is unusual. A receipt printed on thin paper, a letter written by hand, or a table with one column too many will slow even a careful reader down.',
    'Good readers do not try to see everything at once. They find the edges of the text, follow one line at a time, and pause at the end of each paragraph before moving on.',
    'The same is true of software that reads documents. It looks for the shape of the text first, then the lines, then the words, and only at the end does it decide what the words mean.',
    'Showing that process to the person who is waiting makes the wait easier. They can see that the page is being read, and they can see roughly how far along the reading is without a number.',
    'When the answer arrives, the values it found can travel from the page into the form, so the person sees where each one came from and can check it against the original.',
  ];

  const pages = {
    article(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#fbfaf6', rand);
      ctx.fillStyle = '#1b1b1b';
      ctx.font = 'bold 54px "DejaVu Serif"';
      let y = t.flow('Reading in a hurry, and how to stop', 110, 170, W - 220, 66);
      ctx.font = 'italic 24px "DejaVu Serif"';
      ctx.fillStyle = '#444';
      y = t.flow('Notes from people who handle paper all day', 110, y + 6, W - 220, 34);
      ctx.fillRect(110, y, W - 220, 3);
      ctx.fillStyle = '#1b1b1b';
      ctx.font = '23px "DejaVu Serif"';
      const colW = (W - 220 - 60) / 2,
        top = y + 70;
      let cy = top,
        col = 0;
      for (const p of [...PROSE, ...PROSE.slice(0, 3)]) {
        const x = 110 + col * (colW + 60);
        const est = Math.ceil(ctx.measureText(p).width / colW) * 36;
        if (cy + est > H - 140) {
          if (col === 1) break;
          col = 1;
          cy = top;
        }
        cy = t.flow(p, 110 + col * (colW + 60), cy, colW, 36) + 22;
      }
    },

    invoice(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#ffffff', rand, 3);
      ctx.fillStyle = '#111';
      ctx.font = 'bold 40px "DejaVu Sans"';
      t.put('Halden', 110, 160);
      t.put('Supply', 270, 160);
      ctx.font = '20px "DejaVu Sans"';
      ctx.fillStyle = '#444';
      t.flow('14 Mill Road, Unit 3', 110, 205, 500, 30);
      t.flow('Riverton, 40112', 110, 235, 500, 30);
      ctx.fillStyle = '#111';
      ctx.font = 'bold 46px "DejaVu Sans"';
      t.put('INVOICE', W - 110, 160, { align: 'right' });
      ctx.font = '20px "DejaVu Sans"';
      const meta = [
        ['Invoice', 'INV-20417'],
        ['Date', '03/11/2026'],
        ['Due', '04/10/2026'],
      ];
      meta.forEach(([k, v], i) => {
        t.put(k, W - 420, 215 + i * 32);
        t.put(v, W - 110, 215 + i * 32, { align: 'right' });
      });
      ctx.font = 'bold 20px "DejaVu Sans"';
      t.put('Bill', 110, 360);
      t.put('to', 160, 360);
      ctx.font = '20px "DejaVu Sans"';
      let y = t.flow('Marta Bekele', 110, 395, 500, 30);
      y = t.flow('Bekele Design Studio', 110, y, 500, 30);
      y = t.flow('22 Lake View Avenue', 110, y, 500, 30);
      // Table
      const cols = [110, 700, 840, W - 110];
      y = 560;
      ctx.fillStyle = '#111';
      ctx.fillRect(110, y - 34, W - 220, 2);
      ctx.font = 'bold 19px "DejaVu Sans"';
      t.put('Description', cols[0], y);
      t.put('Qty', cols[1], y);
      t.put('Price', cols[2], y);
      t.put('Amount', cols[3], y, { align: 'right' });
      ctx.fillRect(110, y + 16, W - 220, 2);
      ctx.font = '19px "DejaVu Sans"';
      const items = [
        ['Oak shelving boards', '12', '18.50', '222.00'],
        ['Steel brackets, black', '24', '3.20', '76.80'],
        ['Wall anchors, pack', '6', '4.75', '28.50'],
        ['Wood stain, walnut', '2', '21.90', '43.80'],
        ['Delivery and fitting', '1', '95.00', '95.00'],
        ['Sanding sheets', '10', '0.90', '9.00'],
      ];
      y += 62;
      for (const [d, q, p, a] of items) {
        t.flow(d, cols[0], y, 560, 30);
        t.put(q, cols[1], y);
        t.put(p, cols[2], y);
        t.put(a, cols[3], y, { align: 'right' });
        ctx.fillStyle = '#ccc';
        ctx.fillRect(110, y + 18, W - 220, 1);
        ctx.fillStyle = '#111';
        y += 52;
      }
      y += 30;
      for (const [k, v, bold] of [
        ['Subtotal', '475.10'],
        ['Tax', '38.01'],
        ['Total', '513.11', true],
      ]) {
        ctx.font = (bold ? 'bold ' : '') + '21px "DejaVu Sans"';
        t.put(k, W - 420, y);
        t.put(v, W - 110, y, { align: 'right' });
        y += 40;
      }
      ctx.font = '18px "DejaVu Sans"';
      ctx.fillStyle = '#444';
      t.flow(
        'Payment is due within 30 days. Please include the invoice number with your payment. Thank you for your business.',
        110,
        H - 220,
        W - 220,
        28,
      );
    },

    amharic(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#fdfcf8', rand);
      ctx.fillStyle = '#161616';
      ctx.font = 'bold 46px "Noto Serif Ethiopic"';
      let y = t.flow('የቡና ሥነ ሥርዓት', 120, 190, W - 240, 64);
      ctx.font = '27px "Noto Serif Ethiopic"';
      const body = [
        'የቡና ሥነ ሥርዓት በኢትዮጵያ ውስጥ ትልቅ ቦታ አለው። ቤተሰብና ጎረቤቶች ጠዋት ተሰብስበው ቡና ይጠጣሉ። እናት ቡናውን ታጥባለች፣ ትቆላለች፣ ከዚያም ትወቅጣለች።',
        'ልጆች በየቀኑ ወደ ትምህርት ቤት ይሄዳሉ። መጽሐፍ ማንበብ አእምሮን ያሰፋል። መምህራን ተማሪዎቻቸውን በትዕግሥት ያስተምራሉ።',
        'አዲስ አበባ የኢትዮጵያ ዋና ከተማ ናት። ከተማዋ ብዙ ገበያዎች፣ ትምህርት ቤቶችና ሆስፒታሎች አሏት። በየቀኑ ብዙ ሰዎች ከገጠር ወደ ከተማ ይመጣሉ።',
        'ዝናብ በክረምት ወራት ይዘንባል። ገበሬዎች መሬታቸውን ያርሳሉ፣ ዘር ይዘራሉ፣ በመኸር ደግሞ ምርታቸውን ይሰበስባሉ።',
        'ጓደኝነት በመተማመን ላይ ይመሠረታል። ጥሩ ጓደኛ በችግር ጊዜ ይታወቃል። ሰላም ለሁላችንም ይሁን።',
      ];
      y += 30;
      for (const p of [...body, body[0], body[2]]) {
        if (y > H - 220) break;
        y = t.flow(p, 120, y, W - 240, 50) + 28;
      }
    },

    screenshot(ctx, W, H, rand, t) {
      ctx.fillStyle = '#1e1f22';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#2b2d31';
      ctx.fillRect(0, 0, 300, H);
      ctx.fillStyle = '#c9cbd0';
      ctx.font = 'bold 20px "DejaVu Sans"';
      t.put('Projects', 32, 64);
      ctx.font = '18px "DejaVu Sans"';
      ['Quarterly report', 'Supplier invoices', 'Hiring plan', 'Office move', 'Design review'].forEach((s, i) =>
        t.flow(s, 32, 118 + i * 46, 250, 30),
      );
      ctx.fillStyle = '#e6e7ea';
      ctx.font = 'bold 26px "DejaVu Sans"';
      t.flow('Supplier invoices', 360, 70, 900, 40);
      ctx.font = '19px "DejaVu Sans"';
      let y = 140;
      const messages = [
        ['Dana', 'The March invoices are in the shared folder. Two of them are scans, so the totals may need checking by hand.'],
        ['Yonas', 'I can take the scans. Is the due date on the second one the tenth or the sixteenth?'],
        ['Dana', 'The sixteenth. The supplier sent a corrected copy last week, it should be the newest file.'],
        ['Priya', 'Once those are done I will send the batch for approval. Please flag anything over five hundred.'],
        ['Yonas', 'Done with both. One total was off by nine, the corrected copy fixes it.'],
      ];
      for (const [who, text] of messages) {
        ctx.fillStyle = '#8ab4f8';
        ctx.font = 'bold 19px "DejaVu Sans"';
        t.put(who, 360, y);
        ctx.fillStyle = '#d4d6db';
        ctx.font = '19px "DejaVu Sans"';
        y = t.flow(text, 360, y + 32, W - 440, 30) + 34;
      }
      ctx.fillStyle = '#383a40';
      ctx.fillRect(340, H - 90, W - 380, 56);
      ctx.fillStyle = '#9a9ca3';
      ctx.font = '18px "DejaVu Sans"';
      t.flow('Write a message', 362, H - 55, 400, 30);
    },

    handwriting(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#fdfdf7', rand);
      // Ruled notebook lines and a margin.
      ctx.fillStyle = '#b9cfe8';
      for (let y = 150; y < H - 60; y += 56) ctx.fillRect(0, y, W, 2);
      ctx.fillStyle = '#e8a3a3';
      ctx.fillRect(140, 0, 2, H);
      ctx.fillStyle = '#1f3a8a';
      ctx.font = '40px "Caveat"';
      const jitter = () => ({ dx: (rand() - 0.5) * 4, dy: (rand() - 0.5) * 5, rot: (rand() - 0.5) * 0.04 });
      const notes = [
        'Monday. Call the landlord about the heating, it still clicks at night.',
        'Buy bread, eggs, coffee, two lemons and something for the cat.',
        'Ask Sam if the meeting moved to Thursday or stays on Wednesday at ten.',
        'Return the library books before the weekend, the fine is small but annoying.',
        'Pay the water bill and keep the receipt in the blue folder.',
        'Remember to water the plants on the balcony every second day.',
      ];
      let y = 150 - 10;
      for (const n of notes) {
        if (y > H - 120) break;
        y = t.flow(n, 170, y, W - 260, 56, { jitter, spacing: 1.2 }) + 0;
      }
    },

    cursive(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#fbf6ea', rand);
      ctx.fillStyle = '#2a2320';
      ctx.font = '38px "Dancing Script"';
      const jitter = () => ({ dx: 0, dy: (rand() - 0.5) * 3, rot: (rand() - 0.5) * 0.02 });
      let y = t.flow('Dear Hanna,', 140, 190, W - 280, 64, { jitter });
      y += 20;
      const letter = [
        'Thank you for the lovely afternoon and for the recipe you wrote out for me. I tried it on Sunday and the whole house smelled of cardamom.',
        'The garden is finally waking up. The roses by the gate have their first buds, and the old pear tree is covered in white flowers again.',
        'I hope your new job is going well and that the mornings are not too early. Write when you have a quiet moment, I love hearing your news.',
      ];
      for (const p of letter) y = t.flow(p, 140, y, W - 280, 62, { jitter, spacing: 1.3 }) + 34;
      t.flow('With love, Ruth', 140, y + 20, W - 280, 62, { jitter });
    },

    receipt(ctx, W, H, rand, t) {
      paper(ctx, W, H, '#f7f6f2', rand, 6);
      const ink = () => {
        const v = 40 + rand() * 50;
        ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
      };
      const mono = (px, bold) => (ctx.font = `${bold ? 'bold ' : ''}${px}px "DejaVu Sans Mono"`);
      const L = 40,
        R = W - 40;
      let y = 90;
      ink();
      mono(34, true);
      t.put('CORNER', W / 2 - 70, y, { align: 'center' });
      t.put('MARKET', W / 2 + 80, y, { align: 'center' });
      mono(20);
      y += 44;
      for (const line of ['118 Station Street', 'Tel 555 0142']) {
        ink();
        const parts = line.split(' ');
        const width = ctx.measureText(line).width;
        let x = W / 2 - width / 2;
        for (const p of parts) {
          t.put(p, x, y);
          x += ctx.measureText(p + ' ').width;
        }
        y += 30;
      }
      y += 14;
      const dashes = () => {
        ctx.fillStyle = '#777';
        for (let x = L; x < R; x += 14) ctx.fillRect(x, y - 6, 8, 2);
        y += 32;
      };
      dashes();
      ink();
      t.put('12/03/2026', L, y);
      t.put('18:42', R, y, { align: 'right' });
      y += 30;
      t.put('Till', L, y);
      t.put('2', L + 60, y);
      t.put('Op', R - 50, y, { align: 'right' });
      t.put('14', R, y, { align: 'right' });
      y += 36;
      dashes();
      const items = [
        ['Whole milk 1L', '1.29'],
        ['Rye bread', '2.45'],
        ['Free range eggs', '3.10'],
        ['Bananas 0.84kg', '1.43'],
        ['Ground coffee', '6.99'],
        ['Tomatoes', '2.20'],
        ['Olive oil 500ml', '5.75'],
        ['Dish soap', '1.89'],
        ['Rice 2kg', '3.40'],
        ['Lemons x3', '1.05'],
        ['Cheddar 200g', '2.95'],
        ['Cat food', '4.60'],
      ];
      for (const [name, price] of items) {
        ink();
        let x = L;
        for (const p of name.split(' ')) {
          t.put(p, x, y);
          x += ctx.measureText(p + ' ').width;
        }
        t.put(price, R, y, { align: 'right' });
        y += 32;
      }
      dashes();
      ink();
      mono(26, true);
      t.put('TOTAL', L, y + 6);
      t.put('37.10', R, y + 6, { align: 'right' });
      y += 50;
      mono(20);
      for (const [k, v] of [
        ['CARD', '37.10'],
        ['CHANGE', '0.00'],
      ]) {
        ink();
        t.put(k, L, y);
        t.put(v, R, y, { align: 'right' });
        y += 30;
      }
      y += 20;
      dashes();
      ink();
      for (const line of ['THANK YOU', 'PLEASE KEEP YOUR RECEIPT']) {
        const width = ctx.measureText(line).width;
        let x = W / 2 - width / 2;
        for (const p of line.split(' ')) {
          t.put(p, x, y);
          x += ctx.measureText(p + ' ').width;
        }
        y += 30;
      }
    },

    blank(ctx, W, H, rand) {
      paper(ctx, W, H, '#fbfaf6', rand, 8);
    },
  };

  const sizes = {
    article: [1240, 1754],
    invoice: [1240, 1754],
    amharic: [1240, 1754],
    screenshot: [1440, 900],
    handwriting: [1240, 1754],
    cursive: [1240, 1754],
    receipt: [576, 1450],
    blank: [1240, 1754],
  };

  // ---------- A photo of the page on a wooden desk ----------

  function wood(ctx, W, H, rand) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#6b4a2f');
    g.addColorStop(1, '#4e3420');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Grain: long, gently waving streaks of lighter and darker wood.
    for (let i = 0; i < 260; i++) {
      const y0 = rand() * H,
        amp = 4 + rand() * 18,
        freq = 0.002 + rand() * 0.004,
        phase = rand() * 6;
      const light = rand() < 0.5;
      ctx.strokeStyle = light ? `rgba(160,120,80,${0.08 + rand() * 0.15})` : `rgba(30,18,8,${0.1 + rand() * 0.2})`;
      ctx.lineWidth = 0.6 + rand() * 2.4;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const y = y0 + Math.sin(x * freq + phase) * amp + x * 0.02;
        if (x) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }

  function onDesk(page, rand) {
    const portrait = page.height >= page.width;
    const W = portrait ? 1536 : 2048,
      H = portrait ? 2048 : 1536;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    wood(ctx, W, H, rand);
    const fit = Math.min((W * 0.8) / page.width, (H * 0.84) / page.height);
    const angle = ((rand() < 0.5 ? -1 : 1) * (3 + rand() * 4) * Math.PI) / 180;
    const cx = W / 2 + (rand() - 0.5) * W * 0.06,
      cy = H / 2 + (rand() - 0.5) * H * 0.04;
    const m = new DOMMatrix().translate(cx, cy).rotate((angle * 180) / Math.PI).scale(fit).translate(-page.width / 2, -page.height / 2);
    ctx.save();
    ctx.setTransform(m);
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 50 / fit;
    ctx.shadowOffsetX = 18 / fit;
    ctx.shadowOffsetY = 26 / fit;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, page.width, page.height);
    ctx.shadowColor = 'transparent';
    ctx.drawImage(page.canvas, 0, 0);
    ctx.restore();
    // Uneven light: a lamp to one side, and the shadow of a hand or phone across a corner.
    const lamp = ctx.createRadialGradient(W * 0.25, H * 0.15, 0, W * 0.25, H * 0.15, Math.max(W, H) * 1.1);
    lamp.addColorStop(0, 'rgba(255,250,235,0)');
    lamp.addColorStop(1, 'rgba(20,12,0,0.45)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, W, H);
    const shade = ctx.createLinearGradient(W, H * 0.55, W * 0.55, H);
    shade.addColorStop(0, 'rgba(0,0,0,0.38)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    // Camera blur and sensor noise.
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const o = out.getContext('2d');
    o.filter = 'blur(1.1px)';
    o.drawImage(c, 0, 0);
    o.filter = 'none';
    const img = o.getImageData(0, 0, W, H),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // Roughly normal noise from the sum of three uniforms.
      const n = (rand() + rand() + rand() - 1.5) * 18;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    o.putImageData(img, 0, 0);
    const words = page.words.map((q) => {
      const r = [];
      for (let k = 0; k < 8; k += 2) {
        const p = m.transformPoint(new DOMPoint(q[k], q[k + 1]));
        r.push(p.x, p.y);
      }
      return r;
    });
    return { canvas: out, width: W, height: H, words };
  }

  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  window.pageNames = Object.keys(pages);

  function render(name, desk, seed) {
    const rand = rng(seed);
    const [W, H] = sizes[name];
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    const t = writer(ctx);
    pages[name](ctx, W, H, rand, t);
    let page = { canvas, width: W, height: H, words: t.words };
    if (desk) page = onDesk(page, rand);
    page.texts = t.texts;
    return page;
  }

  /** A full-size JPEG of a page and every word with its text, for the demo's samples. */
  window.renderPage = (name, { desk = false, seed = 7, maxSide = 1400, quality = 0.8 } = {}) => {
    const page = render(name, desk, seed);
    const scale = Math.min(1, maxSide / Math.max(page.width, page.height));
    const c = document.createElement('canvas');
    c.width = Math.round(page.width * scale);
    c.height = Math.round(page.height * scale);
    c.getContext('2d').drawImage(page.canvas, 0, 0, c.width, c.height);
    return {
      jpeg: c.toDataURL('image/jpeg', quality).split(',')[1],
      width: c.width,
      height: c.height,
      // Corners relative to the page, 0 to 1.
      words: page.words.map((q, i) => ({ text: page.texts[i], quad: q.map((v, k) => (k % 2 ? v / page.height : v / page.width)) })),
    };
  };

  window.drawPage = (name, { desk = false, seed = 7 } = {}) => {
    const page = render(name, desk, seed);
    // Scale down like the component does before detection.
    const scale = Math.min(1, MAX_SIDE / Math.max(page.width, page.height));
    const w = Math.round(page.width * scale),
      h = Math.round(page.height * scale);
    const small = document.createElement('canvas');
    small.width = w;
    small.height = h;
    const sctx = small.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(page.canvas, 0, 0, w, h);
    window.lastPage = small;
    const rgba = sctx.getImageData(0, 0, w, h).data;
    return {
      width: w,
      height: h,
      rgba: toBase64(new Uint8Array(rgba.buffer)),
      words: page.words.map((q) => q.map((v, i) => (i % 2 ? (v * h) / page.height : (v * w) / page.width))),
    };
  };

  /** Draws found boxes (red) and expected boxes (blue) over the last page, for looking at failures. */
  window.overlay = (found, expected) => {
    const c = window.lastPage,
      ctx = c.getContext('2d');
    ctx.lineWidth = 1.5;
    const quad = (q, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      for (let k = 2; k < 8; k += 2) ctx.lineTo(q[k], q[k + 1]);
      ctx.closePath();
      ctx.stroke();
    };
    for (const q of expected) quad(q, 'rgba(0,90,255,0.6)');
    for (const q of found) quad(q, 'rgba(230,0,0,0.9)');
    return c.toDataURL('image/png').split(',')[1];
  };
})();
