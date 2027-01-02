/* Map timeline: choosing a spot by hand. A small map moves under a fixed pin; MT.picker.open(from, done) gives done({ name, lat, lon }). */
(() => {
  "use strict";
  const MT = window.MT, M = MT.map, $ = (id) => document.getElementById(id);
  const box = $("mtPick"), view = $("mtSpot"), ctx = view.getContext("2d"), title = $("mtSpotName");
  const LEAST = 700, LOOK = { theme: "paper", land: "", water: "", relief: 0, texture: 0, roads: true, borders: true };
  const cam = { x: 0, y: 0, s: 1 }, fingers = new Map();
  let st = null, done = null, asked = 0, W = 1, H = 1, near = "", moved = 0, spread = 0;

  const where = () => ({ lon: (((cam.x % 1) + 1) % 1) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * cam.y))) * 180) / Math.PI });
  const digits = () => { const p = where(); return `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`; };
  const tick = () => { if (!asked) asked = requestAnimationFrame(draw); };

  function draw() {
    asked = 0;
    if (!box.open) return;
    const k = Math.min(devicePixelRatio || 1, 2), r = view.getBoundingClientRect();
    W = r.width; H = r.height;
    if (view.width !== Math.round(W * k) || view.height !== Math.round(H * k)) { view.width = Math.round(W * k); view.height = Math.round(H * k); }
    ctx.setTransform(k, 0, 0, k, 0, 0); ctx.globalAlpha = 1;
    const whole = M.draw(ctx, cam, st, W, H, 3, k), taken = [], names = M.names(cam, st, W, H, false);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    let best = Infinity;
    near = "";
    for (const n of names) {
      const x = (n.wx - cam.x) * cam.s + W / 2, y = (n.wy - cam.y) * cam.s + H / 2, away = Math.hypot(x - W / 2, y - H / 2);
      if (n.order >= 200 && away < 90 && away < best) { best = away; near = n.text; }   // the closest town or village, not the country
      if (x < 0 || x > W || y < 0 || y > H || taken.length > 26) continue;
      ctx.font = `600 ${n.order < 300 ? 15 : 13}px Sora, "Hind Siliguri", sans-serif`;
      const w = ctx.measureText(n.text).width / 2 + 5, b = [x - w, y - 10, x + w, y + 10];
      if (taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      taken.push(b);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.strokeText(n.text, x, y); ctx.fillStyle = "#33333c"; ctx.fillText(n.text, x, y);
    }
    title.placeholder = near || digits();
    if (!whole) tick();
  }

  function zoom(f, x = W / 2, y = H / 2) {   // the point under the finger stays where it is
    const s = Math.max(LEAST, Math.min(M.MAXS * 4, cam.s * f)), q = 1 / cam.s - 1 / s;
    cam.x += (x - W / 2) * q; cam.y += (y - H / 2) * q; cam.s = s;
    move(0, 0);
  }
  const move = (dx, dy) => { cam.x -= dx / cam.s; cam.y = Math.max(0.02, Math.min(0.98, cam.y - dy / cam.s)); tick(); };
  const at = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  view.onpointerdown = (e) => { view.setPointerCapture(e.pointerId); if (!fingers.size) moved = 0; fingers.set(e.pointerId, at(e)); spread = 0; };
  view.onpointermove = (e) => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const now = at(e), n = fingers.size;
    move((now[0] - old[0]) / n, (now[1] - old[1]) / n);
    moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
    fingers.set(e.pointerId, now);
    if (n === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (spread && d) zoom(d / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      spread = d; moved = 99;
    }
  };
  view.onpointerup = (e) => {   // a tap brings that spot under the pin
    const p = fingers.get(e.pointerId);
    fingers.delete(e.pointerId); spread = 0;
    if (p && !fingers.size && moved < 8) move(W / 2 - p[0], H / 2 - p[1]);
  };
  view.onpointercancel = (e) => { fingers.delete(e.pointerId); spread = 0; };
  view.addEventListener("wheel", (e) => { e.preventDefault(); zoom(2 ** (-Math.max(-120, Math.min(120, e.deltaY)) / 200), ...at(e)); }, { passive: false });
  view.onkeydown = (e) => {
    const d = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (d) { e.preventDefault(); move(...d); } else if (e.key === "+" || e.key === "=") zoom(1.6); else if (e.key === "-") zoom(1 / 1.6);
  };
  $("mtNearer").onclick = () => zoom(2); $("mtWider").onclick = () => zoom(0.5);
  new ResizeObserver(tick).observe(view);

  const finish = () => { const p = where(), name = title.value.trim() || near || digits(); box.close(); done({ name, lat: Number(p.lat.toFixed(6)), lon: Number(p.lon.toFixed(6)) }); };
  $("mtSpotAdd").onclick = finish;
  title.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); finish(); } };
  $("mtSpotNo").onclick = () => box.close();
  box.addEventListener("close", () => fingers.clear());

  /* from: { x, y, s } on the world map */
  function open(from, then) {
    st = st || MT.scene.style(LOOK); done = then; Object.assign(cam, from); title.value = "";
    box.showModal(); view.focus({ preventScroll: true }); tick();
  }
  MT.picker = { open };
})();
