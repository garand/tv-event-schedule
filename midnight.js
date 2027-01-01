// The midnight show. Loaded by index.html after the schedule.
//
// The numbers are solid clear glass, hanging in a dark, hazy hall. Colored lamps travel behind
// them, and until midnight the only light in the room is what comes through the numbers.
// More lamps join as time runs out, and each of the last ten numbers rearranges them.
// At midnight they all meet behind the "1", which opens the room: now the light is
// everywhere, and the new year stands in it, casting shadows and splitting the colors.
//
// Try it: open index.html#rehearse (20 seconds before midnight), or #rehearse=75 to
// see the schedule first and then the entrance.
(() => {
  "use strict";
  if (typeof NEW_YEAR_COUNTDOWN !== "undefined" && !NEW_YEAR_COUNTDOWN) return;

  const TAKEOVER_START = "11:59pm";   // when the countdown takes over the screen
  const SHOW_SECONDS = 120;           // how long the new year stays up after midnight
  const MAX_W = 1920, MAX_H = 1080;   // the canvas never gets bigger than this, even on a 4K TV

  const FONT = '"Avenir Next", Avenir, "Nunito Sans", "Segoe UI", Roboto, sans-serif';
  const phone = matchMedia("(max-width: 600px), (max-height: 500px) and (pointer: coarse)");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------- time

  const midnight = (() => {
    const now = new Date(Date.now() - SHOW_SECONDS * 1000);   // the next one, or the one on screen now
    return +new Date(now.getFullYear() + 1, 0, 1);
  })();
  const NEW_YEAR = String(new Date(midnight).getFullYear());
  const LEAD = (() => {
    const m = /^(\d+):(\d+)(?::(\d+))?\s*pm$/i.exec(TAKEOVER_START);
    const s = m ? (12 - (m[1] % 12)) * 3600 - m[2] * 60 - (m[3] || 0) : 0;
    return s > 0 ? s : 60;
  })();

  const PREPARE = 8;   // seconds before the takeover to get the graphics ready, out of sight

  let offset = 0;   // rehearsal only
  // Seconds relative to midnight. The real night always wins over a rehearsal.
  function clock() {
    const real = (Date.now() - midnight) / 1000;
    if (real >= -LEAD && real < SHOW_SECONDS) offset = 0;
    return real + offset / 1000;
  }
  function readHash() {
    const m = /^#rehearse(?:=(\d+))?$/.exec(location.hash);
    offset = !m ? 0 : midnight - Math.min(+(m[1] || 20), 3600) * 1000 - Date.now();
  }

  // ---------------------------------------------------------------- helpers

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (x) => (x = clamp(x), x * x * (3 - 2 * x));
  const mix = (a, b, k) => a + (b - a) * k;
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255))},${a})`;
  function random(seed) {   // repeatable, so a reload shows the same scene
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Color of the light at a number of seconds to go
  const LIGHT = [
    [0, "#ffd27a"], [1, "#ffc566"], [2, "#ffa04f"], [3, "#ff7d55"], [4, "#f7606a"], [5, "#e64f86"],
    [6, "#cf4ba4"], [7, "#b04fc2"], [8, "#9156d6"], [9, "#7560e2"], [10, "#6370ea"],
    [30, "#6f8df0"], [60, "#8fbdf0"],
  ].map(([s, c]) => [s, rgb(c)]);
  function lightColor(s) {
    for (let i = 1; i < LIGHT.length; i++) {
      const [a, ca] = LIGHT[i - 1], [b, cb] = LIGHT[i];
      if (s <= b) return ca.map((v, j) => mix(v, cb[j], clamp((s - a) / (b - a))));
    }
    return LIGHT[LIGHT.length - 1][1];
  }

  // ---------------------------------------------------------------- glyphs
  // All sizes are in "u": 1% of a 16:9 stage, with 0,0 at the center and y pointing up.

  const CELL_W = 512, CELL_H = 682, PAD = 26, CHARS = "0123456789:", GREETING = "Happy New Year";
  const ATLAS_W = 2048, ATLAS_H = 2432, STRIP_Y = 2060;   // the digits, then a strip for the greeting
  let glyphs;
  function makeGlyphs() {
    if (glyphs) return glyphs;
    const canvas = document.createElement("canvas");
    canvas.width = ATLAS_W; canvas.height = ATLAS_H;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const measure = (px) => {
      g.font = `700 ${px}px ${FONT}`;
      return [...CHARS].map((ch) => g.measureText(ch));
    };
    let m = measure(100);
    const wide = Math.max(...m.map((x) => x.actualBoundingBoxLeft + x.actualBoundingBoxRight));
    const tall = Math.max(...m.map((x) => x.actualBoundingBoxAscent + x.actualBoundingBoxDescent));
    const px = Math.floor(100 * Math.min((CELL_W - 2 * PAD) / wide, (CELL_H - 2 * PAD) / tall));
    m = measure(px);
    g.fillStyle = "#fff";
    const place = (x, y, w, h, l, base, size, box) => ({
      u0: x / ATLAS_W, u1: (x + w) / ATLAS_W, v0: y / ATLAS_H, v1: (y + h) / ATLAS_H, w: w / size, h: h / size,
      x0: (-PAD - l) / size, y0: (base - h) / size, px: size,
      left: -l / size, right: box.actualBoundingBoxRight / size, advance: box.width / size, height: box.actualBoundingBoxAscent / size,
    });
    const map = {};
    [...CHARS].forEach((ch, i) => {
      const cx = (i % 4) * CELL_W, cy = Math.floor(i / 4) * CELL_H, l = m[i].actualBoundingBoxLeft, base = CELL_H - PAD - 4;
      g.fillText(ch, cx + PAD + l, cy + base);
      map[ch] = place(cx, cy, CELL_W, CELL_H, l, base, px, m[i]);
      // A spot on the bright rim, to check that the figure is really on screen
      const row = (y) => g.getImageData(cx, cy + y, CELL_W, 1).data;
      let best = [0, 0, 0];
      for (const f of [0.3, 0.7]) {
        const y = Math.round(base - map[ch].height * px * f);
        for (let x = 0, run = 0, ink = row(y); x < CELL_W; x++) {
          run = ink[x * 4 + 3] > 230 ? run + 1 : 0;
          if (run > best[2]) best = [x - run / 2, y, run];
        }
        if (ch === "1" && f === 0.3) map.stem = [(best[0] - best[2] / 2 - PAD - l) / px, (best[0] + best[2] / 2 - PAD - l) / px];
      }
      map[ch].point = [(best[0] - best[2] / 2 - PAD - l) / px + 0.005, (base - best[1]) / px];
    });
    g.font = `700 100px ${FONT}`;
    g.letterSpacing = "-2px";
    let box = g.measureText(GREETING);
    const size = Math.floor(100 * Math.min((ATLAS_W - 2 * PAD) / (box.actualBoundingBoxLeft + box.actualBoundingBoxRight), (ATLAS_H - STRIP_Y - 2 * PAD) / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent)));
    g.font = `700 ${size}px ${FONT}`;
    g.letterSpacing = `${-0.02 * size}px`;
    box = g.measureText(GREETING);
    const h = ATLAS_H - STRIP_Y, base = Math.round(PAD + box.actualBoundingBoxAscent);
    g.fillText(GREETING, PAD + box.actualBoundingBoxLeft, STRIP_Y + base);
    map[GREETING] = place(0, STRIP_Y, ATLAS_W, h, box.actualBoundingBoxLeft, base, size, box);
    const digit = [..."0123456789"].map((c) => map[c]);
    glyphs = {
      canvas, map, tab: Math.max(...digit.map((d) => d.advance)), cap: map["0"].height,
      get relief() { return (this.cut ||= makeRelief(canvas)); },
    };
    return glyphs;
  }

  // For every point: which way is out, how far outside the figure it is, and how far inside.
  // Works at half size from the exact distance to the nearest edge.
  function makeRelief(atlas) {
    const w = ATLAS_W / 2, h = ATLAS_H / 2, c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(atlas, 0, 0, w, h);
    const src = g.getImageData(0, 0, w, h).data, FAR = 1e6;
    let d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = src[i * 4 + 3] > 127 ? FAR : 0;
    const n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
    const line = (start, step, len) => {
      let any = false;
      for (let q = 0; q < len; q++) { f[q] = d[start + q * step]; any ||= f[q] > 0; }
      if (!any) return;
      let k = 0;
      v[0] = 0; z[0] = -FAR; z[1] = FAR;
      for (let q = 1; q < len; q++) {
        let s;
        do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k])); } while (s <= z[k] && --k >= 0);
        k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[start + q * step] = (q - v[k]) ** 2 + f[v[k]]; }
    };
    const measure = () => {
      for (let y = 0; y < h; y++) line(y * w, 1, w);
      for (let x = 0; x < w; x++) line(x, w, h);
    };
    const inside = d;
    d = new Float32Array(w * h);   // first outward: how far each empty spot is from the figure
    for (let i = 0; i < d.length; i++) d[i] = inside[i] ? 0 : FAR;
    measure();
    const out = d;
    d = inside;                    // then inward, for the bevel
    measure();
    const data = new Uint8Array(w * h * 4);
    let e = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) {
      const ink = src[i * 4 + 3] / 255;
      d[i] = ink > 0.02 && ink < 0.98 ? ink - 0.5 : d[i] ? Math.sqrt(d[i]) - 0.5 : 0.5 - Math.sqrt(out[i]);
    }
    let edge;
    for (let round = 0; round < 6; round++) {   // soften, so curves stay smooth: a little at the edge, more inside
      for (const step of [1, w]) {
        for (let i = 2 * step; i < d.length - 2 * step; i++) e[i] = (d[i - 2 * step] + d[i - step] + d[i] + d[i + step] + d[i + 2 * step]) / 5;
        [d, e] = [e, d];
      }
      if (round === 1) edge = d.slice();
    }
    for (let i = 0; i < d.length; i++) d[i] = mix(edge[i], d[i], clamp((Math.abs(edge[i]) - 2) / 5) * (i < w * STRIP_Y / 2 ? 1 : 0));
    for (let i = w; i < d.length - w; i++) {
      data[i * 4] = 128 - 127 * clamp((d[i + 1] - d[i - 1]) / 2, -1, 1);
      data[i * 4 + 1] = 128 + 127 * clamp((d[i + w] - d[i - w]) / 2, -1, 1);
      data[i * 4 + 2] = Math.min(255, Math.max(0, -d[i]) * 255 / 32);
      data[i * 4 + 3] = Math.min(255, Math.max(0, d[i]) * 255 / 48);
    }
    for (let i = 0; i < w; i++) for (const k of [i, d.length - 1 - i]) { data[k * 4] = data[k * 4 + 1] = 128; data[k * 4 + 2] = 255; }
    return { w, h, data };
  }

  // Where each character sits, in em, centered on 0,0
  const layouts = {};
  function layout(text) {
    if (layouts[text]) return layouts[text];
    const { map, tab, cap } = makeGlyphs();
    const steady = text.length > 1 && +text !== 10 && text !== NEW_YEAR && text !== GREETING;   // digits keep their columns while they tick
    let x = 0;
    const chars = (text === GREETING ? [text] : [...text]).map((ch) => {
      const g = map[ch], w = steady && ch !== ":" ? tab : g.advance;
      const at = x + (w - g.advance) / 2;
      x += w - (text === "10" ? 0.09 : 0.025);
      return { ch, x: at };
    });
    const first = chars[0], last = chars[chars.length - 1];
    const l = steady ? 0 : first.x + map[first.ch].left;
    const r = steady ? x + 0.025 : last.x + map[last.ch].right;
    for (const c of chars) c.x -= (l + r) / 2;
    return (layouts[text] = { text, chars, width: r - l, y: -cap / 2 });
  }

  // ---------------------------------------------------------------- the script
  // Everything on screen is a function of t, so any moment can be drawn from scratch.

  const DIGIT_SIZE = 62;
  // Every figure is a solid block. Its sides run back toward one far point, and that point
  // drifts, as if the camera were moving, so the sides keep turning in and out of view.
  const DEPTH = 0.058;
  const BEVEL = 0.026;   // width of the cut edge, in em
  const farPoint = (t, still) => (still ? [16, -58] : [34 * Math.sin(t * 0.62), -58 + 9 * Math.sin(t * 0.43 + 1)]);
  function countText(s) {
    return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s);
  }
  function digitSize(s) {
    if (s <= 10) return DIGIT_SIZE;
    const size = s >= 60 ? 37 : mix(56, 48, (s - 11) / 48);
    return Math.min(size, 84 / layout(countText(s)).width);
  }
  const stemX = () => {
    const { map } = makeGlyphs();
    return (layout("1").chars[0].x + (map.stem[0] + map.stem[1]) / 2) * DIGIT_SIZE;
  };
  const blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k));

  // Four lamps hang behind the figures. Each is [x, y]; these are their moves.
  const EARLY = ["#8fbdf0", "#7d62f2", "#38c4dc", "#ef5fa6"].map(rgb);
  const wander = (i, phase, rise) => {
    const w = [1, -0.83, 1.21, -1.07][i], o = [0.4, 2.2, 4.1, 5.5][i];
    return [31 * Math.sin(phase * w + o), 10 * Math.sin(phase * 0.73 * w + o * 1.7) - rise];
  };
  // One arrangement per number for the last ten, still turning through its second
  const ring = (i, n, q) => {
    const a = n * 2.4 + i * Math.PI / 2 + (n % 2 ? 1.15 : -1.15) * q, wide = i % 2 ? 0.62 : 1;
    return [31 * wide * Math.cos(a), 16 * wide * Math.sin(a)];
  };
  // Arrangements for the new year. The show moves from one to the next.
  const FORMS = [
    (i, t) => [35 * Math.cos(t * 0.55 + i * 1.571), 5 + 14 * Math.sin(t * 0.55 + i * 1.571)],
    (i, t) => [(i - 1.5) * 21 + 17 * Math.sin(t * 0.62), 5 + 11 * Math.sin(t * 0.77 + i * 1.9)],
    (i, t) => [(i - 1.5) * 23 + 12 * Math.sin(t * 0.7 + i), -19 + 5 * Math.sin(t * 0.9 + i * 2)],
    (i, t) => [(i % 2 ? -39 : 39) * Math.cos(t * 0.58 + (i >> 1) * 1.571), (i > 1 ? -5 : 13) + 8 * Math.sin(t * 0.83 + i)],
    (i, t) => [13 * Math.cos(t * 0.9 + i * 1.571) + 26 * Math.sin(t * 0.37), 6 + 9 * Math.sin(t * 0.9 + i * 1.571)],
  ];
  const FORM_ORDER = [0, 3, 2, 4, 1, 3, 0, 2, 1, 4, 3, 2, 0, 1, 4, 2];
  const PALETTES = [
    ["#ffc35a", "#ff6a4d", "#f0438c", "#9a55f0"], ["#ffb347", "#ff4f7b", "#27b8cf", "#ffd98a"],
    ["#ff8a3d", "#e63d9a", "#6a5cf5", "#ffcf6b"], ["#ffd070", "#1fb5a8", "#ff5f6d", "#b04ee0"],
    ["#ff9d4a", "#4b7bf5", "#ff5a94", "#ffc861"], ["#f7567c", "#ffb03a", "#8e5bf2", "#2fb6d8"],
  ].map((p) => p.map(rgb));
  // Step through a list, easing from one entry to the next
  const cue = (t, every, ease) => {
    const k = Math.floor(t / every);
    return [Math.max(0, k - 1), k, k ? smooth((t - k * every) / ease) : 1];
  };

  // Six searchlights: [x, y, angle from straight up, brightness]
  const BEAM_AT = [[-41, -33], [-15, -33], [15, -33], [41, -33], [-47, 33], [47, 33]];
  const beamMoves = [
    (j, t) => (j < 4 ? (j - 1.5) * (0.12 + 0.3 * Math.sin(t * 0.8)) : (j === 4 ? -1 : 1) * (2.45 + 0.35 * Math.sin(t * 0.7))),
    (j, t) => (j < 4 ? 0.62 * Math.sin(t * 0.95 + j * 0.8) : (j === 4 ? -1 : 1) * (2.4 + 0.45 * Math.sin(t * 0.8 + j))),
    (j, t) => (j < 4 ? 0.7 * Math.sin(t * 0.75) : (j === 4 ? -1 : 1) * (2.3 + 0.4 * Math.cos(t * 0.75))),
    (j, t) => (j < 4 ? (j < 2 ? 1 : -1) * (0.3 + 0.34 * Math.sin(t * 0.85 + (j % 3) * 0.9)) : (j === 4 ? -1 : 1) * (2.55 + 0.4 * Math.sin(t * 0.6))),
  ];

  const FRONT_AT = 0.12;
  // How far the light has opened out on either side of the 1
  const front = (t) => (t > 1.7 ? 999 : 78 * Math.pow(clamp((t - FRONT_AT) / 1.15, 0, 2), 1.45));

  function scene(t) {
    const still = calm.matches;
    const r = Math.max(0, -t), s = Math.ceil(r), p = s - r;   // p: how far into this second
    const S = { t, still, s, p, figures: [], echo: null, year: null, greeting: 0, lamps: [], beams: [], ring: 2, sheet: 0, open: 0, front: 0 };

    if (t < 0) {
      const big = s <= 10, text = countText(s), before = countText(s + 1);
      const beat = still ? 0 : Math.exp(-p * (big ? 3.2 : 4.5));
      const since = LEAD - r, words = smooth((since - 1.1) / 1.1);   // night falls first, then the figures come up
      const figure = (txt, n, scale, only) => {
        const L = layout(txt);
        return { L, size: digitSize(n) * scale * (still ? 1 : 1 - 0.08 * Math.pow(1 - clamp((since - 0.8) / 2.6), 3)), y: 2.4, alpha: L.chars.map((c, i) => words * only(i)) };
      };
      // The new figure is up at once, on top of the old one, which goes a moment later.
      if (big) {
        const slam = still ? 1 : 1 + 0.14 * Math.exp(-p * 13) + 0.03 * p;
        const into = smooth(0.3 + p / (still ? 0.3 : 0.06)), out = 1 - smooth(p / (still ? 0.25 : 0.12));
        if (out > 0) S.figures.push(figure(before, s + 1, still ? 1 : 1.03 + p * 0.6, () => out));
        S.figures.push(figure(text, s, slam, () => into));
        // The old number leaves as a shell of light, growing past the room
        if (!still && p < 0.8) S.echo = figure(before, s + 1, 1.1 + 1.6 * p * (1 + p), () => 0.65 * smooth(p / 0.12) * (1 - smooth(p / 0.75)));
      } else {
        const same = (i) => text.length === before.length && s !== 59 && text[i] === before[i];
        const into = smooth(0.2 + p / 0.2), out = 1 - smooth((p - 0.03) / 0.22);
        if (out > 0) S.figures.push(figure(before, s + 1, 1, (i) => (same(i) ? 0 : out)));
        S.figures.push(figure(text, s, 1, (i) => (same(i) ? 1 : into)));
      }

      // One lamp to begin with, then another every twelve seconds, all gathering speed
      const phase = still ? 9 : 0.62 * since + 0.0062 * since * since;
      const rise = still ? 0 : 34 * Math.pow(1 - clamp((since - 0.8) / 5), 3);   // the first comes up from below
      const near = clamp((60 - r) / 50), last = clamp((10 - r) / 10), warm = smooth((10.6 - r) / 1.2);
      const hue = s > 10 ? r : s + 1 - smooth(p / 0.3), k = smooth(p / 0.42);
      const late = [hue, hue + 2.6, Math.max(0, hue - 2), hue + 4.5].map(lightColor);
      for (let i = 0; i < 4; i++) {
        let at = wander(i, phase, i ? 0 : rise);
        if (big && !still) at = blend(s === 10 ? at : ring(i, s + 1, 1 + p), ring(i, s, p), k);
        if (s === 1 && !still) at = blend(at, [stemX(), at[1] * 0.4], smooth(p / 0.8));   // everything gathers behind the 1
        const lit = still ? 1 : smooth((since - i * 11) / 3);
        S.lamps.push({ at, tint: blend(EARLY[i], late[i], warm), power: lit * (mix(0.85, 1, near) + last * 0.25 + beat * (big ? 0.6 : 0.12 * near)) });
      }
      // Searchlights join for the second half, and snap to a new spread with each of the last ten
      for (let j = 0; j < 6; j++) {
        const move = (n, time) => beamMoves[n % 4](j, time);
        const angle = still ? move(0, 1) : big ? mix(s === 10 ? move(1, phase) : move(s + 1, t * 1.3 + (s + 1) * 2), move(s, t * 1.3 + s * 2), k) : move(1, phase);
        const lit = smooth((since - 22 - j * 4) / 3) * (big ? 0.62 + beat * 0.5 : 0.4) * (s === 1 ? 1 - smooth(p / 0.8) : 1);
        S.beams.push({ at: BEAM_AT[j], angle, power: lit, tint: S.lamps[j % 4].tint });
      }
      S.reach = mix(0.7, 0.82, near) + last * 0.08 + (big ? beat * 0.05 : 0);
      S.ring = big && !still ? p : 2;
      S.fade = smooth(since / 1.15);
      return S;
    }

    // Midnight. The 1 becomes a line of light, and the line opens the whole room.
    const words = 1 - smooth((t - SHOW_SECONDS + 5) / 1.8);   // the words go first, then the light
    const x0 = stemX(), T = still ? 6 : t;
    S.sheet = still ? 0 : smooth(t / 0.1) * (1 - smooth((t - 1.05) / 0.5));
    S.front = still ? 999 : front(t);
    S.open = still ? smooth(t / 1.6) : smooth(t / 0.5);
    S.reach = 0.93;
    const one = 1 - smooth(t / (still ? 0.6 : 0.24));
    if (one > 0) S.figures.push({ L: layout("1"), size: DIGIT_SIZE * (still ? 1 : 1.03), y: 2.4, alpha: [one] });
    const [f0, f1, fk] = cue(T, 8.7, 2.8), [c0, c1, ck] = cue(t, 11.3, still ? 8 : 4);
    const swell = still ? 0 : Math.pow(0.5 + 0.5 * Math.sin(t * 0.71 - 1), 3);   // a slow surge every nine seconds or so
    const leave = 1 - 0.75 * smooth((t - SHOW_SECONDS + 5) / 4);
    for (let i = 0; i < 4; i++) {
      const form = (k) => FORMS[FORM_ORDER[k % FORM_ORDER.length]](i, T + Math.floor(k / 5) * 1.7);
      const at = blend([x0, 0], blend(form(f0), form(f1), fk), still ? 1 : smooth(t / 1.5));
      const tint = blend(PALETTES[c0 % 6][i], PALETTES[c1 % 6][i], ck);
      S.lamps.push({ at, tint: blend([1, 0.6, 0.26], tint, smooth((t - 0.1) / 0.7)), power: leave * (still ? 0.75 : 0.74 + 0.75 * Math.exp(-t * 1.2) + 0.25 * swell + 0.48 * Math.sin(t * (0.61 + i * 0.07) + i * 1.75)) });   // the lamps take turns leading
    }
    const [b0, b1, bk] = cue(T + 4, 7.9, 2.2);
    for (let j = 0; j < 6; j++) {
      const angle = mix(beamMoves[(b0 * 3) % 4](j, T), beamMoves[(b1 * 3) % 4](j, T), bk);
      S.beams.push({ at: BEAM_AT[j], angle, power: leave * smooth((t - 0.5) / 1.2) * (0.62 + 0.4 * swell), tint: S.lamps[(j + 1) % 4].tint });
    }
    const year = layout(NEW_YEAR);
    S.year = { L: year, size: 84 / year.width * (still ? 1 : 1 + 0.1 * Math.exp(-t * 1.7)), y: 7.6, alpha: [...NEW_YEAR].map(() => words) };
    // Every so often the year gives off a shell of light, like the last ten numbers did
    const every = 7.3, long = 2.6, since = (t + 0.9 + 1.6 * Math.sin(t * 0.045)) % every;
    if (!still && t > 0.9 && since < long && t < SHOW_SECONDS - 8) {
      const q = since / long;
      S.echo = { ...S.year, size: S.year.size * (1.02 + 1.1 * q * (0.7 + q)), y: S.year.y * (1 - q * 0.5), alpha: S.year.alpha.map(() => 0.44 * smooth(q * 4) * Math.pow(1 - q, 1.3)) };
    }
    S.greeting = words * smooth((t - (still ? 1.6 : 0.95)) / 0.7);
    S.fade = 1 - smooth((t - SHOW_SECONDS + 2.8) / 2.8);
    return S;
  }

  // ---------------------------------------------------------------- WebGL

  const HEAD = `
    precision highp float;
    uniform vec2 uHalf; uniform float uT; uniform sampler2D uNoise; varying vec2 vP;
    uniform vec4 uLamp[4]; uniform vec3 uTint[4];
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      return texture2D(uNoise, (i + f * f * (3. - 2. * f) + .5) / 256.).r;
    }
    float dither() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }
    vec2 screen(vec2 p) { return p / uHalf * .5 + .5; }
    // A lamp seen from p: bright near it, and broken into shafts that turn
    float shine(vec4 lamp, vec2 p) {
      vec2 d = p - lamp.xy; float far = length(d);
      vec2 way = d / max(far, .01);
      float turn = lamp.w, c = cos(turn), s = sin(turn);
      way = vec2(way.x * c - way.y * s, way.x * s + way.y * c);
      float shafts = noise(way * 3.1 + 20. + lamp.w * 7.) * .6 + noise(way * 7.3 + 60.) * .4;
      float cut = mix(.4, .05 + 1.2 * smoothstep(.40, .76, shafts), smoothstep(1., 26., far));   // even up close, streaks further out
      return lamp.z * cut * exp(-far * .030);
    }`;

  const VERT_FULL = `
    attribute vec2 aPos; uniform vec2 uHalf; varying vec2 vP;
    void main() { vP = aPos * uHalf; gl_Position = vec4(aPos, 0., 1.); }`;

  // How much of each lamp reaches this spot: one channel per lamp
  const FRAG_SHINE = HEAD + `
    uniform float uOpen;
    void main() { gl_FragColor = uOpen * .05 * vec4(shine(uLamp[0], vP), shine(uLamp[1], vP), shine(uLamp[2], vP), shine(uLamp[3], vP)); }`;

  // Smears each lamp's light away from it. Three passes of 8 samples act like 512,
  // as long as the steps shrink by the same ratio from pass to pass.
  const FRAG_RAYS = HEAD + `
    uniform sampler2D uTex; uniform float uStep, uDecay;
    void main() {
      vec2 at = screen(vP), a = screen(uLamp[0].xy), b = screen(uLamp[1].xy), c = screen(uLamp[2].xy), d = screen(uLamp[3].xy);
      vec4 sum = vec4(0.); float weight = 0., w = 1., k = 1.;
      for (int i = 0; i < 8; i++) {
        sum += w * vec4(texture2D(uTex, a + (at - a) * k).r, texture2D(uTex, b + (at - b) * k).g,
                        texture2D(uTex, c + (at - c) * k).b, texture2D(uTex, d + (at - d) * k).a);
        weight += w; w *= uDecay; k *= uStep;
      }
      gl_FragColor = sum / weight + dither();
    }`;

  // The lit haze behind the figures
  const FRAG_HAZE = HEAD + `
    uniform sampler2D uRays; uniform float uOpen, uRing, uSheet, uFront, uStem; uniform vec4 uBeam[6]; uniform vec3 uBeamTint[6];
    // A lamp's beam with its colors fanned out around the lamp, as a prism would
    vec3 fan(vec2 lamp, vec4 pick) {
      vec2 d = vP - lamp, turn = vec2(-d.y, d.x) * mix(.024, .055, uOpen);
      return vec3(dot(texture2D(uRays, screen(vP - turn)), pick), dot(texture2D(uRays, screen(vP)), pick), dot(texture2D(uRays, screen(vP + turn)), pick));
    }
    void main() {
      float smoke = .45 + .75 * noise(vP * .055 + vec2(uT * .32, uT * .12)) + .4 * noise(vP * .14 - vec2(uT * .38, uT * .2));
      float d = length(vP * vec2(.8, 1.)), side = abs(vP.x - uStem);
      float open = uOpen * smoothstep(uFront + 1., uFront - 14., side);
      vec3 c = mix(vec3(.030, .036, .105), vec3(.007, .009, .034), smoothstep(4., 58., d));
      c = mix(c, mix(vec3(.060, .014, .085), vec3(.012, .006, .040), smoothstep(8., 62., d)), open);
      vec3 light = vec3(0.), pool = vec3(0.);
      for (int i = 0; i < 4; i++) {
        vec3 r = fan(uLamp[i].xy, i == 0 ? vec4(1., 0., 0., 0.) : i == 1 ? vec4(0., 1., 0., 0.) : i == 2 ? vec4(0., 0., 1., 0.) : vec4(0., 0., 0., 1.));
        r = mix(r, r * r * 1.5 / (.55 + r), uOpen);   // darker gaps between beams
        float far = length(vP - uLamp[i].xy);
        vec3 deep = uTint[i] * uTint[i];
        light += mix(deep * 1.1, uTint[i], clamp(r * 1.1, 0., 1.)) * r * mix(1.55, 2.5, uOpen) + vec3(1., .9, .75) * pow(min(r, vec3(1.4)), vec3(4.)) * mix(.35, .16, uOpen);
        light += deep * shine(uLamp[i], vP) * .10 * (1. - uOpen);
        pool += uTint[i] * uLamp[i].z * exp(-far * .085);
      }
      c += light * smoke * mix(1., mix(.3, 1., open), uOpen) + pool * pool * .09 * smoke;
      for (int j = 0; j < 6; j++) {
        vec2 q = vP - uBeam[j].xy, way = vec2(sin(uBeam[j].z), cos(uBeam[j].z));
        float along = dot(q, way), wide = 1.1 + max(along, 0.) * .055, off = dot(q, vec2(way.y, -way.x)) / wide;
        float body = exp(-off * off * 1.6) * .55 + exp(-off * off * 14.) * .45;
        c += uBeamTint[j] * uBeam[j].w * body * step(0., along) * (.25 + 1.1 * exp(-along * .028)) * smoke * mix(.5, 1.35, uOpen);
      }
      float at = uRing * 95.;
      c += mix(uTint[0], uTint[1], .5) * .5 * (1. - uRing) * step(uRing, 1.) * smoothstep(8., 0., abs(length(vP) - at));
      if (uSheet > 0.) {
        vec3 edge = vec3(side - uFront - 1.5, side - uFront, side - uFront + 1.5) / (1.5 + uFront * .045);
        c += uSheet * (vec3(1.5, 1.25, 1.1) * exp(-edge * edge) + vec3(1., .72, .38) * exp(-side * .11) * .5);
      }
      c = 1. - exp(-c * 1.15);
      gl_FragColor = vec4(sqrt(c) + dither(), 1.);
    }`;

  const FRAG_SHOW = HEAD + `
    uniform sampler2D uTex;
    void main() { vec3 c = texture2D(uTex, screen(vP)).rgb; gl_FragColor = vec4(c * c + dither(), 1.); }`;

  const VERT_FIGURE = `
    attribute vec4 aQuad; attribute float aAlpha; uniform vec2 uHalf; varying vec2 vP, vUv; varying float vAlpha;
    void main() { vP = aQuad.xy; vUv = aQuad.zw; vAlpha = aAlpha; gl_Position = vec4(aQuad.xy / uHalf, 0., 1.); }`;
  // The light that figures let through, block, or give off as a shell
  const FRAG_FIGURE = HEAD + `
    varying vec2 vUv; varying float vAlpha;
    uniform sampler2D uAtlas, uRelief; uniform float uSharp, uMode, uFront, uStem, uEm;
    void main() {
      float a = clamp((texture2D(uAtlas, vUv).a - .5) * uSharp + .5, 0., 1.) * vAlpha;
      a *= smoothstep(uFront, uFront - 3., abs(vP.x - uStem));
      if (uMode > 1.5 && uMode < 2.5) { gl_FragColor = vec4(0., 0., 0., a * .93); return; }   // light blocked
      float d = texture2D(uRelief, vUv).a * 48. / uEm;   // how far inside the edge, in em
      if (uMode < 1.5) {   // light let through, for the rays: the glass gathers it toward the edges
        gl_FragColor = a * (.25 + vec4(shine(uLamp[0], vP), shine(uLamp[1], vP), shine(uLamp[2], vP), shine(uLamp[3], vP))) * (.62 + 1.1 * smoothstep(.045, .0, d));
        return;
      }
      float x = clamp(d / ${BEVEL}, 0., 1.), tilt = 1. - x * x * x;
      gl_FragColor = vec4(mix(uTint[0], uTint[1], .5 + .5 * sin(vP.x * .1)) * a * (.05 + .45 * pow(tilt, 6.)), 0.);
    }`;

  // The figures: solid clear glass. Each spot follows one line of sight into the block. It enters by the
  // face, the bevel or a side, bends, bounces off the inner walls, and leaves by the back, where it
  // picks up the lit haze. So the back edges, the walls and the beams all show through, out of place.
  const VERT_GLASS = `
    attribute vec4 aQuad; attribute float aAlpha; attribute vec4 aCell; uniform vec2 uHalf;
    varying vec2 vP, vUv; varying float vAlpha; varying vec4 vCell;
    void main() { vP = aQuad.xy; vUv = aQuad.zw; vAlpha = aAlpha; vCell = aCell; gl_Position = vec4(aQuad.xy / uHalf, 0., 1.); }`;
  const FRAG_GLASS = HEAD + `
    varying vec2 vUv; varying float vAlpha; varying vec4 vCell;
    uniform sampler2D uAtlas, uRelief, uHaze; uniform vec2 uFar, uPerUnit, uSize;
    uniform float uDepth, uFront, uStem, uSharp, uEm, uThick, uUnit, uOpen, uSolid;
    // At a point on the figure's plane: which way is out, and how far inside the edge (relief pixels)
    vec3 look(vec2 q) {
      vec2 uv = vUv + (q - vP) * uPerUnit, held = clamp(uv, vCell.xy, vCell.zw);
      vec4 r = texture2D(uRelief, held);
      return vec3(r.rg * 2. - 1., r.a * 48. - r.b * 32. - length((uv - held) * uSize));
    }
    float bevel(float d) { float x = clamp(d / (${BEVEL} * uEm), 0., 1.); return 1. - x * x * x; }
    vec3 haze(vec2 p) { vec3 c = texture2D(uHaze, screen(p)).rgb; return c * c; }
    // The color of all the lamps' light on a surface inside the glass
    vec3 glow(vec3 at, vec3 n) {
      vec3 c = vec3(0.);
      for (int i = 0; i < 4; i++) {
        vec3 l = vec3(uLamp[i].xy, -9.) - at; float d = length(l), f = .5 + .5 * dot(n, l / d);
        c += uTint[i] * uTint[i] * uLamp[i].z * (.10 + 1.5 * f * f * f * f) / (1. + d * d * .0030);
      }
      return c;
    }
    void main() {
      vec2 held = clamp(vUv, vCell.xy, vCell.zw);
      float cover = held == vUv ? clamp((texture2D(uAtlas, vUv).a - .5) * uSharp + .5, 0., 1.) : 0.;
      vec2 toBack = (vP - uFar * uDepth) / (1. - uDepth) - vP;   // where a straight line of sight drifts to
      float px = uPerUnit.x * uSize.x, run = max(length(toBack) * px, .01), k = 0., a = cover;
      vec2 q = vP; vec3 e = look(q); bool face = cover > .1;
      if (cover < .99) {   // not the face: stride back until the line of sight meets a side
        float least = 99.;
        for (int i = 0; i < 24; i++) {
          least = min(least, -e.z);
          if (e.z > -.12 || k >= 1.) break;
          k = min(1., k + max(-e.z, .25) * .9 / run);
          q = vP + toBack * k; e = look(q);
        }
        a = max(cover, smoothstep(.62, .12, least));
        if (face) { k = 0.; q = vP; e = look(q); }
      }
      a *= vAlpha * smoothstep(uFront, uFront - 3., abs(vP.x - uStem));
      if (a < .004) discard;

      vec2 out2 = e.xy / max(length(e.xy), .3);
      float tilt = face ? bevel(e.z) : 1., entry = k;
      vec2 slope = out2 * tilt;
      vec2 v = toBack * .62 - slope * uThick * (face ? .62 : .8);   // bent on the way in
      vec3 inner = vec3(0.); float keep = 1., crease = 0., go;
      for (int i = 0; i < 20; i++) {
        if (k >= 1.) break;
        go = min(1. - k, max(e.z * .9, 1.1) / max(length(v) * px, .5));
        k += go; q += v * go; e = look(q);
        if (e.z < .5) {   // an inner wall: catch its light and bounce
          vec2 n = e.xy / max(length(e.xy), .3); float into = dot(v, n);
          if (into > 0.) {
            float over = min((.5 - e.z) / (max(into, .15 * length(v)) * px), go); q -= v * over; k -= over;   // exactly at the wall
            vec3 lit = glow(vec3(q, -k * uThick), vec3(-n, .25));
            inner += keep * lit * (1.25 - .55 * k);
            crease += keep * smoothstep(.12, .0, abs(k - .97));
            v -= 2. * into * n; keep *= .62;
          }
        }
      }
      // Out through the back, whose own bevel bends it again
      float deep = max(e.z, 0.) / (.105 * uEm), clear = smoothstep(.35, .85, length(e.xy));
      float backTilt = bevel(max(e.z, 0.)); vec2 n2 = e.xy / max(length(e.xy), .3);
      vec2 p = q * (1. - uDepth) + uFar * uDepth, bend = v * 1.5 + n2 * uUnit * (.09 * backTilt - .20 * deep);   // each stroke is a lens, too
      vec3 through = vec3(haze(p + bend * .72).r, haze(p + bend).g, haze(p + bend * 1.34).b);

      // Each lamp's light gathers into bright curves inside the walls, split by color, that slide as it moves
      vec3 pool = vec3(0.), glint = vec3(0.), wash = vec3(0.);
      vec3 nf = normalize(vec3(slope * 1.25, 1.));
      for (int i = 0; i < 4; i++) {
        vec2 l2 = uLamp[i].xy - p; float far = length(l2), near = uLamp[i].z * 1.5 / (1. + far * far * .0016);
        float facing = dot(n2, l2 / max(far, 4.));
        vec3 at = (deep - (.62 - .50 * facing) - vec3(-.055, 0., .055)) / (.045 + .05 * (1. - facing));
        pool += mix(uTint[i], vec3(1.), .35) * exp(-at * at) * smoothstep(-.35, .9, facing) * near * clear;
        wash += uTint[i] * near;
        vec3 l = normalize(vec3(uLamp[i].xy - vP, 13.));
        glint += mix(uTint[i], vec3(1.), .7) * pow(max(dot(nf, normalize(l + vec3(0., 0., 1.))), 0.), 90.) * near;
      }
      vec3 hue = (wash + .05) / (max(wash.r, max(wash.g, wash.b)) + .05);
      float sweep = vP.x + vP.y * .55 + slope.x * 9.;   // one long highlight that keeps crossing the faces
      float streak = (mod(sweep - uT * 27., 150.) - 75.) / 5.5; streak = exp(-streak * streak);

      vec3 c = through * (.25 + 1.05 * keep) + inner * .95;
      c = max(mix(vec3(dot(c, vec3(.33))), c, 1.7), 0.); c *= c / (c + .45) * 1.75;   // deep colors, clear darks
      c += hue * hue * .07;// the glass itself holds a little light
      c += pool * 1.05 * (.45 + .55 * keep);
      c += mix(hue, vec3(1.), .35) * backTilt * (.05 + .26 * keep) + crease * hue * .45;   // the back edge, seen through the front
      if (face) {
        c = mix(c * (1. + 1.6 * uSolid), mix(hue * hue, vec3(1.), .45) * 1.9, uSolid);                          // the face stands clear of the sides
        float lip = smoothstep(.0, .5, tilt), line = smoothstep(.76, .99, tilt), lit = 0.;
        for (int i = 0; i < 4; i++) { vec2 l = uLamp[i].xy - vP; float d = length(l); lit += max(dot(out2, l / max(d, 2.)), 0.) * uLamp[i].z / (1. + d * d * .0012); }
        c = mix(c, c * .55 + mix(hue, vec3(1.), .4) * .20, lip);
        c += mix(hue, vec3(1.), .5 + .4 * min(lit, 1.)) * line * (.80 + .8 * lit);   // the bright rim that draws the figure
        c += glint * mix(.12, 2., lip) + vec3(1., .97, .9) * streak * (.10 + .7 * tilt);
      } else {
        c = c * mix(.60, .34, entry) + glow(vec3(q, -entry * uThick), vec3(out2, .2)) * .17;
        c += mix(hue, vec3(1.), .4) * (smoothstep(.08, .0, entry) * .3 + smoothstep(.86, 1., entry) * .24);
      }
      c = 1. - exp(-c * 1.45);
      gl_FragColor = vec4((c + dither()) * a, a);
    }`;

  function glRenderer(canvas) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl || gl.isContextLost()) throw new Error("no webgl");
    const { canvas: atlas, map, relief } = makeGlyphs();

    function program(vs, fs) {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      ["aPos", "aQuad"].forEach((n) => gl.bindAttribLocation(p, 0, n));
      gl.bindAttribLocation(p, 1, "aAlpha");
      gl.bindAttribLocation(p, 2, "aCell");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error("shader: " + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join() + gl.getProgramInfoLog(p));
      }
      const at = {};
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const { name, type } = gl.getActiveUniform(p, i);
        const size = { [gl.FLOAT_VEC2]: "2fv", [gl.FLOAT_VEC3]: "3fv", [gl.FLOAT_VEC4]: "4fv", [gl.SAMPLER_2D]: "1i" }[type] || "1f";
        at[name.replace("[0]", "")] = [gl.getUniformLocation(p, name), "uniform" + size];
      }
      return { p, at };
    }
    const P = {
      shine: program(VERT_FULL, FRAG_SHINE), rays: program(VERT_FULL, FRAG_RAYS), haze: program(VERT_FULL, FRAG_HAZE),
      show: program(VERT_FULL, FRAG_SHOW), figure: program(VERT_FIGURE, FRAG_FIGURE), glass: program(VERT_GLASS, FRAG_GLASS),
    };

    function texture(unit, wrap, fill) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      fill();
      return tex;
    }
    const rnd = random(2027);
    const pixels = (w, h, data) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    texture(0, gl.REPEAT, () => pixels(256, 256, Uint8Array.from({ length: 256 * 256 * 4 }, () => rnd() * 256)));
    texture(1, gl.CLAMP_TO_EDGE, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas));
    texture(6, gl.CLAMP_TO_EDGE, () => pixels(relief.w, relief.h, relief.data));

    // Small targets for the soft light, each on its own texture unit
    const [T0, T1, T2, HAZE] = [2, 3, 4, 5].map((unit) => ({ unit, fb: gl.createFramebuffer(), tex: texture(unit, gl.CLAMP_TO_EDGE, () => {}) }));

    const full = gl.createBuffer(), quads = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, full);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.disable(gl.DEPTH_TEST);

    let W = 0, H = 0, u = 1, half = [50, 28.125], shared = {};

    function resize(w, h) {
      if (w === W && h === H) return;
      canvas.width = W = w; canvas.height = H = h;
      u = Math.min(W / 100, H / 56.25);
      half = [W / 2 / u, H / 2 / u];
      for (const T of [T0, T1, T2, HAZE]) {
        const k = Math.min(1, (T === HAZE ? 960 : 560) / W);
        T.w = Math.max(2, Math.round(W * k)); T.h = Math.max(2, Math.round(H * k));
        gl.activeTexture(gl.TEXTURE0 + T.unit);
        pixels(T.w, T.h, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.tex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error("framebuffer");
      }
    }

    function use(prog, values) {
      gl.useProgram(prog.p);
      const all = { ...shared, ...values };
      for (const name in all) if (prog.at[name]) gl[prog.at[name][1]](prog.at[name][0], all[name]);
    }
    function target(T) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.fb : null);
      gl.viewport(0, 0, T ? T.w : W, T ? T.h : H);
    }
    function fill() {
      gl.bindBuffer(gl.ARRAY_BUFFER, full);
      gl.enableVertexAttribArray(0);
      gl.disableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    const sharp = (F) => Math.max(1, F.size * u / map[F.L.chars[0].ch].px * 1.05);
    function drawFigure(F, values) {
      const { L, size, y, alpha } = F, data = [];
      L.chars.forEach((c, i) => {
        const g = map[c.ch], a = alpha[i];
        if (a <= 0) return;
        const x0 = (c.x + g.x0) * size, y0 = (L.y + g.y0) * size + y, x1 = x0 + g.w * size, y1 = y0 + g.h * size;
        data.push(x0, y0, g.u0, g.v1, a, x1, y0, g.u1, g.v1, a, x0, y1, g.u0, g.v0, a, x0, y1, g.u0, g.v0, a, x1, y0, g.u1, g.v1, a, x1, y1, g.u1, g.v0, a);
      });
      if (!data.length) return;
      use(P.figure, { uAtlas: 1, uRelief: 6, uSharp: sharp(F), uEm: map[L.chars[0].ch].px / 2, uFront: 999, ...values });
      gl.bindBuffer(gl.ARRAY_BUFFER, quads);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 5);
    }

    // A figure in solid glass, thickness and all
    function drawGlass(F, values, depth = DEPTH) {
      const { L, size, y, alpha } = F, [fx, fy] = shared.uFar, data = [];
      const chars = L.chars.map((c, i) => [c, alpha[i], Math.abs((c.x + map[c.ch].advance / 2) * size - fx)]);
      for (const [c, a] of chars.sort((p, q) => q[2] - p[2])) {   // the nearest to the far point covers the others
        if (a <= 0) continue;
        const g = map[c.ch], w = g.w * size, h = g.h * size, x0 = (c.x + g.x0) * size, y0 = (L.y + g.y0) * size + y;
        const u = (x) => g.u0 + (x - x0) / w * (g.u1 - g.u0), v = (q) => g.v1 + (q - y0) / h * (g.v0 - g.v1);
        const l = Math.min(x0, mix(x0, fx, depth)), r = Math.max(x0 + w, mix(x0 + w, fx, depth));
        const b = Math.min(y0, mix(y0, fy, depth)), top = Math.max(y0 + h, mix(y0 + h, fy, depth));
        for (const [px, py] of [[l, b], [r, b], [l, top], [l, top], [r, b], [r, top]]) data.push(px, py, u(px), v(py), a, g.u0, g.v0, g.u1, g.v1);
      }
      if (data.length) {
        const g = map[L.chars[0].ch];
        use(P.glass, {
          uAtlas: 1, uRelief: 6, uHaze: HAZE.unit, uSharp: sharp(F), uSize: [relief.w, relief.h], uEm: g.px / 2,
          uDepth: depth, uThick: size * 0.1, uUnit: size, uSolid: 0.035, uFront: 999,
          uPerUnit: [(g.u1 - g.u0) / (g.w * size), (g.v0 - g.v1) / (g.h * size)], ...values,
        });
        gl.bindBuffer(gl.ARRAY_BUFFER, quads);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        [[0, 4, 0], [1, 1, 16], [2, 4, 20]].forEach(([at, n, from]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 36, from); });
        gl.drawArrays(gl.TRIANGLES, 0, data.length / 9);
        gl.disableVertexAttribArray(2);
      }
    }

    function draw(S) {
      const { t, still } = S, time = still ? 40 : t + 100;
      shared = {
        uHalf: half, uT: time, uNoise: 0, uOpen: S.open, uStem: stemX(), uFar: farPoint(t, still),
        uLamp: S.lamps.flatMap((l, i) => [...l.at, l.power, i * 1.7 + time * [0.21, -0.17, 0.26, -0.23][i]]), uTint: S.lamps.flatMap((l) => l.tint),
        uBeam: S.beams.flatMap((b) => [...b.at, b.angle, b.power]), uBeamTint: S.beams.flatMap((b) => b.tint),
      };
      const words = S.greeting > 0 ? { L: layout(GREETING), size: 9.6, y: -18.2, alpha: [S.greeting] } : null;
      const lit = { uFront: S.front };

      // 1. The light: through the figures, and after midnight a little around them too
      target(T0);
      gl.disable(gl.BLEND);
      use(P.shine);
      fill();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
      if (S.year) drawFigure(S.year, { uMode: 2, ...lit });
      if (words) drawFigure(words, { uMode: 2 });
      gl.blendFunc(gl.ONE, gl.ONE);
      if (S.year) drawFigure(S.year, { uMode: 1, ...lit });
      if (words) drawFigure({ ...words, alpha: [S.greeting * 0.35] }, { uMode: 1 });
      for (const F of S.figures) drawFigure(F, { uMode: 1 });
      if (S.echo) drawFigure({ ...S.echo, alpha: S.echo.alpha.map((a) => a * 0.4) }, { uMode: 1 });

      // 2. Beams
      gl.disable(gl.BLEND);
      const ratio = Math.pow(1 - S.reach, 1 / 8), fall = mix(0.86, 0.92, S.open) * ratio;
      const pass = (from, to, k) => { target(to); use(P.rays, { uTex: from.unit, uStep: Math.pow(ratio, k), uDecay: Math.pow(fall, k) }); fill(); };
      pass(T0, T1, 1 / 64);
      pass(T1, T2, 1 / 8);
      pass(T2, T1, 1);

      // 3. The haze they light up, then the glass in front of it
      target(HAZE);
      use(P.haze, { uRays: T1.unit, uRing: S.ring, uSheet: S.sheet, ...lit });
      fill();
      target(null);
      use(P.show, { uTex: HAZE.unit });
      fill();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (S.echo) drawFigure(S.echo, { uMode: 3 });
      if (S.year) drawGlass(S.year, lit);
      if (words) drawGlass(words, { uSolid: 0.3 }, DEPTH * 0.45);
      for (const F of S.figures) drawGlass(F, {});
    }

    // Is there really a bright figure on screen? Call straight after draw().
    const pixel = new Uint8Array(4);
    function visible(F) {
      const c = F.L.chars[0], [x, y] = map[c.ch].point;
      const wx = (c.x + x) * F.size, wy = (F.L.y + y) * F.size + F.y;
      gl.readPixels(Math.round((wx / half[0] + 1) / 2 * W), Math.round((wy / half[1] + 1) / 2 * H), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return Math.max(pixel[0], pixel[1], pixel[2]) > 160;
    }
    function dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
    return { resize, draw, visible, dispose, name: "webgl", failed: () => gl.isContextLost() };
  }

  // ---------------------------------------------------------------- plain canvas, if WebGL is missing or breaks

  function canvasRenderer(canvas) {
    const g = canvas.getContext("2d");
    if (!g) throw new Error("no canvas");
    let lost = false;
    canvas.addEventListener("contextlost", () => { lost = true; });
    makeGlyphs();
    const soft = [0, 1].map(() => {
      const c = document.createElement("canvas");
      c.width = 320; c.height = 180;
      return c.getContext("2d");
    });
    let W = 0, H = 0, u = 1;
    function resize(w, h) {
      if (w === W && h === H) return;
      canvas.width = W = w; canvas.height = H = h;
      u = Math.min(W / 100, H / 56.25);
    }
    const stage = (c, w, h) => { const k = Math.min(w / 100, h / 56.25); c.setTransform(k, 0, 0, k, w / 2, h / 2); };
    function figure(c, F, paint, grow = 1, rim = 0) {
      c.font = `700 100px ${FONT}`;
      const k = F.size * grow / 100;
      F.L.chars.forEach((ch, i) => {
        c.save();
        c.globalAlpha *= F.alpha[i];
        c.translate(ch.x * F.size * grow, -(F.L.y * F.size * grow + F.y));
        c.scale(k, k);
        if (rim) { c.strokeStyle = paint; c.lineWidth = rim * 100; c.lineJoin = "round"; c.strokeText(ch.ch, 0, 0); }
        else { c.fillStyle = paint; c.fillText(ch.ch, 0, 0); }
        c.restore();
      });
    }
    // The figures' light, smeared away from one lamp
    function rays(lamp, list, power) {
      let [a, b] = soft;
      for (const c of soft) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.clearRect(0, 0, 320, 180); }
      stage(a, 320, 180);
      for (const F of list) figure(a, F, css(lamp.tint));
      const k = Math.min(320 / W, 180 / H) * u, x = 160 + lamp.at[0] * k, y = 90 - lamp.at[1] * k;
      for (const z of [1.03, 1.06, 1.12, 1.25, 1.55, 2.1]) {
        b.globalCompositeOperation = "copy";
        b.globalAlpha = 0.62;
        b.setTransform(1, 0, 0, 1, 0, 0);
        b.drawImage(a.canvas, 0, 0);
        b.globalCompositeOperation = "lighter";
        b.globalAlpha = 0.5;
        b.setTransform(z, 0, 0, z, x - x * z, y - y * z);
        b.drawImage(a.canvas, 0, 0);
        [a, b] = [b, a];
        a.setTransform(1, 0, 0, 1, 0, 0); b.setTransform(1, 0, 0, 1, 0, 0);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = clamp(power);
      g.drawImage(a.canvas, 0, 0, W, H);
      g.globalAlpha = 1;
      stage(g, W, H);
    }
    function draw(S) {
      const w = W / u / 2 + 1, h = H / u / 2 + 1, x0 = stemX();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      stage(g, W, H);
      g.fillStyle = css(blend([0.03, 0.04, 0.12], [0.15, 0.04, 0.18], S.open));
      g.fillRect(-w, -h, 2 * w, 2 * h);
      g.globalCompositeOperation = "lighter";
      for (const l of S.lamps) {
        const [x, y] = l.at, pool = g.createRadialGradient(x, -y, 0, x, -y, 46);
        const k = clamp(l.power * mix(0.16, 0.42, S.open));
        pool.addColorStop(0, css(l.tint, k)); pool.addColorStop(0.45, css(l.tint, k * 0.35)); pool.addColorStop(1, css(l.tint, 0));
        g.fillStyle = pool;
        g.fillRect(-w, -h, 2 * w, 2 * h);
      }
      for (const b of S.beams) if (b.power > 0.01) {
        g.save();
        g.translate(b.at[0], -b.at[1]);
        g.rotate(b.angle);
        const fade = g.createLinearGradient(0, 0, 0, -80);
        fade.addColorStop(0, css(b.tint, clamp(b.power * 0.5))); fade.addColorStop(1, css(b.tint, 0));
        g.fillStyle = fade;
        for (const wide of [1, 0.55]) { g.beginPath(); g.moveTo(-wide, 0); g.lineTo(-7 * wide, -80); g.lineTo(7 * wide, -80); g.lineTo(wide, 0); g.fill(); }
        g.restore();
      }
      const list = S.year ? [S.year] : S.figures;
      for (const l of S.lamps.slice(0, 3)) if (l.power > 0.01) rays(l, list, l.power * (S.year ? 0.2 * smooth(S.t) : 0.4));
      if (S.sheet > 0) {
        for (const side of [-1, 1]) {
          const x = x0 + side * Math.min(S.front, 200), band = g.createLinearGradient(x - 9, 0, x + 9, 0);
          band.addColorStop(0, "rgba(255,190,110,0)"); band.addColorStop(0.5, `rgba(255,236,200,${0.9 * S.sheet})`); band.addColorStop(1, "rgba(255,150,110,0)");
          g.fillStyle = band;
          g.fillRect(x - 9, -h, 18, 2 * h);
        }
      }
      g.globalCompositeOperation = "source-over";
      // Glass, simply: faint copies stepping back toward the far point, a clear body, and a bright rim
      const [fx, fy] = farPoint(S.t, S.still), body = blend(S.lamps[0].tint, S.lamps[1].tint, 0.5);
      const face = (F) => {
        for (let i = 8; i > 0; i--) {
          const z = DEPTH * i / 8;
          g.save();
          g.translate(fx * z, -fy * z);
          g.scale(1 - z, 1 - z);
          figure(g, F, css(blend(body, [0, 0, 0], 0.35), i === 8 ? 0.6 : 0.16));
          g.restore();
        }
        const wide = F.L.width * F.size / 2, tall = F.size * 0.36, fill = g.createLinearGradient(-wide, -tall, wide, tall);
        const at = 0.5 + 0.4 * Math.sin(S.still ? 1 : S.t * 0.9);   // a band of light that slides through
        for (const [k, white, a] of [[0, 0.35, 0.5], [at - 0.09, 0.45, 0.5], [at, 0.95, 0.85], [at + 0.09, 0.45, 0.5], [1, 0.35, 0.5]]) fill.addColorStop(k, css(blend(body, [1, 1, 1], white), a));
        figure(g, F, fill);
        figure(g, F, "#fffaf0", 1, 0.016);
      };
      if (S.year) {
        g.save();
        g.beginPath();
        g.rect(x0 - S.front, -h, 2 * S.front, 2 * h);
        g.clip();
        face(S.year);
        g.restore();
      }
      for (const F of S.figures) face(F);
    }
    return { resize, draw, visible: () => true, dispose() {}, name: "canvas", failed: () => lost || !!g.isContextLost?.() };
  }

  // ---------------------------------------------------------------- the takeover

  let root, canvas, plain, greeting, style, renderer, level, frameId, guard, lastFrame = 0, lastCheck = 0, misses = 0, wordsOnly = false;

  function mount() {
    style = document.createElement("style");
    style.textContent = `
      #midnight { position: fixed; inset: 0; z-index: 1000; overflow: hidden; background: #0c1638; color: #fff8e8;
        font-family: ${FONT}; font-weight: 700; text-align: center; --mu: min(1vw, 1.7778vh); }
      #midnight canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      #midnight div { position: absolute; left: 0; right: 0; top: 50%; white-space: nowrap; line-height: 1; opacity: 0; }
      #midnight .mn-plain { font-size: calc(30 * var(--mu)); letter-spacing: -.03em; margin-top: calc(-18 * var(--mu)); font-variant-numeric: tabular-nums lining-nums; }
      #midnight .mn-greeting { font-size: calc(9.4 * var(--mu)); letter-spacing: -.03em; margin-top: calc(14.6 * var(--mu)); }
      .mn-on #stage, .mn-on #sky { visibility: hidden; }`;
    root = document.createElement("section");
    root.id = "midnight";
    const text = (cls, words) => {
      const d = document.createElement("div");
      d.className = cls;
      d.textContent = words;
      root.append(d);
      return d;
    };
    plain = text("mn-plain", "");
    greeting = text("mn-greeting", GREETING);
    document.head.append(style);
    document.body.append(root);
    wordsOnly = broken > 2; level = wordsOnly ? 2 : 0;   // keeps failing? just show the words
    root.style.visibility = "hidden";
    quality = 1; slow.length = 0; settled = false; tried = null; misses = 0;
    lastFrame = lastCheck = 0;
    startRenderer();
    guard = setInterval(() => {   // if animation frames stop coming, keep the time right anyway
      if (!lastFrame || performance.now() - lastFrame > 900) frame();
    }, 500);
    frame();
  }

  function unmount() {
    cancelAnimationFrame(frameId);
    clearInterval(guard);
    try { renderer?.dispose(); } catch {}
    root?.remove();
    style?.remove();
    document.documentElement.classList.remove("mn-on");
    root = canvas = renderer = style = null;
  }

  // WebGL, then plain canvas, then just the words on a dark background
  function startRenderer() {
    renderer = null;
    while (level < 2 && !renderer) {
      canvas?.remove();
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      root.prepend(canvas);
      try {
        const make = level === 0 ? glRenderer : canvasRenderer, mine = canvas;
        if (level === 0) mine.addEventListener("webglcontextlost", () => { if (canvas === mine && root) stepDown("context lost"); });
        renderer = make(mine);
        fit();
        if (level === 0) {   // draw midnight once now, so nothing is being set up at midnight
          for (const t of [0.8, 5]) renderer.draw(scene(t));
          if (!renderer.visible(scene(5).year)) throw new Error("nothing drawn");
        }
      } catch (e) {
        console.warn("midnight: " + (e.message || e));
        renderer = null;
        level++;
      }
    }
    if (!renderer) { canvas?.remove(); canvas = null; }
  }
  function stepDown(why) {
    console.warn("midnight: falling back,", why);
    level++;
    startRenderer();
  }

  // Draw fewer pixels if frames run slow, unless that turns out not to help (a 30 Hz TV, say)
  let quality = 1, settled = false, tried = null;
  const slow = [];
  function fit() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), top = level === 0 ? 1 : 0.6667;
    const k = Math.min(devicePixelRatio || 1, MAX_W / w, MAX_H / h) * top * quality;
    renderer.resize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
  }
  function pace(ms) {
    if (settled || ms > 250) return;
    slow.push(ms);
    if (slow.length < 60) return;
    const typical = slow.sort((a, b) => a - b)[36];
    slow.length = 0;
    if (tried) {
      if (typical > tried * 0.88) { quality /= 0.75; settled = true; tried = null; return; }
      tried = null;
    }
    if (typical > 21 && quality > 0.45) { tried = typical; quality *= 0.75; }
  }

  function frame() {
    cancelAnimationFrame(frameId);
    if (!root) return;
    try {
      const t = clock();
      if (t < -LEAD - PREPARE || t >= SHOW_SECONDS || phone.matches) return finish();
      if (t < -LEAD) {   // ready, but it isn't time yet
        root.style.visibility = "hidden";
        document.documentElement.classList.remove("mn-on");
        lastFrame = 0;
        frameId = requestAnimationFrame(frame);
        return;
      }
      root.style.visibility = "";
      const at = performance.now();
      if (lastFrame) pace(at - lastFrame);
      lastFrame = at;

      // The words come first and need nothing but the clock.
      const s = Math.ceil(-t);
      const words = t < 0 ? countText(s) : NEW_YEAR;
      if (plain.textContent !== words) plain.textContent = words;
      let S = null;
      if (!wordsOnly) {
        try { S = scene(t); } catch (e) {
          console.warn("midnight: words only,", e);
          wordsOnly = true;
          renderer = null;
          canvas?.remove();
        }
      }
      if (renderer) {
        try {
          if (renderer.failed()) throw new Error("context lost");
          fit();
          renderer.draw(S);
          // Only look while a figure should be fully lit, not during the fades at either end.
          const F = t < 0 ? (t > 4 - LEAD ? S.figures[S.figures.length - 1] : null) : t > 4 && t < SHOW_SECONDS - 6 ? S.year : null;
          if (level === 0 && F && at - lastCheck > 4000 && (t > 0 || (S.p > 0.4 && S.p < 0.8))) {
            lastCheck = at;
            misses = renderer.visible(F) ? 0 : misses + 1;
            if (misses > 1) throw new Error("nothing drawn");
            if (misses) lastCheck = at - 3500;
          }
        } catch (e) {
          stepDown(e);
          while (renderer) {   // each failure steps down again, ending at plain words
            try { fit(); renderer.draw(S); break; } catch (again) { stepDown(again); }
          }
        }
      }
      plain.style.opacity = renderer ? 0 : 1;
      greeting.style.opacity = renderer?.name === "webgl" ? 0 : S ? S.greeting : +(t >= 0);   // WebGL draws its own, in glass
      greeting.style.transform = S && !S.still ? `translateY(${(1 - S.greeting) * 40}%)` : "";
      const fade = S ? S.fade : 1;
      root.style.opacity = fade;
      document.documentElement.classList.toggle("mn-on", fade === 1);
      frameId = requestAnimationFrame(frame);
    } catch (e) {   // never leave a broken screen: the schedule is right behind us
      console.warn("midnight: stopped,", e);
      stopped();
    }
  }

  // ---------------------------------------------------------------- waiting

  let waiting, broken = 0, retryAt = 0;
  function stopped() {   // show the schedule for a second, then try again
    broken++;
    retryAt = performance.now() + 1000;
    unmount();
    wait();
  }
  function finish() {
    unmount();
    broken = 0;
    if (offset && clock() >= SHOW_SECONDS) {   // rehearsal over: back to the real time, ready for the real thing
      offset = 0;
      try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    }
    wait();
  }
  function wait() {
    clearTimeout(waiting);
    if (root) return;
    const t = clock();
    if (t >= -LEAD - PREPARE && t < SHOW_SECONDS && !phone.matches && performance.now() >= retryAt) {
      try { mount(); } catch (e) { console.warn("midnight: stopped,", e); stopped(); }
      return;
    }
    // Keep checking even after the show, in case the computer's clock gets corrected
    waiting = setTimeout(wait, t >= SHOW_SECONDS ? 10000 : clamp((-LEAD - PREPARE - t) * 1000, broken ? 1000 : 20, 10000));
  }

  addEventListener("hashchange", () => { const was = offset; readHash(); if (offset !== was) { unmount(); broken = 0; wait(); } });
  document.addEventListener("visibilitychange", () => (root ? frame() : wait()));
  readHash();
  wait();
})();
