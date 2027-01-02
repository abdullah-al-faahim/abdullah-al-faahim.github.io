/* Map timeline: draws the map itself, from open data, in our own styles.
   Shapes and names: OpenStreetMap through OpenFreeMap (OpenMapTiles layers). Hills: AWS Terrain Tiles. Satellite: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0). */
(() => {
  "use strict";
  const MT = (window.MT = window.MT || {});
  const TS = 768, MAXZ = 14, VIEW = 620;   // tile picture size; deepest map level; size on screen at which a level is at home

  const world = ([lon, lat]) => { const s = Math.sin((lat * Math.PI) / 180); return [(lon + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  /* The helpers that make the video (no document there) keep every canvas in ordinary memory: a mix with the graphics chip is copied back and forth for each picture */
  const helper = !window.document, soft = helper && MT.soft;
  const canvas = (w, h) => {
    if (helper) { const c = new OffscreenCanvas(w, h); if (soft) c.getContext("2d", { willReadFrequently: true }); return c; }
    const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
  };
  /* See-through canvases. On phones they stay in ordinary memory: some graphics drivers show rubbish where such a canvas was left empty */
  const touch = !helper && matchMedia("(pointer: coarse)").matches;
  const blank = (w, h) => { const c = canvas(w, h); if (touch) c.getContext("2d", { willReadFrequently: true }); return c; };

  /* ---------- Vector tiles ---------- */

  const WANT = new Set(["landcover", "landuse", "park", "water", "waterway", "boundary", "transportation", "place"]);
  const text = new TextDecoder();

  function decode(buf) {
    const b = new Uint8Array(buf), layers = {};
    let p = 0;
    const int = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
    const each = (end, fn) => { while (p < end) { const k = int(), w = k & 7; if (w === 2) { const n = int(), stop = p + n; fn(k >> 3, stop, n); p = stop; } else if (w === 0) fn(k >> 3, 0, int()); else p += w === 5 ? 4 : 8; } };
    each(b.length, (f, end) => {
      if (f !== 3) return;
      const L = { ext: 4096, keys: [], vals: [], feats: [], b };
      let name = "";
      each(end, (g, stop, n) => {
        if (g === 1) name = text.decode(b.subarray(p, stop));
        else if (g === 3) L.keys.push(text.decode(b.subarray(p, stop)));
        else if (g === 5) L.ext = n;
        else if (g === 4) {
          let v = null;
          const k = b[p] >> 3;
          if (k === 1) { p++; const m = int(); v = text.decode(b.subarray(p, p + m)); }
          else if (k === 2) v = new DataView(buf, p + 1).getFloat32(0, true);
          else if (k === 3) v = new DataView(buf, p + 1).getFloat64(0, true);
          else { p++; v = int(); if (k === 6) v = v % 2 ? -(v + 1) / 2 : v / 2; }
          L.vals.push(v);
        } else if (g === 2) {
          const x = { type: 0, tags: [], a: 0, z: 0 };
          each(stop, (h, e) => { if (h === 2) { while (p < e) x.tags.push(int()); } else if (h === 4) { x.a = p; x.z = e; } });
          L.feats.push(x);
        }
      });
      if (WANT.has(name)) layers[name] = L;
    });
    return layers;
  }

  const prop = (L, f, key) => { for (let i = 0; i < f.tags.length; i += 2) if (L.keys[f.tags[i]] === key) return L.vals[f.tags[i + 1]]; };

  /* Adds the shape of a feature to the path being drawn */
  function trace(ctx, L, f, k) {
    const b = L.b;
    let p = f.a, x = 0, y = 0, n = 0, cmd = 0;
    const int = () => { let r = 0, s = 0, c; do { c = b[p++]; r |= (c & 127) << s; s += 7; } while (c > 127); return r; };
    const zig = () => { const v = int(); return (v >> 1) ^ -(v & 1); };
    while (p < f.z) {
      if (!n) { const c = int(); cmd = c & 7; n = c >> 3; if (cmd === 7) { ctx.closePath(); n = 0; continue; } }
      n--; x += zig(); y += zig();
      if (cmd === 1) ctx.moveTo(x * k, y * k); else ctx.lineTo(x * k, y * k);
    }
  }
  const first = (L, f) => { const at = []; trace({ moveTo: (x, y) => at.push(x, y), lineTo() {}, closePath() {} }, L, f, 1 / L.ext); return at; };

  /* ---------- Loading: four at a time from each server, each tile once ---------- */

  let address = null;
  const state = { failed: 0 }, lanes = { vt: { busy: 0, jobs: [] }, dem: { busy: 0, jobs: [] }, sat: { busy: 0, jobs: [] } };
  const pump = (l) => { while (l.busy < 4 && l.jobs.length) { l.busy++; l.jobs.pop()().finally(() => { l.busy--; pump(l); }); } };
  const line = (kind, job) => new Promise((done, fail) => { lanes[kind].jobs.push(() => job().then(done, fail)); pump(lanes[kind]); });

  async function tries(job) {
    for (let i = 0; ; i++) {
      try { return await job(); } catch (e) { if (i > 1) { state.failed++; return null; } await new Promise((r) => setTimeout(r, 600 * (i + 1))); }
    }
  }
  const get = async (url) => { const r = await fetch(url, window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(25000) } : {}); if (r.status === 404 || r.status === 204) return null; if (!r.ok) throw new Error(r.status); return r; };
  const picture = async (url) => { const r = await get(url); return r && createImageBitmap(await r.blob()); };

  const LOAD = {
    vt: async (t) => {
      address = address || get("https://tiles.openfreemap.org/planet").then((r) => r.json()).then((j) => j.tiles[0]).catch((e) => { address = null; throw e; });
      const r = await get((await address).replace("{z}", t.z).replace("{x}", t.x).replace("{y}", t.y));
      const buf = r && await r.arrayBuffer();
      return buf && buf.byteLength ? decode(buf) : {};
    },
    dem: (t) => picture(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`),
    sat: (t) => {   // one large picture for each tile: far fewer requests than the ready-made small ones
      const R = 20037508.342789244, w = (2 * R) / 2 ** t.z, x = t.x * w - R, y = R - (t.y + 1) * w;
      return picture(`https://tiles.maps.eox.at/wms?service=WMS&version=1.1.1&request=GetMap&layers=s2cloudless_3857&styles=&srs=EPSG:3857&format=image/jpeg&width=${TS}&height=${TS}&bbox=${x},${y},${x + w},${y + w}`);
    },
  };

  const tiles = new Map();
  let clock = 0;
  let limit = MT.tiles || (matchMedia("(max-width: 820px)").matches ? 60 : 130);
  const kinds = (st) => (st.sat ? ["sat", "vt"] : st.relief ? ["vt", "dem"] : ["vt"]);

  function tile(z, x, y) {
    const n = 2 ** z, key = `${z}/${(x = ((x % n) + n) % n)}/${y}`;
    let t = tiles.get(key);
    if (!t) {
      tiles.set(key, (t = { z, x, y, got: {}, wait: {}, pic: null, look: "" }));
      if (tiles.size > limit) for (const [k, v] of [...tiles].sort((a, b) => a[1].used - b[1].used).slice(0, 12)) if (v !== t && v.used < clock - 2) tiles.delete(k);
    }
    t.used = clock;
    return t;
  }
  const load = (t, kind) => t.wait[kind] || (t.wait[kind] = line(kind, () => tries(() => LOAD[kind](t))).then((v) => { t.got[kind] = v; if (v === null && kind === "vt") t.wait[kind] = null; }));
  const loaded = (t, st) => kinds(st).every((k) => t.got[k] !== undefined);

  /* ---------- Painting a tile ---------- */

  /* Uneven colour, like paint on paper. The pattern is worked out from the place on the map, so it never repeats and neighbouring tiles match. */
  const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function texture(t) {
    const n = 192, sum = new Float32Array(n * n), c = canvas(n, n), ctx = c.getContext("2d"), im = ctx.createImageData(n, n), sm = (v) => v * v * (3 - 2 * v);
    for (const [cells, amp] of [[3, 0.5], [6, 0.5], [12, 0.45], [24, 0.45], [48, 0.55], [96, 0.75]]) {
      const w = cells + 1, g = new Float32Array(w * w), sx = (t.x % 4096) * cells, sy = (t.y % 4096) * cells;
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) g[y * w + x] = hash(sx + x + cells * 7919, sy + y);
      for (let y = 0; y < n; y++) {
        const fy = ((y + 0.5) / n) * cells, y0 = fy | 0, v = sm(fy - y0);
        for (let x = 0; x < n; x++) {
          const fx = ((x + 0.5) / n) * cells, x0 = fx | 0, u = sm(fx - x0), i = y0 * w + x0;
          sum[y * n + x] += amp * ((g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v - 0.5);
        }
      }
    }
    for (let i = 0; i < n * n; i++) { const v = 128 + sum[i] * 150; im.data.set([v, v, v, 255], i * 4); }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  /* Light from the top left on the hills, and the high-ground colour */
  function relief(t, st) {
    const n = t.got.dem.width, c = canvas(n, n), ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(t.got.dem, 0, 0);
    const im = ctx.getImageData(0, 0, n, n), d = im.data, h = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) h[i] = Math.max(-50, d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768);
    const lat = Math.atan(Math.sinh(Math.PI * (1 - (2 * (t.y + 0.5)) / 2 ** t.z)));
    const metre = (40075016 * Math.cos(lat)) / 2 ** t.z / n, lift = (1 + Math.max(0, 12 - t.z) * 0.85) / (2 * metre);
    const high = rgb(st.high || "#ffffff"), dark = rgb(st.dark || "#000000"), pow = st.relief * st.shade;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, l = h[y * n + Math.max(0, x - 1)], r = h[y * n + Math.min(n - 1, x + 1)], u = h[Math.max(0, y - 1) * n + x], w = h[Math.min(n - 1, y + 1) * n + x];
      const gx = (r - l) * lift, gy = (w - u) * lift, lit = ((gx + gy) * 0.75 + 1) / Math.sqrt(1 + gx * gx + gy * gy) - 1;
      const s = Math.max(-0.85, Math.min(0.5, lit * pow > 0 ? -lit * pow : -lit * pow * 0.7)), a = Math.min(0.62, Math.max(0, h[i]) / 3600) * (st.high ? st.relief : 0);
      const q = s < 0 ? -s : s, over = s < 0 ? dark : [255, 255, 255], A = q + a * (1 - q);
      for (let k = 0; k < 3; k++) d[i * 4 + k] = A ? (over[k] * q + high[k] * a * (1 - q)) / A : 0;
      d[i * 4 + 3] = A * 255;
    }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  const COVER = { wood: "wood", forest: "wood", grass: "grass", farmland: "farm", wetland: "grass", sand: "sand", ice: "ice", rock: "sand" };
  const USE = { residential: "urban", suburb: "urban", neighbourhood: "urban", commercial: "urban", industrial: "urban", retail: "urban", university: "urban", school: "urban", quarter: "urban" };

  const half = (pic) => { const c = canvas(TS / 2, TS / 2), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, TS / 2, TS / 2); return c; };
  const sheet = window.OffscreenCanvas ? new OffscreenCanvas(TS, TS) : null;
  const fixed = (pic) => { if (!soft) return pic; const c = canvas(TS, TS); c.getContext("2d").drawImage(pic, 0, 0); if (pic.close) pic.close(); return c.transferToImageBitmap(); };   // painted by the graphics chip, kept in memory   // finished tiles become fixed pictures: a canvas would be copied again for every frame
  function paint(t, st) {
    const c = sheet || canvas(TS, TS), ctx = c.getContext("2d"), L = t.got.vt || {}, z = t.z;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.setLineDash([]); ctx.lineJoin = ctx.lineCap = "round";
    ctx.fillStyle = st.land; ctx.fillRect(0, 0, TS, TS);
    const shape = (layer, test) => {
      const l = L[layer];
      if (!l) return 0;
      let n = 0;
      ctx.beginPath();
      for (const f of l.feats) if (!test || test(l, f)) { trace(ctx, l, f, TS / l.ext); n++; }
      return n;
    };
    const groups = (layer, map) => { for (const g of new Set(Object.values(map))) if (st[g] && shape(layer, (l, f) => map[prop(l, f, "class")] === g)) { ctx.fillStyle = st[g]; ctx.fill(); } };
    if (st.sat) {
      if (t.got.sat) ctx.drawImage(t.got.sat, 0, 0, TS, TS);
      if (st.dim) { ctx.fillStyle = `rgb(4 10 22 / ${st.dim})`; ctx.fillRect(0, 0, TS, TS); }
    } else {
      groups("landcover", COVER);
      groups("landuse", USE);
      if (st.park && shape("park")) { ctx.fillStyle = st.park; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1; }
      if (st.relief && t.got.dem) { ctx.imageSmoothingQuality = "high"; ctx.drawImage(relief(t, st), 0, 0, TS, TS); }
      if (st.noise) { ctx.globalCompositeOperation = "soft-light"; ctx.globalAlpha = st.noise; ctx.imageSmoothingQuality = "high"; ctx.drawImage(texture(t), 0, 0, TS, TS); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
      if (shape("waterway")) { ctx.strokeStyle = st.river; ctx.lineWidth = z > 11 ? 2.6 : 1.4; ctx.stroke(); }
      if (shape("water", (l, f) => prop(l, f, "class") !== "swimming_pool")) {
        ctx.fillStyle = st.water; ctx.fill();
        ctx.save(); ctx.clip(); ctx.strokeStyle = st.shore;   // the coast lines of an old atlas
        for (const [w, a] of [[17, 0.12], [9, 0.18], [3, 0.75]]) { ctx.lineWidth = w; ctx.globalAlpha = a; ctx.stroke(); }
        ctx.restore();
      }
    }
    if (st.roads) {
      const grow = Math.max(0, Math.min(1, (z - 6) / 8)), r = L.transportation;
      const cls = (...names) => (l, f) => names.includes(prop(l, f, "class"));
      ctx.strokeStyle = st.road; ctx.lineCap = "butt";
      if (r && z > 12 && shape("transportation", cls("minor", "service"))) { ctx.globalAlpha = 0.35; ctx.lineWidth = 1.4; ctx.stroke(); }
      if (r && z > 8 && shape("transportation", cls("secondary", "tertiary"))) { ctx.globalAlpha = 0.55; ctx.lineWidth = 0.8 + grow * 1.8; ctx.stroke(); }
      if (r && shape("transportation", cls("motorway", "trunk", "primary"))) { ctx.globalAlpha = 1; ctx.lineWidth = 0.9 + grow * 3; ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (st.borders && L.boundary) {
      ctx.strokeStyle = st.border;
      const level = (...n) => (l, f) => n.includes(prop(l, f, "admin_level")) && !prop(l, f, "maritime");
      if (z > 5 && shape("boundary", level(4))) { ctx.globalAlpha = 0.4; ctx.setLineDash([7, 7]); ctx.lineWidth = 1.3; ctx.stroke(); }
      if (shape("boundary", level(2))) { ctx.globalAlpha = 0.9; ctx.setLineDash([]); ctx.lineWidth = 2.2; ctx.stroke(); }
    }
    if (t.pic && t.pic.close) t.pic.close();
    t.half = null;
    t.pic = sheet ? fixed(sheet.transferToImageBitmap()) : c; t.look = st.id;
  }

  /* ---------- Views: cam = { x, y, s }, s = screen pixels for the whole world ---------- */

  function levels(cam, st) {
    const l = Math.max(0, Math.log2(cam.s / VIEW) + 0.5 - (st.coarse || 0)), max = st.sat ? 13 : MAXZ, z = Math.min(max, Math.floor(l)), f = l - Math.floor(l);
    return z < max && f > 0.72 && l < max ? [[z, 1], [z + 1, (f - 0.72) / 0.28]] : [[z, 1]];
  }

  function cover(cam, z, W, H, fn) {
    const n = 2 ** z, a = (cam.x - W / 2 / cam.s) * n, b = (cam.x + W / 2 / cam.s) * n, c = (cam.y - H / 2 / cam.s) * n, d = (cam.y + H / 2 / cam.s) * n;
    for (let y = Math.max(0, Math.floor(c)); y < Math.min(n, d); y++) for (let x = Math.floor(a); x < b; x++) fn(x, y);
  }

  /* Draws the map; budget is how many tiles may be painted now. Returns true when everything is there. */
  function draw(ctx, cam, st, W, H, budget, k = 1) {
    clock++;
    let whole = true;
    ctx.fillStyle = st.water; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = "low";   // better settings rebuild every tile for every frame; small views use the half-size copy
    for (const [z, alpha] of levels(cam, st)) {
      const n = 2 ** z, at = (v, c, half) => Math.round(((v / n - c) * cam.s + half) * k) / k;   // whole device pixels, or thin gaps show
      ctx.globalAlpha = alpha;
      cover(cam, z, W, H, (x, y) => {
        const t = tile(z, x, y);
        if (t.look !== st.id) {
          if (!loaded(t, st)) { whole = false; kinds(st).forEach((k) => load(t, k)); }
          else if (budget-- > 0) paint(t, st); else whole = false;
        }
        const X = at(x, cam.x, W / 2), Y = at(y, cam.y, H / 2), w = at(x + 1, cam.x, W / 2) - X, h = at(y + 1, cam.y, H / 2) - Y;
        if (t.pic) return ctx.drawImage(w * k < TS * 0.52 ? t.half || (t.half = half(t.pic)) : t.pic, X, Y, w, h);
        for (let up = 1; up < 5 && z - up >= 0; up++) {   // a piece of a wider tile until this one is here
          const m = 2 ** up, q = tiles.get(`${z - up}/${t.x >> up}/${y >> up}`);
          if (q && q.pic) { ctx.drawImage(q.pic, ((t.x % m) * TS) / m, ((y % m) * TS) / m, TS / m, TS / m, X, Y, w, h); return; }
        }
        ctx.fillStyle = st.land; ctx.fillRect(X, Y, w, h);
      });
    }
    ctx.globalAlpha = 1;
    return whole;
  }

  /* Loads and paints all a view needs, for the video */
  async function prepare(cam, st, W, H) {
    const list = [];
    for (const [z] of levels(cam, st)) cover(cam, z, W, H, (x, y) => list.push(tile(z, x, y)));
    await Promise.all(list.flatMap((t) => (t.look === st.id && t.got.vt ? [] : kinds(st).map((k) => (t.got[k] !== undefined && t.got[k] !== null ? null : load(t, k))))));
    for (const t of list) if (t.look !== st.id || !t.got.vt) paint(t, st);
  }

  /* A map picture has no see-through places. One that does was lost on the way (a phone short of graphics memory), so the helper paints it itself */
  function empty(pic) {
    const c = canvas(8, 8), g = c.getContext("2d"); g.clearRect(0, 0, 8, 8); g.drawImage(pic, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 200) return true;
    return false;
  }

  /* The page paints the tiles for the helpers, so nothing is painted twice */
  async function give(cams, st, W, H, off) {
    const seen = new Map();
    for (const cam of cams) for (const [z] of levels(cam, st)) cover(cam, z, W, H, (x, y) => { const n = 2 ** z; x = ((x % n) + n) % n; seen.set(`${z}/${x}/${y}`, [z, x, y]); });
    return Promise.all([...seen.values()].map(async ([z, x, y]) => {
      const t = tile(z, x, y);
      if (t.look !== st.id || !t.got.vt) {
        await Promise.all(kinds(st).map((k) => (t.got[k] !== undefined && t.got[k] !== null ? null : load(t, k))));
        if (off()) return null;
        if (t.look !== st.id || !t.got.vt) paint(t, st);
      }
      return { z, x, y, names: named(t), pic: await createImageBitmap(t.pic) };
    })).then((list) => list.filter(Boolean));
  }
  function take(list, st) {
    clock++; limit = Math.max(MT.tiles, list.length + 8);
    for (const o of list) { const t = tile(o.z, o.x, o.y); if (t.look === st.id || empty(o.pic)) { o.pic.close(); continue; } t.got = { vt: {}, dem: null, sat: null }; t.names = o.names; t.pic = fixed(o.pic); t.half = null; t.look = st.id; }
  }

  function count(cams, st, W, H) {
    const seen = new Set();
    for (const cam of cams) for (const [z] of levels(cam, st)) cover(cam, z, W, H, (x, y) => seen.add(`${z}/${x}/${y}`));
    return seen.size;
  }

  /* ---------- Place names ---------- */

  const RANK = { country: 1, state: 3, province: 3, city: 2, town: 4, island: 4, suburb: 5, quarter: 6, borough: 5, village: 6, neighbourhood: 7, hamlet: 8, isolated_dwelling: 9 };
  function names(cam, st, W, H, local) {
    const out = [];
    const [[z]] = levels(cam, st);
    cover(cam, z, W, H, (x, y) => {
      const t = tile(z, x, y);
      for (const n of named(t)) out.push({ ...n, text: local ? n.name : n.latin, key: n.latin + n.wx.toFixed(5), wx: n.wx + Math.floor(x / 2 ** z) });
    });
    return out.sort((a, b) => a.order - b.order);
  }
  function named(t) {
    if (t.names) return t.names;
    const L = t.got.vt && t.got.vt.place, z = t.z;
    if (!L) return [];
    return (t.names = L.feats.map((f) => {
        const [fx, fy] = first(L, f), name = prop(L, f, "name") || "", latin = prop(L, f, "name:en") || prop(L, f, "name_en") || prop(L, f, "name:latin") || name;
        const cls = prop(L, f, "class");
        return { name, latin, cls, order: (RANK[cls] ?? 8) * 100 + Number(prop(L, f, "rank") || 50), wx: (t.x + fx) / 2 ** z, wy: (t.y + fy) / 2 ** z, inside: fx >= 0 && fx < 1 && fy >= 0 && fy < 1 };
      }).filter((n) => n.inside && n.latin && n.order < 900 && n.cls !== "continent" && !(z > 6 && /state|province/.test(n.cls))));
  }

  MT.map = { blank, empty, world, draw, prepare, give, take, count, names, canvas, state, MAXS: VIEW * 2 ** (MAXZ + 1) };
})();
