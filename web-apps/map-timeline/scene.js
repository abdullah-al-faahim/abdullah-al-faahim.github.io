/* Map timeline: one film. Given the look and the trips, draws the picture at any time t. The preview and the video use the same code. */
(() => {
  "use strict";
  const MT = (window.MT = window.MT || {}), M = MT.map;

  const night = { dark: "#02040a", ink: "#ffffff", scrim: "3 8 14", glow: true, label: "#f3f6f4", halo: "rgb(4 10 12 / .75)", shade: 1 };
  const day = { dark: "#3b3226", ink: "#1d1a16", glow: false, label: "#2c2721", halo: "rgb(255 255 255 / .8)", shade: 0.55 };
  const THEMES = {
    forest: { ...night, land: "#23452f", wood: "#183524", grass: "#2b5138", farm: "#2f5439", urban: "#365546", sand: "#6a6845", ice: "#a9c4c0", park: "#1d4a2d", water: "#0e3340", shore: "#5fb6b4", river: "#2b7079", road: "#8fae8c66", border: "#d9e6c2", high: "#a08a58", scrim: "4 14 10", noise: 0.5, palette: "rainbow" },
    violet: { ...night, land: "#22106b", wood: "#1c0c5a", grass: "#27147a", farm: "#251272", urban: "#301b8c", sand: "#3a2599", ice: "#8f7eff", park: "#1f1168", water: "#0b0524", shore: "#8f7eff", river: "#3d28a8", road: "#8f7eff55", border: "#c9c3f5", high: "#6b4aff", scrim: "8 3 28", noise: 0.35, palette: "neon" },
    midnight: { ...night, land: "#141b34", wood: "#111730", grass: "#17203c", farm: "#16203a", urban: "#1d2848", sand: "#2a3350", ice: "#5a6b95", park: "#13233a", water: "#070b1a", shore: "#3f6fb5", river: "#1d3a68", road: "#7f9be055", border: "#9db4ea", high: "#4b5f98", scrim: "3 6 18", noise: 0.3, palette: "ocean" },
    ember: { ...night, land: "#33150f", wood: "#28100c", grass: "#3a1a11", farm: "#3c1c12", urban: "#4a2316", sand: "#6b3a1c", ice: "#b98a6a", park: "#2c1510", water: "#140605", shore: "#d9743a", river: "#7a351c", road: "#ffb27a44", border: "#ffcf9e", high: "#c9702f", scrim: "18 5 3", noise: 0.6, palette: "sunset" },
    noir: { ...night, land: "#161616", wood: "#121212", grass: "#191919", farm: "#181818", urban: "#212121", sand: "#2a2a2a", ice: "#5a5a5a", park: "#141414", water: "#000000", shore: "#5d5d5d", river: "#333333", road: "#ffffff4d", border: "#cfcfcf", high: "#4d4d4d", scrim: "0 0 0", noise: 0.4, palette: "gold" },
    atlas: { ...day, land: "#eadcb9", wood: "#cfcf9f", grass: "#dcd9ac", farm: "#e6d8ae", urban: "#dcc39c", sand: "#f0dfae", ice: "#f7f2e4", park: "#cbd1a0", water: "#a8c5bd", shore: "#4f8580", river: "#7faaa3", road: "#8a5a3699", border: "#7c3f2a", high: "#a8763e", scrim: "244 233 205", noise: 0.6, palette: "ink" },
    pastel: { ...day, land: "#f6ebe0", wood: "#cfe3c6", grass: "#e0ecd2", farm: "#f1ead0", urban: "#efdcdc", sand: "#f8e6c4", ice: "#ffffff", park: "#c9e4c8", water: "#b9dcee", shore: "#7fb7d6", river: "#9fcbe2", road: "#e3a98f99", border: "#b98aa8", high: "#d8b48f", scrim: "255 248 242", noise: 0.25, palette: "candy", ink: "#33264a", label: "#4b3d63" },
    paper: { ...day, land: "#f7f7f8", wood: "#eef0ee", grass: "#f1f3f0", farm: "#f4f4f2", urban: "#ececef", sand: "#f3f0e8", ice: "#ffffff", park: "#e9efe8", water: "#d3dbe6", shore: "#93a4bd", river: "#bcc8d8", road: "#a9a9b699", border: "#6a6a75", high: "#c9c6c0", scrim: "255 255 255", noise: 0.12, palette: "brand", ink: "#151515", label: "#33333c" },
    blueprint: { ...night, land: "#164a9c", wood: "#144492", grass: "#1850a6", farm: "#1850a6", urban: "#2059b3", sand: "#2a64bd", ice: "#7fb0f0", park: "#154793", water: "#0d2f6b", shore: "#cfe3ff", river: "#5f94df", road: "#d9e8ff66", border: "#ffffff", high: "#5d92de", scrim: "8 28 66", noise: 0.2, palette: "chalk" },
    satellite: { ...night, sat: true, dim: 0, land: "#1a2a26", water: "#0b1a26", shore: "#0b1a26", river: "#0b1a26", road: "#ffffff40", border: "#ffffffb0", scrim: "2 8 14", palette: "rainbow" },
    satnight: { ...night, sat: true, dim: 0.55, land: "#0c1518", water: "#060d14", shore: "#060d14", river: "#060d14", road: "#ffd79a55", border: "#ffffffb0", scrim: "2 6 12", palette: "neon" },
  };

  const PALETTES = {
    rainbow: ["#ffd23f", "#ff4fa8", "#39d5ff", "#63f08a", "#6f86ff", "#ff9a3c", "#ff5252"],
    neon: ["#ff6ad5", "#8dfbff", "#c9a7ff", "#b6ff6e", "#ffe66d"],
    sunset: ["#ffd166", "#ff9b54", "#ff6b6b", "#f7a1c4", "#ffe3a3"],
    ocean: ["#6ee7ff", "#4fa3ff", "#7cf5cf", "#b3c7ff", "#ffffff"],
    gold: ["#ffcf5c", "#ffe9b0", "#e8a13a"],
    chalk: ["#ffffff", "#ffe57a", "#9ff0e0", "#ffb3c7"],
    candy: ["#e8508a", "#5b7be0", "#e58a2e", "#2f9e87", "#9a5bd0"],
    brand: ["#6b4aff", "#c026a3", "#0f7fd6", "#d9480f", "#15803d"],
    ink: ["#b3261e", "#1f4e79", "#2f6b3a", "#7a3e8e", "#a65a12"],
  };

  const pair = (title, num, text, scale = 1, weight = 700) => ({ title, num, text, scale, weight });
  const S = '"Sora"', SERIF = '"Instrument Serif"', TALL = '"Bebas Neue"', MONO = '"JetBrains Mono"', HAND = '"Caveat"';
  const FONTS = { classic: pair(SERIF, S, S, 1.18, 400), modern: pair(S, S, S, 0.92), elegant: pair(SERIF, SERIF, S, 1.2, 400), poster: pair(TALL, TALL, S, 1.25, 400), mono: pair(MONO, MONO, MONO, 0.84), hand: pair(HAND, HAND, S, 1.35) };
  const BN = '"Hind Siliguri", system-ui, sans-serif';
  const SIZES = { "9:16": [9, 16], "4:5": [4, 5], "1:1": [1, 1], "16:9": [16, 9] };
  const MODES = ["car", "bus", "train", "plane", "boat", "motorbike", "bike", "walk"];
  const CREDIT = {
    map: "Map © OpenStreetMap contributors · OpenMapTiles · OpenFreeMap", hills: " · Terrain: Mapzen",
    sat: "EOxCloudless cloudless.eox.at by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0 · © OpenStreetMap",
  };

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, f) => a + (b - a) * f, soft = (f) => { f = clamp(f); return f * f * (3 - 2 * f); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const size = (s) => { const [a, b] = SIZES[s.format] || SIZES["9:16"], q = Number(s.quality), even = (v) => Math.round(v / 2) * 2; return a < b ? [q, even((q * b) / a)] : [even((q * a) / b), q]; };

  /* The map style with the visitor's own changes; id says which tiles were painted with it */
  function style(s) {
    const st = { ...(THEMES[s.theme] || THEMES.forest) };
    if (!st.sat) {
      if (s.land) for (const k of ["land", "wood", "grass", "farm", "urban", "park"]) st[k] = k === "land" ? s.land : shift(s.land, { wood: -10, grass: 6, farm: 9, urban: 14, park: -5 }[k]);
      if (s.water) { st.water = s.water; st.river = shift(s.water, st.glow ? 30 : -24); st.shore = shift(s.water, st.glow ? 80 : -70); }
      st.relief = s.relief / 100; st.noise = (st.noise * s.texture) / 60;
    }
    st.roads = !!s.roads; st.borders = !!s.borders;
    st.id = [s.theme, s.land, s.water, st.relief, st.noise, st.roads, st.borders].join("|");
    return st;
  }
  const shift = (h, by) => "#" + hex(h).map((v) => clamp(Math.round(v + by), 0, 255).toString(16).padStart(2, "0")).join("");

  const blur = (list, sigma) => {   // smooths a row of values, looking both ways, so the camera eases in before a turn
    const r = Math.ceil(sigma * 2.6), w = Array.from({ length: r + 1 }, (_, i) => Math.exp((-i * i) / (2 * sigma * sigma)));
    return Float64Array.from(list, (_, i) => { let a = 0, b = 0; for (let k = -r; k <= r; k++) { const q = w[Math.abs(k)]; a += q * list[clamp(i + k, 0, list.length - 1)]; b += q; } return a / b; });
  };

  function create(s, trips, journey, words) {
    const [W, H] = size(s), u = Math.min(W, H) / 1080, tall = H / W > 1.5, st = style(s), font = FONTS[s.font] || FONTS.classic, bn = s.lang === "bn";
    const ink = s.textColor || st.ink, T = Number(s.length), stops = journey.stops, places = journey.places || [], big = u * (s.textSize / 100);
    const intro = 0.7, outro = s.end ? 3 : 0.9, film = T - intro - outro;

    /* ---------- The trips on the map and in time ---------- */
    let sum = 0, all = [1, 1, 0, 0], days = new Set();
    const months = PALETTES[s.palette] || (s.palette === "one" ? [s.color] : PALETTES[st.palette]);
    const weight = (t) => (s.pace === "even" ? 1 : s.pace === "distance" ? Math.max(t.km, 0.5) : Math.sqrt(Math.max(t.km, 0.5)));
    const total = trips.reduce((a, t) => a + weight(t), 0) || 1, few = trips.length < 15;
    let clock = 0, lastX = null;
    const box = (b, x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
    const L = trips.map((t, i) => {
      const n = t.pts.length, xy = new Float64Array(n * 2), cum = new Float64Array(n), b = [9, 9, -9, -9];
      t.pts.forEach((p, k) => {
        let [x, y] = M.world(p);
        const from = k ? xy[k * 2 - 2] : lastX ?? x;
        x += Math.round(from - x);   // the short way round the world
        xy[k * 2] = x; xy[k * 2 + 1] = y; box(b, x, y);
        if (k) cum[k] = cum[k - 1] + Math.hypot(x - xy[k * 2 - 2], y - xy[k * 2 - 1]);
      });
      lastX = xy[n * 2 - 2];
      const a = clock; clock += weight(t) / total;
      days.add(t.day);
      const o = { n, xy, cum, b, a: intro + a * film, z: intro + clock * film, before: sum, km: t.km, day: t.day, mode: t.mode, from: t.from, to: t.to, place: t.place };
      sum += t.km;
      return o;
    });
    if (L.length) { all = [9, 9, -9, -9]; L.forEach((t) => { box(all, t.b[0], t.b[1]); box(all, t.b[2], t.b[3]); }); } else all = null;
    const spot = (p) => { const [x, y] = M.world([p.lon, p.lat]); return [x + (all ? Math.round((all[0] + all[2]) / 2 - x) : 0), y]; };   // the same turn of the world as the trips
    for (const p of [...(L.length ? [] : stops || []), ...places]) { const [x, y] = spot(p), e = L.length ? 0 : 0.0005; all = all || [9, 9, -9, -9]; box(all, x - e, y - e); box(all, x + e, y + e); }
    all = all || [0.7508, 0.4318, 0.7514, 0.4326];
    const dayList = [...days];
    L.forEach((t, i) => {
      const f = trips.length > 1 ? (i / (trips.length - 1)) * (months.length - 1) : 0, k = Math.min(months.length - 2, f | 0);
      t.color = s.colorBy === "day" ? months[dayList.indexOf(t.day) % months.length] : s.colorBy === "mode" ? months[Math.max(0, MODES.indexOf(t.mode)) % months.length]
        : s.colorBy === "blend" && months.length > 1 ? "#" + hex(months[k]).map((v, j) => Math.round(mix(v, hex(months[k + 1])[j], f - k)).toString(16).padStart(2, "0")).join("") : months[i % months.length];
      t.z = few ? mix(t.a, t.z, i === L.length - 1 ? 1 : 0.86) : t.z;   // a short stop at each place
    });

    /* Where the marker is */
    function at(t) {
      if (!L.length) return null;
      let a = 0, b = L.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (L[m].a <= t) a = m; else b = m - 1; }
      const i = a, trip = L[i], f = clamp((t - trip.a) / (trip.z - trip.a)), e = few ? soft(f) : f, d = e * trip.cum[trip.n - 1];
      let k = 1;
      while (k < trip.n - 1 && trip.cum[k] < d) k++;
      const c = trip.cum[k] - trip.cum[k - 1], q = c ? clamp((d - trip.cum[k - 1]) / c) : 0, X = trip.xy;
      return { i, trip, f: e, k, x: mix(X[k * 2 - 2], X[k * 2], q), y: mix(X[k * 2 - 1], X[k * 2 + 1], q), turn: Math.atan2(X[k * 2 + 1] - X[k * 2 - 1], X[k * 2] - X[k * 2 - 2]), km: trip.before + e * trip.km };
    }

    /* ---------- The camera ---------- */
    const room = { classic: tall ? [330, 420] : [225, 250], poster: tall ? [430, 330] : [260, 190], minimal: tall ? [170, 410] : [70, 240], card: tall ? [170, 470] : [60, 300] }[s.layout] || [330, 420];
    const top = room[0] * big, low = room[1] * big, side = (tall ? 90 : 110) * u, mid = top + (H - top - low) / 2;
    const least = 2.2 / 40075;
    const fit = (b, grow = 1) => Math.min((W - side * 2) / Math.max(b[2] - b[0], least), (H - top - low) / Math.max(b[3] - b[1], least), M.MAXS * 0.5) * grow;
    const zoom = 2 ** Number(s.zoom), whole = { x: (all[0] + all[2]) / 2, y: (all[1] + all[3]) / 2, s: fit(all) };
    const FPS = 30, frames = Math.ceil(T * FPS) + 1, moving = s.camera !== "whole" && L.length > 0;
    let path = null;
    if (moving) {
      const X = [], Y = [], Z = [], b = L[0].b.slice(), end = T - outro - Math.min(1.6, film * 0.14);
      let seen = -1;
      for (let i = 0; i < frames; i++) {
        const t = i / FPS, m = at(t);
        let c;
        while (seen < m.i) { seen++; box(b, L[seen].b[0], L[seen].b[1]); box(b, L[seen].b[2], L[seen].b[3]); }
        if (s.camera === "follow") c = { x: m.x, y: m.y, s: clamp(fit(m.trip.b, 0.9), whole.s, whole.s * 40) };
        else c = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: fit(b) };
        if (s.camera === "drift") { const f = soft(t / T); c = { x: mix(m.x, whole.x, f), y: mix(m.y, whole.y, f), s: whole.s * 2 ** mix(1.5, 0, f) }; }
        if (t > end) c = whole;
        X.push(c.x); Y.push(c.y); Z.push(Math.log2(c.s) + (t > end ? 0 : Number(s.zoom)));
      }
      path = [blur(X, 11), blur(Y, 11), blur(Z, 17)];
    }
    function cam(t) {
      let c = { x: whole.x, y: whole.y, s: whole.s * zoom };
      if (path) { const f = clamp(t * FPS, 0, frames - 1), i = Math.min(frames - 2, f | 0), q = f - i; const [x, y, z] = path.map((p) => mix(p[i], p[i + 1], q)); c = { x, y, s: 2 ** z }; }
      c.y -= (mid - H / 2) / c.s;
      return c;
    }
    const plan = path ? Array.from({ length: Math.ceil(T * 3) }, (_, i) => cam(i / 3)) : [cam(0)];
    while ((st.coarse || 0) < 3 && M.count(plan, st, W, H) > 380) { st.coarse = (st.coarse || 0) + 0.5; }   // far flights need fewer, wider tiles

    /* ---------- Lines ---------- */
    const px = (c, x, y) => [(x - c.x) * c.s + W / 2, (y - c.y) * c.s + H / 2];
    const width = Number(s.width) * u, glow = s.glow / 100;
    const dash = { dashed: [width * 2.6, width * 2.3], dotted: [0.1, width * 2.4] }[s.line] || [];

    /* The corners of a trip that matter at this scale (less than half a pixel is lost), worked out once per zoom step */
    const thin = new Map();
    function corners(t, scale) {
      const step = Math.ceil(Math.log2(scale) * 2), id = L.indexOf(t) + ":" + step;
      if (thin.has(id)) return thin.get(id);
      const X = t.xy, near = (0.4 / 2 ** (step / 2)) ** 2, keep = new Uint8Array(t.n), todo = [[0, t.n - 1]];
      keep[0] = keep[t.n - 1] = 1;
      while (todo.length) {
        const [a, b] = todo.pop(), ax = X[a * 2], ay = X[a * 2 + 1], dx = X[b * 2] - ax, dy = X[b * 2 + 1] - ay, d2 = dx * dx + dy * dy;
        let far = near, at = 0;
        for (let k = a + 1; k < b; k++) {
          const x = X[k * 2] - ax, y = X[k * 2 + 1] - ay, f = d2 ? clamp((x * dx + y * dy) / d2) : 0, e = (x - f * dx) ** 2 + (y - f * dy) ** 2;
          if (e > far) { far = e; at = k; }
        }
        if (at) { keep[at] = 1; todo.push([a, at], [at, b]); }
      }
      const list = []; for (let k = 0; k < t.n; k++) if (keep[k]) list.push(k);
      thin.set(id, list);
      return list;
    }

    function stroke(g, c, t, m, fresh = 0, only = "") {   // fresh: 1 while it is being drawn, 0 when it is an earlier trip; only: "light" or "line"
      const X = t.xy, stop = m ? m.k : t.n - 1;
      const [ax, ay] = px(c, t.b[0], t.b[1]), [bx, by] = px(c, t.b[2], t.b[3]);
      if (bx < -60 || by < -60 || ax > W + 60 || ay > H + 60) return;
      const trace = () => {
        g.beginPath(); g.moveTo(...px(c, X[0], X[1]));
        const to = (k) => g.lineTo((X[k * 2] - c.x) * c.s + W / 2, (X[k * 2 + 1] - c.y) * c.s + H / 2);
        let last = 0;
        for (const k of corners(t, c.s)) { if (k >= stop) break; if (k) to(last = k); }
        if (m) for (let k = last + 1; k < stop; k++) to(k);   // every point near the marker
        g.lineTo(...(m ? px(c, m.x, m.y) : px(c, X[t.n * 2 - 2], X[t.n * 2 - 1])));
      };
      const base = g.globalAlpha, put = (w, a, col, d = dash) => { g.setLineDash(d); g.lineWidth = w; g.globalAlpha = base * a; g.strokeStyle = col; g.stroke(); };
      g.lineJoin = g.lineCap = "round";
      if (glow && only !== "line") {
        trace();
        if (st.glow) { put(width * 3.6, (0.14 + fresh * 0.12) * glow, t.color, []); if (fresh) { put(width * 6.5, 0.05 * glow * fresh, t.color, []); g.globalCompositeOperation = "lighter"; put(width * 8, 0.09 * glow * fresh, t.color, []); g.globalCompositeOperation = "source-over"; } }
        else put(width * 2.1, 0.85 * glow, "#ffffff", []);
      }
      if (only === "light") { g.globalAlpha = base; return; }
      if (!glow || only === "line") trace();
      put(width, 1, t.color);
      if (st.glow && glow && fresh) put(width * 0.36, 0.75 * glow * fresh, "#ffffff");
      g.globalAlpha = base;
    }

    let layer = null, done = 0, key = "", haze = null;
    const old = 0.7, upTo = (t, m) => { let from = 0; while (from < L.length && L[from].z < t - old && from < m.i) from++; return from; };
    /* The still map with the trips that are over, in one picture */
    let floor = null;
    function ground(ctx, c, t, k, m) {
      if (!m || t <= intro * 0.5) return still.pic;
      const from = upTo(t, m), now = `${c.x},${c.y},${c.s},${k}`, w = ctx.canvas.width, h = ctx.canvas.height;
      if (!layer || layer.width !== w || layer.height !== h) { layer = M.blank(w, h); floor = M.canvas(w, h); key = ""; }
      if (now === key && done === from && floor.of === still.pic) return floor;
      const g = layer.getContext("2d"), f = floor.getContext("2d");
      if (now !== key || done > from) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, 0, 0); done = 0; key = now; }
      for (; done < from; done++) stroke(g, c, L[done]);
      f.globalAlpha = 1; f.drawImage(still.pic, 0, 0); f.globalAlpha = s.trail / 100; f.drawImage(layer, 0, 0); floor.of = still.pic;
      return floor;
    }
    function lines(ctx, c, t, k, m, laid) {   // laid: the trips that are over are on the ground already
      const bright = s.trail / 100, from = laid ? upTo(t, m) : 0;
      if (moving) {   // all lines are new in every picture, so their light goes on a small canvas first: that is much faster and looks the same
        const age = (i) => (i === m.i ? 0 : clamp((t - L[i].z) / old)), all = (g, only) => {
          for (let i = 0; i <= m.i; i++) { if (t < L[i].a && i) break; const f = age(i); g.globalAlpha = mix(1, bright, f); stroke(g, c, L[i], i === m.i && m.f < 1 ? m : null, 1 - f, only); }
          g.globalAlpha = 1; g.setLineDash([]);
        };
        if (!st.glow || !glow) return all(ctx, "");
        const w = Math.ceil(ctx.canvas.width / 4), h = Math.ceil(ctx.canvas.height / 4);
        if (!haze || haze.width !== w || haze.height !== h) haze = M.blank(w, h);
        const g = haze.getContext("2d");
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); if (veil) g.drawImage(veil.small, 0, 0, w, h);   // the veil comes along: one large blend instead of two
        g.setTransform(w / W, 0, 0, h / H, 0, 0);
        all(g, "light");
        ctx.imageSmoothingQuality = "low"; ctx.drawImage(haze, 0, 0, W, H);
        return all(ctx, "line");
      }
      for (let i = from; i <= m.i; i++) {
        if (t < L[i].a && i) break;
        const f = i === m.i ? 0 : clamp((t - L[i].z) / old);
        ctx.globalAlpha = mix(1, bright, f);
        stroke(ctx, c, L[i], i === m.i && m.f < 1 ? m : null, 1 - f);
      }
      ctx.globalAlpha = 1; ctx.setLineDash([]);
    }

    /* ---------- Words on the map ---------- */
    const visits = new Map(), shown = new Map();
    let last = -1, standing = null;
    const REACH = { country: 0, state: 0, province: 0, city: 7, town: 3, island: 6, suburb: 1.6, quarter: 1.3, borough: 2, village: 1.6 };
    function reached(n) {   // when the marker first comes near a place
      if (visits.has(n.key)) return visits.get(n.key);
      const r = (REACH[n.cls] ?? 0.9) / (40075 * Math.sin(2 * Math.atan(Math.exp(Math.PI * (1 - 2 * n.wy))))), r2 = r * r;
      let when = Infinity;
      for (const t of L) {
        if (n.wx < t.b[0] - r || n.wx > t.b[2] + r || n.wy < t.b[1] - r || n.wy > t.b[3] + r) continue;
        for (let k = 0; k < t.n; k++) { const dx = t.xy[k * 2] - n.wx, dy = t.xy[k * 2 + 1] - n.wy; if (dx * dx + dy * dy < r2) { when = mix(t.a, t.z, t.cum[k] / (t.cum[t.n - 1] || 1)); break; } }
        if (when < Infinity) break;
      }
      visits.set(n.key, when);
      return when;
    }
    const pins = [];
    if (stops) stops.forEach((p, i) => {
      const [x, y] = M.world([p.lon, p.lat]), when = i ? (L[i - 1] ? L[i - 1].z : 0) : 0;
      if (!pins.some((q) => q.text === p.name)) pins.push({ text: p.name, key: "pin" + i, wx: x + Math.round((L[Math.max(0, i - 1)] || { b: [x] }).b[0] - x), wy: y, pin: true, when, order: -1 });
    });
    places.forEach((p) => {   // a pin lights up when its trip ends or a line comes past; one far from every line is there from the start
      const [wx, wy] = spot(p), trip = L.find((t) => t.place === p.i), o = { text: p.name, key: "own" + p.i, wx, wy, pin: true, mine: true, when: 0, order: -1 };
      const past = trip ? trip.z : reached(o);
      o.when = past < Infinity ? past : 0; pins.push(o);
    });

    function labels(ctx, c, t, m, over) {
      const step = t - last, jump = step <= 0 || step > 0.4, taken = [], next = new Map(), size0 = 25 * big;
      last = t;
      let list = s.labels === "off" ? [] : (standing || M.names(c, st, W, H, s.names === "local").filter((n) => !pins.some((p) => p.text === n.text)));
      if (!standing) list.forEach((n) => { n.when = reached(n); });
      if (still && !moving) standing = list;
      list = [...pins, ...(s.labels === "visited" ? list.filter((n) => n.when < Infinity) : [...list].sort((a, b) => a.order - (a.when < Infinity ? 150 : 0) - b.order + (b.when < Infinity ? 150 : 0)))];
      const mark = m && px(c, m.x, m.y), names = new Set();
      ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.lineJoin = "round";
      let used = 0;
      for (const n of list) {
        if (used > 34) break;
        const [x, y] = px(c, n.wx, n.wy), up = !n.pin && n.order >= 400, fs = size0 * (n.pin ? 1.3 : n.order < 200 ? 1.35 : n.order < 400 ? 1.2 : n.order < 500 ? 1 : 0.86);
        if (x < 0 || x > W || y < top * (n.pin ? 0.86 : 1.07) || y > H - low * 0.94 || names.has(n.text)) continue;
        const words = up ? n.text.toUpperCase() : n.text;
        ctx.font = `600 ${fs}px "Sora", ${BN}`; ctx.letterSpacing = up ? `${fs * 0.07}px` : "0px";
        const w = ctx.measureText(words).width, h = fs * 1.25;
        let spot = null;
        for (const [dx, dy] of n.pin ? [[0, -50 * u], [0, 40 * u], [w / 2 + 24 * u, 0], [-w / 2 - 24 * u, 0]] : [[0, 0]]) {
          const b = [x + dx - w / 2 - 10 * u, y + dy - h / 2, x + dx + w / 2 + 10 * u, y + dy + h / 2];
          if (b[1] < top * 0.96 || b[0] < 12 * u || b[2] > W - 12 * u || taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
          spot = [x + dx, y + dy]; taken.push(b); break;
        }
        if (!spot) continue;
        names.add(n.text); used++;
        const lit = t >= n.when, near = mark ? clamp((Math.hypot((mark[0] - spot[0]) * 0.6, mark[1] + 26 * u - spot[1]) - 44 * u) / (50 * u)) : 1;
        const want = (n.pin ? (lit ? 1 : 0) : s.labels === "lit" ? (lit ? 1 : 0.42) : 0.9) * (n.pin ? 1 : mix(0.12, 1, near)), was = shown.get(n.key) ?? 0;
        const a = jump ? want : was + (want - was) * clamp(Math.abs(step) * 6);
        next.set(n.key, a);
        if (a < 0.02) continue;
        ctx.globalAlpha = a * (1 - over);
        if (n.pin) { ctx.beginPath(); ctx.arc(x, y, (n.mine ? 13 : 9) * u, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 5 * u; ctx.strokeStyle = st.glow ? "#14181c" : ink; ctx.stroke(); }
        ctx.strokeStyle = st.halo; ctx.lineWidth = fs * 0.24; ctx.strokeText(words, ...spot);
        ctx.fillStyle = st.label; ctx.fillText(words, ...spot);
      }
      ctx.letterSpacing = "0px"; ctx.globalAlpha = 1;
      shown.clear(); next.forEach((v, k) => shown.set(k, v));
    }

    /* ---------- The marker ---------- */
    const icons = {};
    function marker(ctx, c, t, m) {
      const [x, y] = px(c, m.x, m.y), r = 17 * u * (s.markerSize / 100), col = m.trip.color, kind = s.marker === "auto" ? m.trip.mode : s.marker;
      const pulse = (t * 1.1) % 1;
      ctx.save(); ctx.translate(x, y);
      const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 4.4);
      halo.addColorStop(0, col + "aa"); halo.addColorStop(0.35, col + "44"); halo.addColorStop(1, col + "00");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, r * 4.4, 0, 7); ctx.fill();
      ctx.strokeStyle = st.glow ? "#fff" : col; ctx.lineWidth = 2.5 * u; ctx.globalAlpha = (1 - pulse) * 0.6; ctx.beginPath(); ctx.arc(0, 0, r * (1.4 + pulse * 2.6), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.shadowColor = "rgb(0 0 0 / .4)"; ctx.shadowBlur = 12 * u;
      if (kind === "photo" && s.photo) {
        const R = r * 3.1;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R + 5 * u, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.clip(); ctx.drawImage(s.photo, -R, -R, R * 2, R * 2); ctx.restore();
        ctx.strokeStyle = col; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(0, 0, R + 2 * u, 0, 7); ctx.stroke();
      } else if (kind === "arrow") {
        ctx.rotate(m.turn); ctx.fillStyle = "#fff"; ctx.strokeStyle = col; ctx.lineWidth = 5 * u; ctx.lineJoin = "round";
        ctx.beginPath(); ctx.moveTo(r * 1.9, 0); ctx.lineTo(-r * 1.3, r * 1.25); ctx.lineTo(-r * 0.6, 0); ctx.lineTo(-r * 1.3, -r * 1.25); ctx.closePath(); ctx.stroke(); ctx.shadowBlur = 0; ctx.fill();
      } else if (MT.icons && MT.icons[kind]) {
        const R = r * 2;
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = col; ctx.lineWidth = 5 * u; ctx.stroke();
        const p = icons[kind] || (icons[kind] = new Path2D(MT.icons[kind])), q = (R * 1.25) / 256;
        ctx.scale(q, q); ctx.translate(-128, -128); ctx.fillStyle = "#16181d"; ctx.fill(p);
      } else {
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = col; ctx.lineWidth = 6 * u; ctx.stroke();
      }
      ctx.restore();
      if (s.gain && t < T - outro) {
        const drop = r * (kind === "photo" && s.photo ? 3.1 : kind === "dot" ? 1 : 2) + 34 * u;
        type(ctx, `+${dist(m.f * m.trip.km, 1)}`, x, y + drop, 31 * big, font.text, { align: "center", halo: true, color: st.glow ? "#fff" : ink });
      }
    }

    /* ---------- Titles and numbers ---------- */
    const locale = bn ? "bn-BD" : "en-GB", mile = s.unit === "mi" ? 0.621371 : 1;
    const num = (v, d = 0) => v.toLocaleString(bn ? "bn-BD" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    const unit = bn ? (s.unit === "mi" ? "মাইল" : "কিমি") : s.unit;
    const dist = (km, d = 0) => `${num(km * mile, km * mile >= 100 ? 0 : d)} ${unit}`;
    const date = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "");

    const kept = new Map();
    function type(ctx, words, x, y, fs, family, o = {}) {
      if (!words) return 0;
      const weight = o.weight || (family === SERIF || family === TALL ? 400 : 700), set = () => { ctx.font = `${weight} ${fs}px ${family}, ${BN}`; };
      set(); ctx.letterSpacing = o.space ? `${fs * o.space}px` : "0px";
      const max = o.max || W - 120 * u;
      let w = ctx.measureText(words).width;
      if (w > max) { fs *= max / w; set(); w = max; }
      ctx.textAlign = o.align || "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = o.color || ink;
      const a = ctx.globalAlpha;
      if (!o.halo && st.glow) {   // the soft shadow is slow to draw, so each text is drawn once and kept
        const zoomed = ctx.getTransform().a, key = [words, fs, family, weight, o.space || 0, ctx.fillStyle, zoomed].join("|"), pad = Math.ceil(fs * 0.5 * zoomed);
        let p = kept.get(key);
        if (!p) {
          p = M.blank(Math.ceil((w + fs * 0.2) * zoomed) + pad * 2, Math.ceil(fs * 1.5 * zoomed) + pad * 2); p.base = Math.round(fs * 1.05 * zoomed) + pad;
          const g = p.getContext("2d"); g.setTransform(zoomed, 0, 0, zoomed, pad, p.base);
          g.font = ctx.font; g.letterSpacing = ctx.letterSpacing; g.fillStyle = ctx.fillStyle; g.shadowColor = "rgb(0 0 0 / .45)"; g.shadowBlur = fs * 0.28 * zoomed; g.shadowOffsetY = fs * 0.03 * zoomed; g.fillText(words, 0, 0);
          if (kept.size > 40) kept.delete(kept.keys().next().value);
          kept.set(key, p);
        }
        const left = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a * (o.alpha ?? 1); ctx.drawImage(p, Math.round(left * zoomed) - pad, Math.round(y * zoomed) - p.base); ctx.restore();
        ctx.letterSpacing = "0px";
        return w;
      }
      if (o.halo) { ctx.strokeStyle = st.halo; ctx.lineJoin = "round"; ctx.lineWidth = fs * 0.2; ctx.strokeText(words, x, y); }
      ctx.globalAlpha = a * (o.alpha ?? 1); ctx.fillText(words, x, y);
      ctx.globalAlpha = a; ctx.letterSpacing = "0px";
      return w;
    }

    let veil = null;
    function shade(ctx, k, later) {   // later: lines() lays it down together with their light. Darker (or paler) at the top and the bottom, so the words stay readable
      if (!veil || veil.k !== k) {
        const small = M.blank(Math.round(W / 4), Math.round(H / 4)), g = small.getContext("2d"), w = small.width, h = small.height, power = s.fade / 100, col = (a) => `rgb(${st.scrim} / ${a * power})`;
        const bar = (y0, y1, a) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, col(a)); q.addColorStop(0.45, col(a * 0.62)); q.addColorStop(1, col(0)); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); };
        bar(0, (top / 4) * 1.35, s.layout === "minimal" || s.layout === "card" ? 0.4 : 0.95); bar(h, h - (low / 4) * 1.3, 0.95);
        const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56);
        v.addColorStop(0, col(0)); v.addColorStop(1, col(0.55)); g.fillStyle = v; g.fillRect(0, 0, w, h);
        veil = M.blank(Math.round(W * k), Math.round(H * k)); veil.k = k; veil.small = small;   // kept at full size: enlarging it for every picture is slow
        const big = veil.getContext("2d"); big.imageSmoothingQuality = "high"; big.drawImage(small, 0, 0, veil.width, veil.height);
      }
      if (!later) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(veil, 0, 0); ctx.restore(); }
    }

    function bar(ctx, x, y, w, f, col) {
      ctx.lineCap = "round"; ctx.lineWidth = 6 * u; ctx.strokeStyle = ink;
      const a = ctx.globalAlpha;
      ctx.globalAlpha = a * 0.24; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.max(0.1, w * f), y); ctx.stroke();
    }

    function titles(ctx, t, m) {
      const f = font.scale * big, col = m ? m.trip.color : months[0], km = dist(m ? m.km : 0), when = m ? (m.trip.from ? `${m.trip.from} → ${m.trip.to}` : [date(m.trip.day), m.trip.to].filter(Boolean).join(" · ")) : "", p = clamp((t - intro) / film);
      const n = font.num === TALL ? 1.2 : font.num === HAND ? 1.25 : font.num === SERIF ? 1.15 : font.num === MONO ? 0.86 : 1, c = { align: "center" }, dates = s.date ? when : "";
      if (s.layout === "poster") {
        const e = 48 * u, x = e + 44 * u, y0 = (tall ? 210 : 92) * u, rows = [];
        ctx.strokeStyle = ink; ctx.globalAlpha *= 0.35; ctx.lineWidth = 2 * u; ctx.strokeRect(e, tall ? 100 * u : e, W - e * 2, H - (tall ? 260 * u : e * 2)); ctx.globalAlpha /= 0.35;
        const base = H - (tall ? 215 : 84) * u;
        type(ctx, s.title, x, y0 + 80 * f, 104 * f, font.title, { max: W - x * 2 });
        type(ctx, s.subtitle, x, y0 + 136 * f, 30 * big, font.text, { alpha: 0.8, weight: 500, max: W - x * 2 });
        if (s.counter) rows.push([words.distance, km]);
        rows.push([words.trips, num(m ? m.i + 1 : 0)]);
        if (dates) rows.push([m && m.trip.from ? words.route : words.date, dates]);
        const share = rows.length > 2 ? [0, 0.32, 0.52, 1] : rows.length > 1 ? [0, 0.4, 1] : [0, 1], wide = W - x * 2;
        rows.forEach(([k, v], i) => { const cell = wide * (share[i + 1] - share[i]), at = x + wide * share[i]; type(ctx, k.toUpperCase(), at, base - 58 * big, 21 * big, font.text, { alpha: 0.7, space: 0.12, weight: 500, max: cell - 14 * u }); type(ctx, v, at, base, 48 * n * big, font.num, { max: cell - 20 * u }); });
        if (s.progress) bar(ctx, x, base + 30 * u, W - x * 2, p, col);
      } else if (s.layout === "minimal") {
        const x = 72 * u, base = H - (tall ? 210 : 76) * u;
        if (s.counter) type(ctx, km, x, base, 100 * n * big, font.num, { max: W * 0.56 });
        type(ctx, s.title, x, base - (s.counter ? 112 : 0) * big, 40 * f, font.title, { max: W * 0.8 });
        type(ctx, dates || s.subtitle, W - x, base, 30 * big, font.text, { align: "right", weight: 500, alpha: 0.9, max: W * 0.36 });
        if (s.progress) bar(ctx, x, base + 34 * u, W - x * 2, p, col);
      } else if (s.layout === "card") {
        const x = 56 * u, h = 236 * big, y = H - (tall ? 160 : 60) * u - h, w = W - x * 2, pad = 40 * u;
        ctx.fillStyle = st.glow ? `rgb(${st.scrim} / .72)` : "rgb(255 255 255 / .86)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 40 * u); ctx.fill();
        ctx.strokeStyle = ink; ctx.globalAlpha *= 0.18; ctx.lineWidth = 2 * u; ctx.stroke(); ctx.globalAlpha /= 0.18;
        type(ctx, s.title, x + pad, y + 78 * big, 50 * f, font.title, { max: w * 0.88 });
        if (s.counter) type(ctx, km, x + w - pad, y + 168 * big, 76 * n * big, font.num, { align: "right", max: w * 0.45 });
        type(ctx, dates || s.subtitle, x + pad, y + 164 * big, 30 * big, font.text, { weight: 500, alpha: 0.85, max: w * 0.42 });
        if (s.progress) bar(ctx, x + pad, y + h - 34 * u, w - pad * 2, p, col);
      } else {
        const y = (tall ? 150 : 44) * u, base = H - (tall ? 262 : 122) * u;
        let cur = y;
        if (s.counter) { cur += 104 * big; type(ctx, km, W / 2, cur, (tall ? 126 : 108) * n * big, font.num, c); }
        if (dates) type(ctx, dates, W / 2, cur + (s.counter ? 62 : 44) * big, 38 * big, font.text, { ...c, weight: 500, alpha: 0.92 });
        type(ctx, s.title, W / 2, base - (s.subtitle ? 26 * big : 0), 66 * f, font.title, c);
        type(ctx, s.subtitle, W / 2, base + 26 * big, 31 * big, font.text, { ...c, weight: 500, alpha: 0.8 });
        if (s.progress) bar(ctx, W / 2 - 180 * u, base + (s.subtitle ? 66 : 42) * big, 360 * u, p, col);
      }
    }

    function finale(ctx, f) {
      const n = font.num === TALL ? 1.2 : font.num === HAND ? 1.25 : font.num === SERIF ? 1.15 : font.num === MONO ? 0.86 : 1, c = { align: "center" };
      ctx.globalAlpha = soft(f * 2) * (st.glow ? 0.62 : 0.72); ctx.fillStyle = `rgb(${st.scrim})`; ctx.fillRect(0, 0, W, H);
      const y = H / 2 - (tall ? 70 : 40) * u, rise = (d) => { const q = soft((f - d) * 3); ctx.globalAlpha = q; return (1 - q) * 34 * u; };
      const far = trips.reduce((a, t) => Math.max(a, t.km), 0), shownDays = dayList.filter(Boolean).length;
      type(ctx, s.title, W / 2, y - 150 * big + rise(0.05), 64 * font.scale * big, font.title, c);
      type(ctx, dist(sum), W / 2, y + 20 * big + rise(0.14), 168 * n * big, font.num, c);
      const cells = [[words.trips, num(trips.length)], shownDays > 1 && [words.days, num(shownDays)], [words.longest, dist(far, 1)], (stops || places.length > 0) && [words.places, num(pins.length)]].filter(Boolean), cell = Math.min(300 * u, (W - 120 * u) / cells.length);
      cells.forEach(([k, v], i) => {
        const x = W / 2 + (i - (cells.length - 1) / 2) * cell, d = rise(0.26 + i * 0.05);
        type(ctx, v, x, y + 140 * big + d, 50 * n * big, font.num, { ...c, max: cell - 16 * u });
        type(ctx, k, x, y + 184 * big + d, 25 * big, font.text, { ...c, weight: 500, alpha: 0.75, max: cell - 16 * u });
      });
      ctx.globalAlpha = 1;
    }

    /* ---------- One picture ---------- */
    let still = null;
    function draw(ctx, t, k = 1, budget = 1e9) {
      const c = cam(t), m = at(Math.min(t, T - outro)), over = s.end ? clamp((t - (T - outro)) / 1.2) : 0;
      ctx.setTransform(k, 0, 0, k, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      const drawn = m && t > intro * 0.5;
      let ready = true, laid = false;
      if (still && still.k === k) { laid = true; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ground(ctx, c, t, k, m), 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0); }
      else {
        ready = M.draw(ctx, c, st, W, H, budget, k);
        shade(ctx, k, moving && drawn && st.glow && glow);
        if (ready && !moving) { const pic = M.canvas(ctx.canvas.width, ctx.canvas.height); pic.getContext("2d").drawImage(ctx.canvas, 0, 0); still = { k, pic }; }   // the map stands still, so one drawing serves the whole film
      }
      if (m) { if (drawn) lines(ctx, c, t, k, m, laid); labels(ctx, c, t, m, over); if (over < 1) { ctx.globalAlpha = 1 - over; marker(ctx, c, t, m); } }
      else labels(ctx, c, t, null, over);
      if (over) finale(ctx, clamp((t - (T - outro)) / (outro - 0.4)));
      if (over < 1) { ctx.globalAlpha = 1 - over; titles(ctx, t, m); }
      ctx.globalAlpha = 0.72;
      type(ctx, st.sat ? CREDIT.sat : CREDIT.map + (st.relief ? CREDIT.hills : ""), W / 2, H - 22 * u, 17 * u, S, { align: "center", weight: 400, max: W - 60 * u });
      ctx.globalAlpha = 1;
      return ready;
    }

    /* For the helpers that make the video (maker.js) */
    const share = async () => ({ pic: await createImageBitmap(still.pic), standing });   // the map that stands still, and its names
    const adopt = (o) => { if (M.empty(o.pic)) return; const pic = M.canvas(W, H); pic.getContext("2d").drawImage(o.pic, 0, 0); still = { k: 1, pic }; standing = o.standing; };
    const nowhere = M.canvas(1, 1).getContext("2d");
    const EARLY = 0.4;
    const warm = async (t) => { for (let q = Math.max(0, t - EARLY); q < t - 0.001; q += 0.1) { if (!still) await M.prepare(cam(q), st, W, H); labels(nowhere, cam(q), q, at(Math.min(q, T - outro)), 0); } };   // brings the fading of the names up to date

    const give = async (a, z, off) => (still ? [] : M.give(Array.from({ length: Math.ceil((z - a + EARLY) * 8) + 2 }, (_, i) => cam(Math.max(0, Math.min(z, a - EARLY + i / 8)))), st, W, H, off));   // the painted map tiles between two moments
    const take = (list) => M.take(list, st);

    return { W, H, T, draw, share, adopt, give, take, warm, cam, at, st, km: sum, prepare: (t) => (still ? null : M.prepare(cam(t), st, W, H)), dist, date, main: [intro, T - outro], legs: L.map((t) => [t.a, t.z]), all, moving };
  }

  MT.scene = { create, style, THEMES, PALETTES, FONTS, SIZES, MODES, size };
})();
