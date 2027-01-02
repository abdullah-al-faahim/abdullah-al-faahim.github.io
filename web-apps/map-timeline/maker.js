/* Map timeline: turns a film into a video file.
   Several helpers (lib/film-worker.js) each draw and encode their own stretch. If that fails: the other kind of encoder, fewer helpers,
   and last the browser's recorder, which works everywhere but takes as long as the film. */
(() => {
  "use strict";
  const MT = (window.MT = window.MT || {}), BASE = "/web-apps/map-timeline/";
  const PHONE = matchMedia("(pointer: coarse)").matches;

  /* H.264 levels: the lowest one that holds this size and speed plays on the most phones */
  const LEVELS = [["1f", 108000, 3600], ["20", 216000, 5120], ["28", 245760, 8192], ["2a", 522240, 8704], ["32", 589824, 22080], ["33", 983040, 36864], ["34", 2073600, 36864]];
  async function settings(W, H, fps, rate) {
    if (!("VideoEncoder" in window) || !window.Worker || !window.OffscreenCanvas) return [];
    const blocks = Math.ceil(W / 16) * Math.ceil(H / 16), fit = LEVELS.filter(([, speed, size]) => blocks <= size && blocks * fps <= speed).map(([l]) => l), out = [];
    const names = [...fit.map((l) => "avc1.6400" + l), ...fit.map((l) => "avc1.4d00" + l), ...fit.map((l) => "avc1.42e0" + l), "vp09.00.51.08"];
    const ways = PHONE ? ["no-preference", "prefer-software"] : ["prefer-software", "no-preference"];   // on computers the graphics chip is busy drawing, so the processor encodes: measured faster
    for (const way of ways) for (const codec of names) {
      const o = { codec, width: W, height: H, bitrate: Math.round(W * H * fps * rate), framerate: fps, latencyMode: "quality", hardwareAcceleration: way, ...(codec.startsWith("avc") ? { avc: { format: "avc" } } : {}) };
      try { if ((await VideoEncoder.isConfigSupported(o)).supported) { out.push(o); break; } } catch { /* the next one */ }
    }
    return out;
  }

  /* The lettering, for the helpers: they cannot see the style sheets of the page */
  function lettering() {
    const list = [];
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      for (const r of rules) if (r instanceof CSSFontFaceRule) {
        const get = (k) => r.style.getPropertyValue(k), family = get("font-family").replace(/["']/g, "");
        if (!["Sora", "Instrument Serif", "Bebas Neue", "JetBrains Mono", "Caveat", "Hind Siliguri"].includes(family)) continue;
        const src = get("src").replace(/url\((["']?)(.*?)\1\)/g, (_, q, u) => `url("${new URL(u, sheet.href || location.href)}")`);
        list.push({ family, src, more: { weight: get("font-weight") || "400", ...(get("unicode-range") ? { unicodeRange: get("unicode-range") } : {}) } });
      }
    }
    return list;
  }
  const script = (name) => { const s = [...document.scripts].find((x) => x.src.includes(`${BASE}${name}.js`)); return s ? s.src : BASE + name + ".js"; };

  /* The helpers all draw the same way, because the processor and the graphics chip round colours a little differently and that would show where two stretches meet.
     Computers use the graphics chip. Phones use the processor: fetching pictures from their graphics chip is slow, and some drivers leave rubbish in them */
  const chip = () => { try { return !PHONE && !!new OffscreenCanvas(1, 1).getContext("webgl", { failIfMajorPerformanceCaveat: true }); } catch { return false; } };

  const team = () => {
    const cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 8;
    if (memory <= 2 || cores < 3) return 1;
    if (PHONE) return memory <= 3 ? 2 : memory <= 4 || cores < 8 ? 3 : 4;
    return cores < 10 ? 3 : cores < 12 ? 4 : 5;
  };

  /* Draws and encodes the film; gives back the pieces in order */
  function run(job, config, count, progress, busy) {
    const frames = Math.round(job.film.T * job.fps), length = Math.max(job.fps, Math.ceil(frames / (count * 4))), parts = [], chunks = [], crew = [];
    for (let i = 0; i < frames; i += length) parts.push({ job: "part", from: i, to: Math.min(frames, i + length) });
    if (parts.length > 1 && parts[parts.length - 1].to - parts[parts.length - 1].from < job.fps / 2) { const x = parts.pop(); parts[parts.length - 1].to = x.to; }
    let over = false, line = Promise.resolve();
    /* Who paints the map: the page, with the graphics chip. On phones one more helper, as fetching pictures back from a phone's graphics chip is slow */
    const asked = new Map(); let painter = null, failed = 0;
    const give = (p) => (painter ? new Promise((r) => { asked.set(p.from, r); painter.postMessage({ job: "paint", ask: p.from, from: p.from, to: p.to }); }) : job.film.give(p.from / job.fps, p.to / job.fps, () => over));
    const tilesFor = (p) => (p.list = p.list || (line = line.then(() => (over ? [] : give(p))).catch(() => [])));
    let drawn = 0, left = count, head = null, heard = performance.now();
    return new Promise((done, fail) => {
      const stop = (f, v) => { over = true; clearInterval(watch); crew.forEach((w) => w.terminate()); f(v); };
      let tick = performance.now();
      const watch = setInterval(() => {
        const now = performance.now(); if (now - tick > 4000) heard = now; tick = now;   // the phone was asleep: that is not the helpers' fault
        if (busy.off) stop(fail, new Error("cancelled")); else if (now - heard > 60000) stop(fail, new Error("no answer"));
      }, 150);
      const start = (w, more) => w.postMessage({ job: "start", config, fps: job.fps, scripts: ["map", "scene"].map(script), tiles: PHONE ? 26 : 48, icons: MT.icons, fonts: job.fonts, settings: job.settings, trips: job.trips, journey: { stops: job.journey.stops, places: job.journey.places }, words: job.words, ...more });
      if (PHONE && count > 1 && job.film.moving) {
        painter = new Worker(job.worker); painter.now = Infinity; crew.push(painter);
        painter.onerror = (e) => { e.preventDefault(); stop(fail, new Error(e.message || "painter")); };
        painter.onmessage = ({ data: d }) => { heard = performance.now(); if (d.kind === "tiles") { failed = d.failed; asked.get(d.ask)(d.list); } else if (d.kind === "failed") stop(fail, new Error(d.why)); };
        start(painter, { painter: true, soft: true });
      }
      for (let i = 0; i < count; i++) {
        const w = new Worker(job.worker);
        w.now = Infinity; crew.push(w);
        w.onerror = (e) => { e.preventDefault(); stop(fail, new Error(e.message || "helper")); };
        w.onmessage = ({ data: d }) => {
          heard = performance.now();
          if (d.kind === "next") {
            const p = parts.shift(); w.now = p ? p.from : Infinity;
            if (!p) w.postMessage({ job: "end" });
            else tilesFor(p).then((list) => { if (MT.map.state.failed + failed > 12) return stop(fail, new Error("offline")); heard = performance.now(); w.postMessage({ job: "part", from: p.from, to: p.to, tiles: list }, list.map((t) => t.pic)); });
            if (parts[0]) tilesFor(parts[0]);   // the next stretch is made ready meanwhile
          }
          else if (d.kind === "chunk") {
            if (d.head) {
              const same = (a, b) => !a === !b && (!a || (a.length === b.length && a.every((v, k) => v === b[k])));
              if (!head) head = d.head; else if (!same(head.description, d.head.description)) return stop(fail, new Error("the pieces do not match"));
            }
            chunks.push(d);
          } else if (d.kind === "drawn") progress(++drawn / frames);
          else if (d.kind === "view") { if (crew.every((o) => o.now >= w.now)) progress(drawn / frames, d.view); else d.view.close(); }
          else if (d.kind === "failed") stop(fail, new Error(d.why));
          else if (d.kind === "done" && !--left) { if (chunks.length !== frames) stop(fail, new Error(`${chunks.length} of ${frames} pictures`)); else stop(done, { head, chunks: chunks.sort((a, b) => a.at - b.at) }); }
        };
        start(w, { base: job.base, soft: job.soft });
      }
    });
  }

  async function sound(buffer) {   // the music, encoded for the file
    if (!buffer || !("AudioEncoder" in window)) return null;
    let config = null;
    for (const codec of ["mp4a.40.2", "opus"]) { const o = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }; try { if ((await AudioEncoder.isConfigSupported(o)).supported) { config = o; break; } } catch { /* the next one */ } }
    if (!config) return null;
    const list = []; let broke = null;
    const enc = new AudioEncoder({ output: (chunk, meta) => list.push([chunk, meta]), error: (e) => { broke = e; } }), n = 4800, l = buffer.getChannelData(0), r = buffer.getChannelData(1);
    enc.configure(config);
    for (let i = 0; i < l.length && !broke; i += n) {
      const k = Math.min(n, l.length - i), d = new Float32Array(k * 2);
      d.set(l.subarray(i, i + k)); d.set(r.subarray(i, i + k), k);
      const a = new AudioData({ format: "f32-planar", sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data: d });
      enc.encode(a); a.close();
    }
    if (!broke) await enc.flush();
    if (broke) throw broke;
    enc.close();
    return { codec: config.codec === "opus" ? "opus" : "aac", list };
  }

  async function record(job, tune, progress, busy) {   // browsers without a video encoder: film the canvas while it plays
    const type = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x));
    if (!type) throw new Error("no recorder");
    const f = job.film, cv = MT.map.canvas(f.W, f.H), g = cv.getContext("2d", { alpha: false }), stopped = () => { if (busy.off) throw new Error("cancelled"); };
    for (let t = 0; t < f.T; t += f.moving ? 0.5 : f.T) { stopped(); await f.prepare(t); progress((t / f.T) * 0.3); }
    const stream = cv.captureStream(30);
    let ac = null;
    if (tune) { ac = new AudioContext(); const s = ac.createBufferSource(), d = ac.createMediaStreamDestination(); s.buffer = tune; s.connect(d); stream.addTrack(d.stream.getAudioTracks()[0]); s.start(); }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [], end = new Promise((r) => { rec.onstop = r; });
    rec.ondataavailable = (e) => parts.push(e.data);
    f.draw(g, 0); rec.start(500);
    const t0 = performance.now();
    for (let t = 0; t < f.T && !busy.off; t = (performance.now() - t0) / 1000) { f.draw(g, t, 1, 2); progress(0.3 + (t / f.T) * 0.7, cv); await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 60); }); }   // the timer: a page in the background gets no animation frames
    rec.stop(); await end; if (ac) ac.close();
    stopped();
    return new Blob(parts, { type: type.split(";")[0] });
  }

  /* job: { film, settings, trips, journey, words, fps, worker }; music gives the sound, or null */
  async function make(job, music, progress, busy) {
    const { film: f, fps } = job, tried = [];
    let tune = null, voice = null;
    if (music) { try { tune = await music(); voice = await sound(tune); } catch (e) { tried.push("music: " + e.message); } }   // a video without its music is better than none; the page says so
    const only = !!tune && !voice;   // this browser can only record sound: then the recorder goes first
    if (only) { try { return { blob: await record(job, tune, progress, busy), how: "recorder", tried }; } catch (e) { if (busy.off) throw new Error("cancelled"); tried.push("recorder: " + e.message); tune = null; } }
    const silent = !!music && !voice;
    const ways = job.slow ? [] : await settings(f.W, f.H, fps, job.settings.theme.startsWith("sat") ? 0.2 : 0.16);
    job.fonts = lettering(); job.soft = job.soft ?? !chip();
    if (!f.moving && ways.length) {   // the map stands still: drawn once here, used by every helper
      await f.prepare(0); f.draw(MT.map.canvas(f.W, f.H).getContext("2d", { alpha: false }), 0);
      job.base = await f.share();
    }
    /* The full team first. Some devices cannot run that many encoders at once: then the other kind of encoder, then a pair, then one helper alone */
    const size = team(), plan = [...new Set([size, Math.min(2, size), 1])].flatMap((n) => ways.map((c) => [c, n]));
    for (const [config, count] of plan) {
      try {
        const { head, chunks } = await run(job, config, count, progress, busy);
        const { Muxer, ArrayBufferTarget } = await import(BASE + "lib/mp4-muxer.mjs"), v = voice;
        const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: "in-memory", video: { codec: config.codec.startsWith("avc") ? "avc" : "vp9", width: f.W, height: f.H, frameRate: fps }, ...(v ? { audio: { codec: v.codec, sampleRate: 48000, numberOfChannels: 2 } } : {}) });
        chunks.forEach((c, i) => mux.addVideoChunkRaw(new Uint8Array(c.data), c.type, c.at, c.long || Math.round(1e6 / fps), i ? undefined : { decoderConfig: head }));
        if (v) v.list.forEach(([c, m]) => mux.addAudioChunk(c, m));
        mux.finalize();
        return { blob: new Blob([mux.target.buffer], { type: "video/mp4" }), how: `${config.codec} ${config.hardwareAcceleration} x${count}`, tried, silent };
      } catch (e) {
        if (busy.off || e.message === "cancelled") throw new Error("cancelled");
        if (e.message === "offline") throw e;
        tried.push(`${config.codec} ${config.hardwareAcceleration} x${count}: ${e.message}`); console.warn("Map timeline:", tried[tried.length - 1]);
        progress(0);
      }
    }
    return { blob: await record(job, tune, progress, busy), how: "recorder", tried, silent: !!music && !tune };
  }

  /* The largest size up to the chosen one that this device can save as H.264, which every phone and app plays */
  async function best(S) {
    const sizes = ["1440", "1080", "720"], from = Math.max(0, sizes.indexOf(String(S.quality)));
    for (const quality of sizes.slice(from)) { const [W, H] = MT.scene.size({ ...S, quality }), [c] = await settings(W, H, Number(S.fps), 0.16); if (c && c.codec.startsWith("avc")) return quality; }
    return S.quality;
  }

  MT.maker = { make, best, PHONE };
})();
