/* Map timeline: a helper that draws and encodes one stretch of the film at a time, away from the page.
   maker.js starts several of these, so the film is made on several processor cores at once. */
"use strict";
self.window = self;

let film, soft, canvas, ctx, enc, config, fps, broke = null, desc = "", out = 0, last = -1, chain = Promise.resolve();
const say = (kind, more = {}, move = []) => self.postMessage({ kind, ...more }, move);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function start(d) {
  self.MT = { tiles: d.tiles, soft: d.soft };
  importScripts(...d.scripts);
  MT.icons = d.icons;
  await Promise.all(d.fonts.map(async (f) => { try { const face = new FontFace(f.family, f.src, f.more); await face.load(); self.fonts.add(face); } catch { /* the next lettering in the list is used */ } }));
  film = MT.scene.create(d.settings, d.trips, d.journey, d.words);
  if (d.base) film.adopt(d.base);
  ({ fps, config, soft } = d);
  if (d.painter) return;
  canvas = new OffscreenCanvas(film.W, film.H);
  ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: d.soft });
  enc = new VideoEncoder({
    output(chunk, meta) {
      const data = new ArrayBuffer(chunk.byteLength), c = meta && meta.decoderConfig, more = {};
      chunk.copyTo(data); out++;
      if (c && !desc) {
        const s = c.colorSpace, bytes = c.description ? new Uint8Array(ArrayBuffer.isView(c.description) ? c.description.buffer.slice(c.description.byteOffset, c.description.byteOffset + c.description.byteLength) : c.description.slice(0)) : null;
        desc = "sent";
        more.head = { codec: c.codec, codedWidth: c.codedWidth, codedHeight: c.codedHeight, description: bytes, colorSpace: s ? { primaries: s.primaries, transfer: s.transfer, matrix: s.matrix, fullRange: s.fullRange } : undefined };
      }
      say("chunk", { type: chunk.type, at: chunk.timestamp, long: chunk.duration, data, ...more }, [data]);
    },
    error(e) { broke = e; },
  });
  enc.configure(config);
  say("next");
}

/* The picture as a video frame, in the usual colours of HD video (BT.709, limited range). Browsers do this step in different ways, some with a range that other apps
   show too dark or too pale; done here it is the same everywhere. */
let nv12 = null;
function frame(more) {
  if (!soft) return new VideoFrame(canvas, more);
  const W = canvas.width, H = canvas.height, p = new Uint32Array(ctx.getImageData(0, 0, W, H).data.buffer), out = (nv12 = nv12 || new Uint8Array((W * H * 3) / 2));
  let uv = W * H;
  for (let y = 0; y < H; y += 2) {
    let a = y * W, b = a + W;
    for (const end = b; a < end; a += 2, b += 2) {
      const c0 = p[a], c1 = p[a + 1], c2 = p[b], c3 = p[b + 1];
      const r0 = c0 & 255, g0 = (c0 >> 8) & 255, b0 = (c0 >> 16) & 255, r1 = c1 & 255, g1 = (c1 >> 8) & 255, b1 = (c1 >> 16) & 255;
      const r2 = c2 & 255, g2 = (c2 >> 8) & 255, b2 = (c2 >> 16) & 255, r3 = c3 & 255, g3 = (c3 >> 8) & 255, b3 = (c3 >> 16) & 255;
      out[a] = (11966 * r0 + 40254 * g0 + 4064 * b0 + 1081344) >> 16; out[a + 1] = (11966 * r1 + 40254 * g1 + 4064 * b1 + 1081344) >> 16;
      out[b] = (11966 * r2 + 40254 * g2 + 4064 * b2 + 1081344) >> 16; out[b + 1] = (11966 * r3 + 40254 * g3 + 4064 * b3 + 1081344) >> 16;
      const r = r0 + r1 + r2 + r3, g = g0 + g1 + g2 + g3, l = b0 + b1 + b2 + b3;
      out[uv++] = (-6596 * r - 22189 * g + 28784 * l + 33685504) >> 18; out[uv++] = (28784 * r - 26145 * g - 2639 * l + 33685504) >> 18;
    }
  }
  return new VideoFrame(out, { ...more, format: "NV12", codedWidth: W, codedHeight: H, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } });
}

/* Waits for the encoder, but never for ever: some phones accept a film and then go quiet */
async function room(most) {
  let seen = out, idle = 0;
  while (enc.encodeQueueSize > most) {
    if (broke) throw broke;
    const a = performance.now();
    await wait(1);
    if (out !== seen) { seen = out; idle = 0; } else if ((idle += Math.min(200, performance.now() - a)) > 12000) throw new Error("the encoder is stuck");   // at most 200 ms a turn: a phone that slept is not stuck
  }
}

async function part({ from, to, tiles }) {
  if (tiles.length) film.take(tiles);
  if (from !== last && from) { await film.prepare(from / fps); await film.warm(from / fps); }   // place names fade in as they did in the stretch before
  for (let i = from; i < to; i++) {
    const t = i / fps;
    await film.prepare(t);
    if (film.moving && i % fps === 0) film.prepare(Math.min(film.T, t + 1.2)).catch(() => 0);
    film.draw(ctx, t);
    if (broke) throw broke;
    const shot = frame({ timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(shot, { keyFrame: i === from || (i - from) % (fps * 2) === 0 }); shot.close();
    if ((i - from) % 15 === 0) {
      const s = new OffscreenCanvas(Math.round(film.W / 3), Math.round(film.H / 3));
      s.getContext("2d").drawImage(canvas, 0, 0, s.width, s.height);
      const view = s.transferToImageBitmap();
      say("view", { at: i, view }, [view]);
    }
    say("drawn");
    await room(4);
  }
  last = to;
  say("next");
}

async function paint({ ask, from, to }) {   // the helper that only paints the map, for the others
  const list = await film.give(from / fps, to / fps, () => false);
  say("tiles", { ask, list, failed: MT.map.state.failed }, list.map((t) => t.pic));
}

async function end() {
  const seen = enc.flush();
  await Promise.race([seen, wait(20000).then(() => { throw new Error("the encoder did not finish"); })]);
  if (broke) throw broke;
  enc.close();
  say("done");
}

const JOBS = { start, part, paint, end };
self.onmessage = ({ data }) => { chain = chain.then(() => JOBS[data.job](data)).catch((e) => say("failed", { why: String((e && e.message) || e) })); };
