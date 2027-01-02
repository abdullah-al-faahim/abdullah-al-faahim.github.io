/* Map timeline: the editor. Keeps the settings, plays the preview and writes the video. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id), root = $("mt"), D = JSON.parse($("mtData").textContent), TXT = D.text;
  const { trips: TR, map: M, scene: SC } = window.MT, BASE = "/web-apps/map-timeline/";
  window.MT.icons = D.icons;
  const all = (q, el = root) => [...el.querySelectorAll(q)];
  const fill = (t, o) => String(t || "").replace(/\{(\w+)\}/g, (_, k) => o[k] ?? "");
  const icon = (n) => `<svg viewBox="0 0 256 256" aria-hidden="true"><path d="${D.icons[n]}"/></svg>`;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };

  /* ---------- Settings ---------- */

  const LOOKS = {
    wander: { theme: "forest", palette: "rainbow", font: "classic", layout: "classic", camera: "whole", line: "solid", marker: "dot", glow: 80, width: 7, colorBy: "trip" },
    signature: { theme: "violet", palette: "neon", font: "modern", layout: "card", camera: "grow", line: "solid", marker: "dot", glow: 100, width: 6, colorBy: "blend" },
    nightdrive: { theme: "midnight", palette: "ocean", font: "modern", layout: "minimal", camera: "follow", line: "solid", marker: "arrow", glow: 90, width: 8, colorBy: "blend" },
    atlas: { theme: "atlas", palette: "ink", font: "elegant", layout: "poster", camera: "grow", line: "dashed", marker: "auto", glow: 45, width: 6, colorBy: "trip" },
    orbit: { theme: "satellite", palette: "rainbow", font: "classic", layout: "minimal", camera: "drift", line: "solid", marker: "dot", glow: 70, width: 6, colorBy: "trip" },
    picnic: { theme: "pastel", palette: "candy", font: "hand", layout: "card", camera: "grow", line: "dotted", marker: "auto", glow: 60, width: 8, colorBy: "trip" },
    drafting: { theme: "blueprint", palette: "chalk", font: "mono", layout: "poster", camera: "whole", line: "solid", marker: "arrow", glow: 25, width: 4, colorBy: "day" },
    gala: { theme: "noir", palette: "gold", font: "poster", layout: "classic", camera: "whole", line: "solid", marker: "dot", glow: 80, width: 5, colorBy: "blend" },
  };
  const START = {
    look: "", land: "", water: "", roads: true, borders: true, labels: "lit", names: "english", relief: 100, texture: 60, fade: 85, color: "#ffcf5c", trail: 85, markerSize: 100, gain: true, zoom: 0,
    title: String(D.start.title || ""), subtitle: String(D.start.subtitle || ""), textSize: 100, textColor: "", counter: true, date: true, progress: true, unit: "km", lang: "en",
    format: "9:16", quality: "1080", fps: "30", length: Math.min(60, Math.max(8, Number(D.start.length) || 15)), pace: "even", end: true, hide: true, radius: 0.8, minKm: 0.5, from: "", to: "", skip: [],
  };
  const NUMBERS = new Set(["relief", "texture", "fade", "trail", "markerSize", "zoom", "textSize", "length", "radius", "minKm", "width", "glow"]);
  const first = LOOKS[D.start.look] ? D.start.look : "wander";
  const S = { ...START, ...LOOKS[first], look: first, ...(store.get("map-timeline-look") || {}), from: "", to: "", skip: [], photo: null };
  const keep = () => { const { from, to, skip, photo, ...look } = S; store.set("map-timeline-look", look); };

  /* ---------- State ---------- */

  let journey = { trips: [], spots: [] }, source = "", film = null, now = 0, playing = false, dirty = true, whole = false, busy = null, seenTime = 0;
  const app = root.querySelector(".mt-app"), view = $("mtView"), ctx = view.getContext("2d"), screen = $("mtScreen");
  const song = { audio: null, file: null, buffer: null };

  function fonts() {   // canvas text needs the lettering to be there before it is drawn
    const words = `${S.title} ${S.subtitle} 0123456789`, bangla = S.lang === "bn" || /[\u0980-\u09ff]/.test(words);   // its font is large, so only when used
    return Promise.all(['700 40px "Sora"', '600 40px "Sora"', '400 40px "Instrument Serif"', '400 40px "Bebas Neue"', '700 40px "JetBrains Mono"', '700 40px "Caveat"', bangla && '700 40px "Hind Siliguri"'].filter(Boolean).map((f) => document.fonts.load(f, bangla ? words + " কমবদন" : words).catch(() => 0)));
  }

  const told = () => ({ stops: journey.stops, places: TR.own(journey, S) });   // what the film needs besides the trips
  const make = (extra) => SC.create({ ...S, ...extra }, TR.pick(journey, S), told(), S.lang === "bn" ? D.card_bn : D.card);

  let waiting = 0;
  function rebuild() { if (!waiting) waiting = requestAnimationFrame(() => { waiting = 0; build(); }); }
  function build() {
    if (busy) return;
    film = make();
    now = Math.min(now, film.T); $("mtTime").max = film.T;
    fit(); found(); dirty = true; tick();
  }

  let ease = 1;   // a slow computer plays the preview with fewer dots; a paused picture is always sharp
  function fit() {
    if (!film) return;
    const box = screen.getBoundingClientRect(), q = Math.min(box.width / film.W, box.height / film.H), w = Math.max(60, film.W * q), h = Math.max(60, film.H * q);
    const dense = Math.min(devicePixelRatio || 1, 2, film.W / w) * (playing ? ease : 1), W = Math.round(w * dense), H = Math.round(h * dense);
    view.style.width = w + "px"; view.style.height = h + "px";
    if (view.width !== W || view.height !== H) { view.width = W; view.height = H; dirty = true; }
  }

  /* ---------- Preview ---------- */

  let asked = 0, before = 0, inView = true, cost = 0;
  function tick() { if (!asked) asked = requestAnimationFrame(frame); }
  function frame(time) {
    asked = 0;
    if (!film || busy) return;
    const step = Math.min(0.1, (time - before) / 1000 || 0);
    before = time;
    if (playing) { now += step; if (now >= film.T) { now = 0; sound(); } }
    if (playing || dirty || !whole) {
      const t0 = performance.now();
      whole = film.draw(ctx, now, view.width / film.W, playing ? 2 : 4);
      cost += (performance.now() - t0 - cost) * 0.12;
      if (playing && whole && cost > 26 && ease > 0.5) { ease = Math.max(0.5, ease - 0.15); cost = 18; fit(); }
      dirty = false; seenTime = now;
      $("mtWait").hidden = whole;
      $("mtTime").value = now; $("mtClock").textContent = `0:${String(Math.floor(now)).padStart(2, "0")}`;
      if (M.state.failed > 12 && !whole) say(TXT.offline, true);
    }
    if ((playing || !whole) && inView) tick();
  }
  function play(on) {
    playing = on; before = performance.now(); fit();
    $("mtPlay").innerHTML = icon(on ? "pause" : "play"); $("mtPlay").setAttribute("aria-label", on ? TXT.pause : TXT.play);
    sound(); tick();
  }
  function sound() {
    if (!song.audio) return;
    if (!playing) return song.audio.pause();
    song.audio.currentTime = Math.min(song.audio.duration || 0, Number($("mtTuneFrom").value) + now); song.audio.play().catch(() => 0);
  }
  $("mtPlay").onclick = () => play(!playing);
  $("mtTime").oninput = (e) => { now = Number(e.target.value); dirty = true; if (playing) sound(); tick(); };
  view.onclick = () => play(!playing);
  new ResizeObserver(() => { fit(); tick(); }).observe(screen);
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) { before = performance.now(); tick(); } else if (song.audio) song.audio.pause(); }).observe(view);

  /* ---------- Controls ---------- */

  const say = (text, bad) => { $("mtSay").textContent = text || ""; $("mtSay").hidden = !text; $("mtSay").className = bad ? "bad" : ""; };
  const SHOW = { zoom: (v) => (v > 0 ? "+" : "") + Math.round(v * 100) + "%", length: (v) => v + " s", radius: (v) => (film ? film.dist(v, 1) : v), minKm: (v) => (film ? film.dist(v, 1) : v), width: (v) => v };

  function paint() {   // the controls follow the settings
    const st = SC.THEMES[S.theme];
    app.style.setProperty("--lit", S.land || (st.sat ? "#2f4a3c" : st.glow ? st.land : st.water)); app.style.setProperty("--lit2", st.glow && !st.sat ? st.shore : "#6b4aff");
    for (const el of all("[data-set]")) {
      const k = el.dataset.set, v = S[k];
      if (el.type === "radio") el.checked = el.value === String(v);
      else if (el.type === "checkbox") el.checked = !!v;
      else if (el.type === "color") el.value = v || { land: st.land, water: st.water, textColor: st.ink }[k] || "#ffffff";
      else if (el !== document.activeElement || el.type === "range") el.value = v;
    }
    for (const o of all("[data-out]")) { const k = o.dataset.out; o.textContent = (SHOW[k] || ((v) => v + "%"))(S[k]); }
    for (const el of all("[data-map]")) el.hidden = !!st.sat;   // these change the drawn maps only
    for (const el of all("[data-if]")) el.hidden = !S[el.dataset.if];
    all("[data-one]")[0].hidden = S.palette !== "one";
    $("mtPhoto").hidden = S.marker !== "photo";
  }

  function set(k, v) {
    if (S[k] === v) return;
    S[k] = v;
    if (k === "look") { Object.assign(S, LOOKS[v], { land: "", water: "", textColor: "" }); play(true); now = 0; }
    else if (LOOKS[S.look] && k in LOOKS[S.look]) S.look = "";
    if (k === "theme") { S.land = S.water = S.textColor = ""; }
    if (k === "camera" || k === "pace") { now = 0; play(true); }
    if (["title", "subtitle", "lang"].includes(k)) fonts().then(() => { dirty = true; tick(); });
    if (k === "font" || k === "marker" || k === "layout") now = Math.max(now, 1.2);
    keep(); paint(); rebuild();
  }
  root.addEventListener("input", (e) => {
    const el = e.target, k = el.dataset.set;
    if (el.dataset.way) { S.skip = all("[data-way]").filter((x) => !x.checked).map((x) => x.dataset.way); return rebuild(); }
    if (k) set(k, el.type === "checkbox" ? el.checked : NUMBERS.has(k) ? Number(el.value) : el.value);
  });
  $("mtOwn").onclick = () => { S.land = S.water = ""; keep(); paint(); rebuild(); };
  $("mtInk").onclick = () => { S.textColor = ""; keep(); paint(); rebuild(); };
  $("mtShuffle").onclick = () => {
    const any = (o, not = []) => { const k = Object.keys(o).filter((x) => !not.includes(x)); return k[Math.floor(Math.random() * k.length)]; };
    const theme = any(SC.THEMES, [S.theme]), light = !SC.THEMES[theme].glow, dark = ["ink", "candy", "brand"];
    Object.assign(S, { look: "", theme, land: "", water: "", textColor: "", palette: any(SC.PALETTES, light ? Object.keys(SC.PALETTES).filter((p) => !dark.includes(p)) : dark), font: any(SC.FONTS), layout: any(D.names.layouts), camera: any(D.names.cameras),
      line: any({ solid: 1, dashed: 1, dotted: 1, x: 1 }).replace("x", "solid"), marker: any({ dot: 1, arrow: 1, auto: 1 }), glow: 40 + Math.floor(Math.random() * 13) * 5, width: 4 + Math.floor(Math.random() * 6), colorBy: any({ trip: 1, blend: 1, day: 1 }) });
    now = 0; play(true); keep(); paint(); rebuild();
  };

  const tabs = all('[role="tab"]');
  const show = (tab) => { tabs.forEach((t) => { const on = t === tab; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; $(t.getAttribute("aria-controls")).hidden = !on; }); };
  /* Phones: like a video editor, with the picture and the main button on top and the tabs at the thumb */
  const small = matchMedia("(max-width: 860px), (max-height: 500px)"), stage = root.querySelector(".mt-stage"), saving = root.querySelector(".mt-save");
  function place() {
    const top = root.querySelector(".mt-shape");
    if (small.matches) { stage.prepend(top); top.append($("mtGo")); root.querySelector(".mt-play").append($("mtShot")); stage.append(saving); }
    else { stage.append(top); saving.append($("mtGo"), $("mtShot")); root.querySelector(".mt-panel").append(saving); }
  }
  small.addEventListener("change", place); place();
  const toPane = () => { if (small.matches) window.scrollTo({ top: app.getBoundingClientRect().top + scrollY, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };

  tabs.forEach((t, i) => {
    t.onclick = () => { show(t); toPane(); };
    t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; show(n); n.focus(); } };
  });

  /* ---------- Small pictures on the choices ---------- */

  function mapPic(theme, pal, h = 66) {
    const t = SC.THEMES[theme], c = SC.PALETTES[pal] || SC.PALETTES[t.palette], g = "g" + theme + h;
    const base = t.sat ? `<defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#3c5a3a"/><stop offset=".5" stop-color="#5c6a48"/><stop offset="1" stop-color="#27442f"/></linearGradient></defs><rect width="100" height="${h}" fill="url(#${g})"/>` : `<rect width="100" height="${h}" fill="${t.land}"/><path d="M0 0h42c-6 14-20 18-26 30S6 ${h * 0.7} 0 ${h * 0.8}z" fill="${t.wood}"/><path d="M70 0h30v24c-14 2-26-8-30-24z" fill="${t.grass}"/>`;
    const water = t.sat ? "#132c3a" : t.water, road = t.road.slice(0, 7);
    return `<svg viewBox="0 0 100 ${h}" preserveAspectRatio="xMidYMid slice">${base}<path d="M58 -4C50 ${h * 0.22} 78 ${h * 0.36} 66 ${h * 0.6}S84 ${h * 0.9} 78 ${h + 6}h36V${h * 0.5}C96 ${h * 0.4} 84 ${h * 0.2} 72 -4z" fill="${water}" stroke="${t.sat ? "none" : t.shore}" stroke-opacity=".6"/>${t.dim ? `<rect width="100" height="${h}" fill="#040a16" opacity=".5"/>` : ""}<path d="M0 ${h * 0.55}C24 ${h * 0.5} 34 ${h * 0.8} 60 ${h}M30 0c4 ${h * 0.4} 20 ${h * 0.4} 30 ${h * 0.5}" fill="none" stroke="${road}" stroke-opacity=".45" stroke-width="1"/>
      <g fill="none" stroke-linecap="round" stroke-width="3"><path d="M14 ${h * 0.84}C20 ${h * 0.5} 40 ${h * 0.62} 46 ${h * 0.36}" stroke="${c[0]}"/><path d="M46 ${h * 0.36}C52 ${h * 0.1} 70 ${h * 0.3} 84 ${h * 0.16}" stroke="${c[1 % c.length]}"/></g><circle cx="46" cy="${h * 0.36}" r="4" fill="#fff"/></svg>`;
  }
  const frameOf = (inner) => `<svg viewBox="0 0 60 84"><rect x="12" y="6" width="36" height="72" rx="5" fill="#fff"/><g fill="currentColor" stroke="none">${inner}</g></svg>`;
  const LAYOUT = {
    classic: '<rect x="18" y="12" width="24" height="7" rx="2"/><rect x="23" y="22" width="14" height="3" rx="1.5" opacity=".5"/><rect x="19" y="63" width="22" height="4" rx="2"/><rect x="23" y="70" width="14" height="2" rx="1" opacity=".5"/>',
    poster: '<path d="M15 9h30v66H15z" fill="none" stroke="currentColor" stroke-opacity=".4"/><rect x="18" y="13" width="22" height="8" rx="2"/><rect x="18" y="66" width="7" height="5" rx="1"/><rect x="27" y="66" width="7" height="5" rx="1"/><rect x="36" y="66" width="6" height="5" rx="1"/>',
    minimal: '<rect x="16" y="60" width="11" height="3" rx="1.5" opacity=".5"/><rect x="16" y="65" width="17" height="6" rx="2"/><rect x="36" y="68" width="8" height="3" rx="1.5" opacity=".5"/>',
    card: '<rect x="15" y="56" width="30" height="19" rx="4" opacity=".18"/><rect x="18" y="60" width="14" height="4" rx="2"/><rect x="31" y="65" width="11" height="4" rx="2"/><rect x="18" y="71" width="24" height="1.6" rx=".8"/>',
  };
  const LINE = (d, w = 3) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`;
  const CAMERA = {
    whole: LINE("M10 60C20 30 34 56 50 22") + '<rect x="5" y="12" width="50" height="60" rx="4" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="2"/>',
    grow: LINE("M10 62C20 34 34 56 50 22") + '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="50" width="16" height="22" rx="3"/><rect x="5" y="34" width="30" height="38" rx="3" opacity=".6"/><rect x="5" y="12" width="50" height="60" rx="3" opacity=".3"/></g>',
    follow: LINE("M10 62C20 34 34 56 50 22") + '<rect x="22" y="34" width="20" height="26" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="32" cy="46" r="3.6" fill="currentColor"/>',
    drift: LINE("M10 60C20 30 34 56 50 22") + '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="18" y="28" width="24" height="28" rx="3"/><path d="M18 28 5 12M42 28 55 12M18 56 5 72M42 56l13 16" opacity=".5"/></g>',
  };
  const FACE = { classic: '400 27px "Instrument Serif"', modern: '700 20px Sora', elegant: 'italic 400 27px "Instrument Serif"', poster: '400 30px "Bebas Neue"', mono: '700 18px "JetBrains Mono"', hand: '700 27px Caveat' };
  for (const i of all("[data-pic]")) {
    const [kind, v] = i.dataset.pic.split(":");
    if (kind === "theme") i.innerHTML = mapPic(v);
    else if (kind === "look") i.innerHTML = mapPic(LOOKS[v].theme, LOOKS[v].palette, 118);
    else if (kind === "palette") {
      const c = SC.PALETTES[v];
      i.innerHTML = c ? `<svg viewBox="0 0 100 66" preserveAspectRatio="xMidYMid slice"><rect width="100" height="66" fill="${["ink", "candy", "brand"].includes(v) ? "#f1ede4" : "#171329"}"/>${c.slice(0, 5).map((x, k, l) => `<path d="M12 ${33 + (k - (l.length - 1) / 2) * 9}c22-14 50 14 76 0" fill="none" stroke="${x}" stroke-width="4.5" stroke-linecap="round"/>`).join("")}</svg>`
        : `<svg viewBox="0 0 100 66"><path d="M14 33c22-16 50 16 72 0" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"${v === "auto" ? ' stroke-dasharray="1 9"' : ""}/></svg>`;
    } else if (kind === "font") { i.style.font = FACE[v]; i.textContent = v === "elegant" ? "Aa 248" : v === "classic" ? "Aa" : "Aa 24"; if (v === "classic") i.innerHTML = 'Aa&nbsp;<b style="font:700 18px Sora">24</b>'; if (v === "elegant") i.style.fontStyle = "normal"; i.style.display = "flex"; i.style.justifyContent = "center"; i.style.alignItems = "center"; }
    else if (kind === "layout") i.innerHTML = frameOf(LAYOUT[v]);
    else if (kind === "camera") i.innerHTML = `<svg viewBox="0 0 60 84">${CAMERA[v]}</svg>`;
    else if (kind === "marker") i.innerHTML = D.icons[v] ? icon(v) : { dot: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="#fff" stroke="currentColor" stroke-width="4"/></svg>', arrow: '<svg viewBox="0 0 24 24"><path d="M21 12 4 20l3-8-3-8z"/></svg>', auto: icon("bus"), photo: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="10" r="3.4"/><path d="M6 18.4a6.6 6.6 0 0 1 12 0A9 9 0 0 1 12 21a9 9 0 0 1-6-2.6z"/></svg>' }[v];
  }

  /* ---------- Trips: files, samples and typed routes ---------- */

  function use(j, from) {
    stops = lists[from] ? lists[from]() : [];
    journey = from === "hand" || from === "tour" ? TR.byHand(stops) : { ...j, places: stops }; j = journey; source = from; now = 0;
    S.from = S.to = ""; S.skip = [];
    const days = j.trips.map((t) => t.day).filter(Boolean).sort(), ways = new Set(j.trips.map((t) => t.mode)), hand = !!j.stops;
    j.span = days.length ? [days[0], days[days.length - 1]] : null;
    if (days.length && !hand) { S.from = days[0]; S.to = days[days.length - 1]; }
    all('input[type="date"][data-set]').forEach((d) => { d.min = days[0] || ""; d.max = days[days.length - 1] || ""; });
    all("[data-mode]").forEach((l) => { l.hidden = !ways.has(l.dataset.mode); l.firstChild.checked = true; });
    $("mtWays").hidden = ways.size < 2; $("mtFilters").hidden = hand; 
    $("mtAddLabel").textContent = hand ? TXT.search : TXT.own; listStops();
    all("[data-source]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.source === from));
    paint(); build();
    if (!busy) play(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (!playing && film) { now = film.main[1] - 0.01; dirty = true; tick(); }
  }
  function found() {
    const list = TR.pick(journey, S), el = $("mtFound"), days = list.map((t) => t.day).filter(Boolean).sort();
    el.className = "mt-found";
    if (journey.stops) { el.textContent = list.length ? `${film.dist(film.km)}` : ""; el.hidden = !list.length; return; }
    el.hidden = false;
    if (!list.length) { el.classList.add("bad"); el.textContent = TXT.none; return; }
    el.textContent = fill(TXT.found, { trips: list.length.toLocaleString("en"), km: film.dist(film.km), from: film.date(days[0]), to: film.date(days[days.length - 1]) });
  }

  async function open(files) {
    if (!files.length || busy) return;
    const el = $("mtFound");
    try {
      const j = await TR.read(files);
      if (!j.trips.length) throw new Error("no trips");
      say(""); use(j, "file");
    } catch { el.hidden = false; el.className = "mt-found bad"; el.textContent = TXT.bad; show(tabs[0]); }
  }
  $("mtFile").onchange = (e) => { open([...e.target.files]); e.target.value = ""; };
  let over = 0;
  app.addEventListener("dragenter", (e) => { if ([...e.dataTransfer.types].includes("Files")) { over++; app.classList.add("over"); } });
  app.addEventListener("dragleave", () => { if (--over <= 0) { over = 0; app.classList.remove("over"); } });
  app.addEventListener("dragover", (e) => e.preventDefault());
  app.addEventListener("drop", (e) => { e.preventDefault(); over = 0; app.classList.remove("over"); open([...e.dataTransfer.files]); });

  const data = (name) => fetch(BASE + "data/" + name).then((r) => { if (!r.ok) throw new Error(name); return r; });

  /* The list under "Add a place": the stops of a typed route, or the visitor's own places on top of a file. Each is kept for the next visit. */
  let stops = [], tour = [];
  const KEPT = { hand: "map-timeline-route", file: "map-timeline-places" };
  const lists = { hand: () => store.get(KEPT.hand) || [], file: () => store.get(KEPT.file) || [], tour: () => tour.map((p) => ({ ...p })) };
  all("[data-source]").forEach((b) => { b.onclick = async () => {
    if (busy) return;
    const from = b.dataset.source;
    say("");
    try {
      if (from === "city") return use(TR.sample(await (await data("sample-city.json")).json()), from);
      if (from === "tour") tour = await (await data("sample-tour.json")).json();
      use({}, from);
      if (from === "hand") { $("mtFind").focus({ preventScroll: true }); if (!small.matches) reveal($("mtAddLabel")); }
    } catch { say(TXT.offline, true); }
  }; });

  /* Scrolls to a part of the panel, clear of what stays on the screen */
  function reveal(el) {
    const bar = small.matches ? (getComputedStyle(app).display === "grid" ? 0 : stage.offsetHeight) : 72 + $("mtTabs").offsetHeight;
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - bar - 18, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function listStops() {
    const hand = !!journey.stops;
    $("mtStops").innerHTML = stops.map((p, i) => {
      const goes = hand ? i > 0 : !!p.mode, last = stops[i - 1];
      const modes = (hand ? "" : `<option value="">${esc(TXT.pin)}</option>`) + Object.entries(D.names.modes).map(([k, t]) => `<option value="${k}"${(p.mode || (hand ? "car" : "")) === k ? " selected" : ""}>${esc(t)}</option>`).join("");
      return `<li data-i="${i}" class="${goes ? "" : "one"}"><input type="text" data-k="name" value="${esc(p.name)}" aria-label="${esc(TXT.name)}" maxlength="40"><button type="button" data-do="up" aria-label="${esc(TXT.up)}: ${esc(p.name)}"${i ? "" : " disabled hidden"}>${icon("up")}</button><button type="button" data-do="remove" aria-label="${esc(TXT.remove)}: ${esc(p.name)}">${icon("trash")}</button>
      <div>${goes || !hand ? `<select data-k="mode" aria-label="${esc(TXT.ways)}">${modes}</select>` : ""}${goes || hand ? `<input type="date" data-k="day" value="${esc(p.day)}" aria-label="${esc(TXT.date)}">` : ""}${goes ? `<input type="number" data-k="km" min="0" inputmode="decimal" value="${esc(p.km)}" placeholder="${hand ? Math.round(TR.dist([last.lon, last.lat], [p.lon, p.lat])) + " " : ""}km" title="${esc(TXT.distance)}, ${esc(TXT.auto)}" aria-label="${esc(TXT.distance)}">` : ""}</div></li>`;
    }).join("");
    $("mtEmpty").textContent = hand ? (stops.length ? TXT.next : TXT.empty) : stops.some((p) => p.mode) ? TXT.own_trip : stops.length ? TXT.own_pin : TXT.own_hint;
    $("mtEmpty").hidden = hand && stops.length > 1; $("mtClear").hidden = !stops.length; $("mtClear").textContent = hand ? TXT.clear : TXT.own_clear;
  }

  function changed(list) {
    if (KEPT[source]) store.set(KEPT[source], stops);
    if (journey.stops) journey = TR.byHand(stops); else journey.places = stops;
    if (list) listStops();
    rebuild();
  }
  /* Shows what was just added: its trip draws itself, a lone pin is shown on the finished map */
  function present(i) {
    build();
    if (busy || !film) return;
    const at = TR.pick(journey, S).findIndex((t, k) => (journey.stops ? k === i - 1 : t.place === i)), leg = film.legs[at], still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    now = leg && !still ? Math.max(0, leg[0] - 0.4) : leg ? Math.min(leg[1], film.main[1] - 0.01) : film.legs.length ? film.main[1] - 0.01 : 0;
    dirty = true; play(!!leg && !still);
  }

  $("mtStops").addEventListener("input", (e) => {
    const i = Number(e.target.closest("li").dataset.i), k = e.target.dataset.k, turn = k === "mode" && !journey.stops;
    stops[i] = { ...stops[i], [k]: e.target.value }; changed(turn);
    if (turn) { $("mtStops").children[i].querySelector("select").focus({ preventScroll: true }); present(i); }
  });
  $("mtStops").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const i = Number(b.closest("li").dataset.i);
    if (b.dataset.do === "remove") stops.splice(i, 1); else stops.splice(i - 1, 2, stops[i], stops[i - 1]);
    changed(true);
  });
  $("mtClear").onclick = () => { stops = []; changed(true); };

  function add(p) {
    if (!p || busy) return;
    const last = stops[stops.length - 1], hand = !!journey.stops;
    stops.push({ name: p.name, lat: p.lat, lon: p.lon, mode: !hand ? "" : last && TR.dist([last.lon, last.lat], [p.lon, p.lat]) > 700 ? "plane" : "car", day: "" });
    find.value = ""; hits = []; asking = ""; shut();
    changed(true); present(stops.length - 1);
    if (small.matches) { find.blur(); calm(); }   // the keyboard goes, so the map can be seen
    reveal(small.matches ? $("mtStops").lastElementChild : $("mtAddLabel"));
  }

  /* ---------- Finding a place ---------- */

  let places = null, hits = [], chosen = 0, asking = "", searched = null;
  const find = $("mtFind"), menu = $("mtHits"), country = (() => { try { const n = new Intl.DisplayNames(["en"], { type: "region" }); return (c) => n.of(c); } catch { return (c) => c; } })();
  const plain = (s) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shut = () => { menu.hidden = true; find.setAttribute("aria-expanded", false); find.removeAttribute("aria-activedescendant"); };

  /* Cities people know under a second spelling, which the list has only once */
  const ALSO = { Barisal: "Barishal", Chittagong: "Chattogram", Cumilla: "Comilla", Jashore: "Jessore", Calcutta: "Kolkata", Bombay: "Mumbai", Madras: "Chennai", Bangalore: "Bengaluru" };
  const spellings = (list) => [...Object.entries(ALSO).flatMap(([name, same]) => { const p = list.find((x) => x.name === same); return p && !list.some((x) => x.name === name) ? [{ ...p, name, low: plain(name) }] : []; }), ...list];

  /* "23.78, 90.40", or the address of a place on Google Maps */
  function numbers(text) {
    let link = text;
    try { link = decodeURIComponent(text); } catch { /* not an address */ }
    const m = text.match(/^\s*(-?\d+(?:\.\d+)?)[°\s,]+(-?\d+(?:\.\d+)?)°?\s*$/) || (/^https?:/.test(text) && (link.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || link.match(/[@=](-?\d+\.\d+),\s*(-?\d+\.\d+)/)));
    if (!m || Math.abs(m[1]) > 85 || Math.abs(m[2]) > 180) return null;
    const name = /^https?:/.test(text) && link.match(/\/place\/([^/@]+)/);
    return { name: name ? name[1].replace(/\+/g, " ").slice(0, 40) : `${m[1]}, ${m[2]}`, note: "", lat: Number(m[1]), lon: Number(m[2]) };
  }

  function menuShow(note) {
    const q = find.value.trim(), more = !note && asking !== q && q.length > 2 && !numbers(q);
    menu.innerHTML = hits.map((p, i) => `<li role="option" id="mtHit${i}" data-i="${i}" aria-selected="${i === chosen}">${esc(p.name)}<small>${esc(p.note)}</small></li>`).join("")
      + (more ? `<li role="option" id="mtHit${hits.length}" data-i="${hits.length}" data-more aria-selected="${chosen === hits.length}">${esc(fill(TXT.more, { place: q }))}</li>` : "")
      + (note || (!hits.length && !more && q.length > 1) ? `<li class="told">${esc(note || TXT.nowhere)}</li>` : "");
    menu.hidden = !menu.innerHTML; find.setAttribute("aria-expanded", !menu.hidden);
  }
  async function search() {
    const text = find.value.trim(), q = plain(text), at = numbers(text);
    if (at) hits = [at];
    else if (q.length < 2) hits = [];
    else {
      places = places || data("places.tsv").then((r) => r.text()).then((t) => t.split("\n").map((l) => { const [name, code, lat, lon] = l.split("\t"); return { name, code, lat: Number(lat), lon: Number(lon), low: plain(name) }; })).then(spellings).catch(() => { places = null; return []; });
      const list = await places;
      if (find.value.trim() !== text) return;
      const starts = [], has = [];
      for (const p of list) { if (p.low.startsWith(q)) starts.push(p); else if (p.low.includes(q)) has.push(p); if (starts.length > 4) break; }
      hits = [...starts, ...has].slice(0, 5).map((p) => ({ ...p, note: p.code && country(p.code) }));
    }
    chosen = 0; asking = ""; searched = text;
    menuShow();
  }
  /* The whole of OpenStreetMap, through Photon. Only when asked: the words typed leave the device. */
  async function wide() {
    const text = find.value.trim();
    asking = text; hits = []; chosen = 0;
    menuShow(TXT.looking);
    let note = "";
    try {
      const r = await fetch("https://photon.komoot.io/api/?limit=6&lang=en&q=" + encodeURIComponent(text), window.AbortSignal && AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {});
      if (!r.ok) throw new Error(r.status);
      const found = (await r.json()).features.map(({ properties: p, geometry: g }) => {
        const name = p.name || [p.housenumber, p.street].filter(Boolean).join(" ");
        return { name: name.slice(0, 40), note: [...new Set([p.district || p.locality, p.city || p.county, p.country])].filter((x) => x && x !== name).join(", "), lat: g.coordinates[1], lon: g.coordinates[0] };
      }).filter((p) => p.name && Math.abs(p.lat) <= 85);
      if (asking !== text || find.value.trim() !== text) return;
      hits = found;
    } catch { note = TXT.unreached; }
    if (asking === text && find.value.trim() === text) menuShow(note);
  }
  const choose = (i) => { if (hits[i]) add(hits[i]); else if (find.value.trim().length > 2 && asking !== find.value.trim() && !numbers(find.value.trim())) wide(); };

  find.oninput = search;
  find.onkeydown = async (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], rows = all("li[data-i]", menu);
    if (e.isComposing) return;
    if (d && rows.length) { e.preventDefault(); chosen = (chosen + d + rows.length) % rows.length; rows.forEach((l, i) => l.setAttribute("aria-selected", i === chosen)); find.setAttribute("aria-activedescendant", "mtHit" + chosen); }
    else if (e.key === "Enter") { e.preventDefault(); if (!find.value.trim()) return; if (searched !== find.value.trim()) await search(); choose(chosen); }   // the list may still be on its way
    else if (e.key === "Escape") shut();
  };
  menu.onmousedown = (e) => e.preventDefault();   // the field keeps the keyboard
  menu.onclick = (e) => { const l = e.target.closest("li[data-i]"); if (l) choose(Number(l.dataset.i)); };

  /* Phones: the keyboard covers the lower half, so the field moves to the top of the screen while typing and the list opens under it */
  const calm = () => app.classList.remove("finding");
  const lift = () => { if (document.activeElement === find && small.matches) window.scrollTo({ top: find.getBoundingClientRect().top + scrollY - 44 }); };
  find.onfocus = () => { if (small.matches) { app.classList.add("finding"); setTimeout(lift, 60); setTimeout(lift, 400); } if (find.value.trim()) search(); };
  find.onblur = () => setTimeout(() => { if (document.activeElement === find) return; shut(); if (app.classList.contains("finding")) { calm(); reveal($("mtAddLabel")); } }, 250);   // after the tap that took the focus away

  $("mtOnMap").onclick = () => {
    if (busy) return;
    play(false);
    const last = stops[stops.length - 1], [x, y] = last ? window.MT.map.world([last.lon, last.lat]) : [(film.all[0] + film.all[2]) / 2, (film.all[1] + film.all[3]) / 2];
    window.MT.picker.open({ x, y, s: last ? 6e5 : Math.max(2000, Math.min(6e5, 300 / Math.max(film.all[2] - film.all[0], film.all[3] - film.all[1], 1e-6))) }, add);
  };

  /* ---------- Photo ---------- */

  const face = $("mtFace"), fx = face.getContext("2d"), pic = { img: null, x: 0, y: 0 };
  function drawFace() {
    if (!pic.img) return;
    const z = Number($("mtPhotoZoom").value), q = (240 / Math.min(pic.img.width, pic.img.height)) * z, w = pic.img.width * q, h = pic.img.height * q;
    pic.x = Math.max(-(w - 240) / 2, Math.min((w - 240) / 2, pic.x)); pic.y = Math.max(-(h - 240) / 2, Math.min((h - 240) / 2, pic.y));
    fx.clearRect(0, 0, 240, 240); fx.imageSmoothingQuality = "high"; fx.drawImage(pic.img, 120 - w / 2 + pic.x, 120 - h / 2 + pic.y, w, h);
    S.photo = face; dirty = true; rebuild();
  }
  $("mtPhotoFile").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { pic.img = await createImageBitmap(f); } catch { return; } pic.x = pic.y = 0; $("mtPhotoZoom").value = 1; drawFace(); };
  $("mtPhotoZoom").oninput = drawFace;
  face.onpointerdown = (e) => { face.setPointerCapture(e.pointerId); };
  face.onpointermove = (e) => { if (e.buttons) { pic.x += e.movementX * 2; pic.y += e.movementY * 2; drawFace(); } };
  face.onkeydown = (e) => { const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (d) { e.preventDefault(); pic.x += d[0]; pic.y += d[1]; drawFace(); } };

  /* ---------- Music ---------- */

  $("mtMusic").onchange = (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    mute();
    song.file = f; song.audio = new Audio(URL.createObjectURL(f));
    song.audio.onloadedmetadata = () => { $("mtTuneFrom").max = Math.max(0, Math.floor(song.audio.duration - 5)); $("mtTuneFrom").value = 0; $("mtTuneAt").textContent = "0:00"; sound(); };
    $("mtSong").textContent = f.name; $("mtTune").hidden = false;
  };
  $("mtTuneFrom").oninput = (e) => { const v = Number(e.target.value); $("mtTuneAt").textContent = `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`; sound(); };
  function mute() { if (song.audio) { song.audio.pause(); URL.revokeObjectURL(song.audio.src); } song.audio = song.file = null; $("mtTune").hidden = true; $("mtSong").textContent = TXT.music_pick; }
  $("mtMute").onclick = mute;

  async function tune(seconds) {   // the chosen piece of the music, faded at both ends
    const rate = 48000, raw = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await song.file.arrayBuffer());
    const off = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), src = off.createBufferSource(), g = off.createGain();
    src.buffer = raw; src.connect(g).connect(off.destination);
    g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, 0.4); g.gain.setValueAtTime(1, Math.max(0.5, seconds - 1.6)); g.gain.linearRampToValueAtTime(0, seconds);
    src.start(0, Number($("mtTuneFrom").value));
    return off.startRendering();
  }

  /* ---------- Saving ---------- */

  const fileName = (ext) => (S.title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "map-timeline") + "." + ext;
  const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  let result = null, playAfter = false;
  function offer(blob, ext, quiet, film) {
    if (result) URL.revokeObjectURL(result);
    result = URL.createObjectURL(blob);
    const a = $("mtAgain"), file = new File([blob], fileName(ext), { type: blob.type });
    a.href = result; a.download = file.name;
    if (!APPLE) a.click();   // an iPhone puts downloads in Files, where few people look: there Share comes first
    const can = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    $("mtShare").hidden = !can; a.classList.toggle("btn-violet", !can); a.classList.toggle("btn-line", can);
    $("mtShare").onclick = () => navigator.share({ files: [file], title: S.title }).catch(() => 0);
    $("mtDoneNote").textContent = APPLE ? (can ? TXT.iphone_note : "") : TXT.saved_note;
    $("mtDoneSize").textContent = [`${film.W} × ${film.H}`, `${S.length} s`, `${(blob.size / 1e6).toFixed(1)} MB`].join(" · ");
    const v = $("mtFilm"); v.muted = quiet; v.style.aspectRatio = `${film.W} / ${film.H}`; v.src = result;
    $("mtDone").showModal(); v.play().catch(() => 0);
  }
  $("mtDone").addEventListener("close", () => { const v = $("mtFilm"); v.pause(); v.removeAttribute("src"); v.load(); build(); play(playAfter); });
  $("mtDone").addEventListener("click", (e) => { if (e.target === $("mtDone")) $("mtDone").close(); });

  $("mtGo").onclick = async () => {
    if (busy) return;
    if (!TR.pick(journey, S).length) { show(tabs[0]); return say(journey.stops ? $("mtEmpty").textContent : TXT.none, true); }
    const was = playing;
    toPane(); playAfter = was;
    play(false); say(""); busy = { off: false }; M.state.failed = 0;
    $("mtBusy").hidden = false; $("mtWait").hidden = true; $("mtGo").disabled = $("mtShot").disabled = true;
    const panel = root.querySelector(".mt-panel"), leave = (e) => e.preventDefault();
    addEventListener("beforeunload", leave);
    let lock = null, ok = false;
    try { lock = await navigator.wakeLock.request("screen"); } catch { /* not there */ }
    const progress = (p, cv) => { $("mtPercent").textContent = Math.floor(p * 100) + "%"; $("mtBar").value = p; if (cv) { if (view.width) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(cv, 0, 0, view.width, view.height); } if (cv.close) cv.close(); } };
    progress(0);
    const t0 = performance.now();
    try {
      await fonts();
      const settings = { ...S, quality: await window.MT.maker.best(S), photo: S.photo && S.marker === "photo" ? await createImageBitmap(S.photo) : null }, trips = TR.pick(journey, S), story = told(), words = S.lang === "bn" ? D.card_bn : D.card, made = SC.create(settings, trips, story, words);
      const { blob, how, tried, silent } = await window.MT.maker.make({ film: made, settings, trips, journey: story, words, fps: Number(S.fps), worker: D.worker }, song.file && (() => tune(Number(S.length))), progress, busy);
      window.MT.last = { seconds: (performance.now() - t0) / 1000, size: blob.size, how, tried };
      $("mtNoMusic").hidden = !silent; $("mtSmaller").hidden = settings.quality === S.quality;
      offer(blob, blob.type.includes("webm") ? "webm" : "mp4", !song.file || silent, made); ok = true;
    } catch (e) { if (e.message !== "cancelled") { console.error(e); say(e.message === "offline" ? TXT.offline : TXT.failed, true); } }
    removeEventListener("beforeunload", leave);
    if (lock) lock.release().catch(() => 0);
    $("mtBusy").hidden = true; $("mtGo").disabled = $("mtShot").disabled = false; busy = null; dirty = true;
    if (!ok) { build(); play(was); }
  };
  $("mtCancel").onclick = () => { if (busy) busy.off = true; };

  $("mtShot").onclick = async () => {
    if (busy || !film) return;
    const t = now, f = make(), cv = M.canvas(f.W, f.H);
    await fonts(); await f.prepare(t); f.draw(cv.getContext("2d"), t);
    cv.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fileName("png"); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); }, "image/png");
  };

  paint();
  fonts().then(() => { dirty = true; tick(); });
  data("sample-city.json").then((r) => r.json()).then((d) => { if (!source) use(TR.sample(d), "city"); }).catch(() => build());
})();
