/* Gatepass app: shared parts (router, API, layout, dialogs). The pages are in app-public.js and app-admin.js. */
(function (root) {
  "use strict";
  var G = root.Gatepass, U = G.util, CFG = root.GATEPASS || {}, DEMO = !CFG.endpoint, esc = U.esc, money = U.money;
  var app = document.getElementById("app");
  var GP = root.GP = { DEMO: DEMO, esc: esc, money: money, U: U, acts: {}, forms: {}, routes: [], user: null, cache: {} };

  /* ---------- icons ---------- */
  var P = {
    cal: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 10h18M8 2.5v4M16 2.5v4"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/>',
    ticket: '<path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    arrow: '<path d="M7 17 17 7M8 7h9v9"/>', back: '<path d="m15 18-6-6 6-6"/>', fwd: '<path d="m9 18 6-6-6-6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.8-3.6 3.4-5.4 6.5-5.4s5.7 1.8 6.5 5.4"/><path d="M16 4.6a3.6 3.6 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m3.5 7 8.5 6 8.5-6"/>', shield: '<path d="M12 3 4 6v6c0 4.6 3.2 8.2 8 9 4.8-.8 8-4.4 8-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', wallet: '<g transform="scale(.09375)" fill="currentColor" stroke-width="4"><path d="M24 88V192A24 24 0 0 0 48 216H208A24 24 0 0 0 232 192V88A24 24 0 0 0 208 64H192V56A24 24 0 0 0 168 32H72A24 24 0 0 0 48 56V64A24 24 0 0 0 24 88ZM64 56A8 8 0 0 1 72 48H168A8 8 0 0 1 176 56V64H64V56ZM213.66 82.34A8 8 0 0 1 216 88V108H180A32 32 0 0 0 157.37 162.63A32 32 0 0 0 180 172H216V192A8 8 0 0 1 208 200H48A8 8 0 0 1 40 192V88A8 8 0 0 1 48 80H208A8 8 0 0 1 213.66 82.34ZM168.69 151.31A16 16 0 0 1 180 124H216V156H180A16 16 0 0 1 168.69 151.31Z"/></g>',
    dl: '<path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/>', print: '<g transform="scale(.09375)" fill="currentColor" stroke-width="4"><path d="M31.03 87.03A24 24 0 0 0 24 104V168A24 24 0 0 0 48 192H64V200A24 24 0 0 0 88 224H168A24 24 0 0 0 192 200V192H208A24 24 0 0 0 232 168V104A24 24 0 0 0 208 80H192V40A8 8 0 0 0 184 32H72A8 8 0 0 0 64 40V80H48A24 24 0 0 0 31.03 87.03ZM80 48H176V80H80V48ZM213.66 98.34A8 8 0 0 1 216 104V168A8 8 0 0 1 208 176H192V160A24 24 0 0 0 168 136H88A24 24 0 0 0 64 160V176H48A8 8 0 0 1 40 168V104A8 8 0 0 1 48 96H208A8 8 0 0 1 213.66 98.34ZM192 125C196.97 125 201 120.97 201 116C201 111.03 196.97 107 192 107C187.03 107 183 111.03 183 116C183 120.97 187.03 125 192 125ZM173.66 205.66A8 8 0 0 1 168 208H88A8 8 0 0 1 80 200V160A8 8 0 0 1 88 152H168A8 8 0 0 1 176 160V200A8 8 0 0 1 173.66 205.66Z"/></g>', copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    share: '<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="m8.3 10.8 7.4-3.6M8.3 13.2l7.4 3.6"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', logout: '<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 8l4 4-4 4M20 12H9"/>',
    edit: '<g transform="scale(.09375)" fill="currentColor" stroke-width="4"><path d="M33.73 220.97A8 8 0 0 0 42.2 223.69L98.2 207.69A8 8 0 0 0 101.66 205.66L213.66 93.66A8 8 0 0 0 213.66 82.34L173.66 42.34A8 8 0 0 0 162.34 42.34L50.34 154.34A8 8 0 0 0 48.31 157.8L32.31 213.8A8 8 0 0 0 33.73 220.97ZM168 59.31L196.69 88L180 104.69L151.31 76L168 59.31ZM91.81 192.88L51.65 204.35L63.12 164.19L140 87.31L168.69 116L91.81 192.88Z"/></g>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.3 3 14.7 0 18M12 3c-3 3.3-3 14.7 0 18"/>', tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
    bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>', alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/>',
    coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9a3 3 0 0 0-5 1.5c0 3.5 5 1.5 5 5A3 3 0 0 1 9.5 16M12 6.5v1.5M12 16v1.5"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>', flash: '<path d="M7 2h10l-3 9h6L8 22l2-9H4z"/>', cam: '<path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>'
  };
  function icon(n, cls) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (cls ? ' class="' + cls + '"' : "") + ' aria-hidden="true">' + (P[n] || "") + "</svg>"; }
  GP.icon = icon;
  var LOGO = '<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5c39"/><stop offset=".6" stop-color="#ff2e93"/><stop offset="1" stop-color="#7c5cff"/></linearGradient></defs><path fill="url(#lg)" d="M9 5h22a4 4 0 0 1 4 4v5.2a3.8 3.8 0 0 0 0 7.6V31a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-9.2a3.8 3.8 0 0 0 0-7.6V9a4 4 0 0 1 4-4z"/><path d="M14 20.5 18.5 25 27 15.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  GP.LOGO = LOGO;

  /* ---------- small helpers ---------- */
  var $ = GP.$ = function (s, r) { return (r || document).querySelector(s); };
  GP.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  GP.pal = function (ev) { var p = G.PAL[(ev && ev.palette) || 0] || G.PAL[0]; return "--c1:" + p[0] + ";--c2:" + p[1]; };
  GP.initial = function (s) { return esc(String(s || "?").trim().charAt(0).toUpperCase()); };
  GP.art = function (ev, inner) { return '<div class="art" style="' + GP.pal(ev) + '" data-l="' + GP.initial(ev.title) + '">' + (ev.cover ? '<img src="' + esc(ev.cover) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : "") + (inner || "") + "</div>"; };
  GP.dchip = function (s) { var p = U.parts(s); if (!p) return ""; return '<div class="dchip"><b>' + p.d + "</b><small>" + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][p.mo - 1] + "</small></div>"; };
  GP.shortDate = function (s) { var p = U.parts(s); return p ? U.fmtDate(s).replace(/^\w+, /, "").replace(/ \d{4}$/, "") + " · " + U.fmtTime(s) : ""; };
  GP.priceLabel = function (ev) { return ev.from ? '<span class="price"><small>From</small>' + money(ev.from) + "</span>" : '<span class="price"><small>Entry</small>Free</span>'; };
  GP.statusPill = function (s) { return { confirmed: '<span class="pill ok"><i></i>Confirmed</span>', pending: '<span class="pill warn"><i></i>Awaiting payment</span>', cancelled: '<span class="pill bad"><i></i>Cancelled</span>' }[s] || ""; };
  GP.evPill = function (e) { var s = e.status; return s === "published" ? (e.phase === "ended" ? '<span class="pill"><i></i>Ended</span>' : '<span class="pill ok"><i></i>On sale</span>') : s === "cancelled" ? '<span class="pill bad"><i></i>Cancelled</span>' : '<span class="pill warn"><i></i>Draft</span>'; };
  GP.ago = function (iso) { var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); if (s < 60) return "just now"; if (s < 3600) return Math.floor(s / 60) + " min ago"; if (s < 86400) return Math.floor(s / 3600) + " h ago"; return Math.floor(s / 86400) + " d ago"; };
  GP.lft = function (iso) { var ms = new Date(iso).getTime() - Date.now(); if (ms <= 0) return "0m"; var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return h ? h + "h " + m + "m" : m + "m"; };
  GP.qrSvg = function (text) { return root.QR.svg(text, { margin: 0, label: "QR code for ticket " + text }); };
  GP.copy = function (text, msg) { var done = function () { GP.toast(msg || "Copied", "ok"); }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done); else { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e) { /* ignore */ } t.remove(); done(); } };
  GP.csv = function (name, rows) {
    var q = function (v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var blob = new Blob(["﻿" + rows.map(function (r) { return r.map(q).join(","); }).join("\r\n")], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  GP.debounce = function (fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; };
  GP.confetti = function () {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var box = document.createElement("div"), cols = ["#ff5c39", "#ff2e93", "#7c5cff", "#2fd69c", "#fbbf24", "#60a5fa"]; box.className = "conf";
    for (var i = 0; i < 70; i++) { var c = document.createElement("i"); c.style.cssText = "left:" + Math.random() * 100 + "%;background:" + cols[i % cols.length] + ";animation-duration:" + (1.8 + Math.random() * 1.8) + "s;animation-delay:" + Math.random() * .5 + "s;rotate:" + Math.random() * 360 + "deg"; box.appendChild(c); }
    document.body.appendChild(box); setTimeout(function () { box.remove(); }, 4200);
  };

  /* ---------- toasts, dialogs ---------- */
  var tbox = document.createElement("div"); tbox.className = "toasts"; tbox.setAttribute("aria-live", "polite"); document.body.appendChild(tbox);
  GP.toast = function (msg, kind) {
    var t = document.createElement("div"); t.className = "toast " + (kind || ""); t.innerHTML = icon(kind === "bad" ? "alert" : "check") + "<span>" + esc(msg) + "</span>"; tbox.appendChild(t);
    setTimeout(function () { t.style.transition = "opacity .3s, transform .3s"; t.style.opacity = "0"; t.style.transform = "translateY(10px)"; setTimeout(function () { t.remove(); }, 320); }, kind === "bad" ? 5200 : 2800);
  };
  var layer = null;
  GP.close = function () { if (layer) { layer.remove(); layer = null; document.documentElement.style.overflow = ""; document.removeEventListener("keydown", escKey); } };
  function escKey(e) { if (e.key === "Escape") GP.close(); }
  GP.open = function (html, kind) {
    GP.close();
    layer = document.createElement("div");
    layer.innerHTML = '<div class="drawer-bg" data-act="close"></div><div class="' + (kind === "drawer" ? "drawer" : "modal") + '" role="dialog" aria-modal="true">' + html + "</div>";
    document.body.appendChild(layer); document.documentElement.style.overflow = "hidden"; document.addEventListener("keydown", escKey);
    var f = layer.querySelector("[autofocus], input, button.btn"); if (f) f.focus({ preventScroll: true });
    return layer.lastChild;
  };
  GP.confirm = function (title, text, okLabel, danger) {
    return new Promise(function (res) {
      var m = GP.open('<h2>' + esc(title) + '</h2><p class="mute" style="margin:8px 0 22px">' + esc(text) + '</p><div class="acts" style="justify-content:flex-end"><button class="btn btn-ghost" data-act="close">Cancel</button><button class="btn ' + (danger ? "btn-danger" : "btn-primary") + '" data-yes>' + esc(okLabel || "Confirm") + "</button></div>");
      m.querySelector("[data-yes]").addEventListener("click", function () { GP.close(); res(true); });
      layer.querySelector(".drawer-bg").addEventListener("click", function () { res(false); }); m.querySelector('[data-act="close"]').addEventListener("click", function () { res(false); });
    });
  };
  GP.acts.close = function () { GP.close(); };

  /* ---------- API ---------- */
  GP.token = function () { return localStorage.getItem("gp-token") || ""; };
  GP.setToken = function (t) { if (t) localStorage.setItem("gp-token", t); else localStorage.removeItem("gp-token"); };
  /* thin progress bar at the top of the page while the page boots or any request is waiting for the server */
  var pend = 1, bar = document.getElementById("gpbar");
  function barOn() { pend++; if (bar) bar.className = "on"; }
  function barOff() { pend = Math.max(0, pend - 1); if (!pend && bar) bar.className = ""; }
  GP.api = function (action, data) {
    data = Object.assign({ action: action }, data || {});
    if (!data.token && GP.token()) data.token = GP.token();
    var p = DEMO ? root.GatepassDemo.call(data) : fetch(CFG.endpoint, { method: "POST", body: JSON.stringify(data) }).then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: "We could not reach the server. Check your connection and try again." }; });
    barOn(); p.then(barOff, barOff);
    return p.then(function (res) {
      if (res && res.code === "auth") { GP.setToken(""); GP.user = null; if (/^#\/dash/.test(location.hash)) location.hash = "#/login?next=" + encodeURIComponent(location.hash.slice(1)); }
      return res;
    });
  };
  GP.events = function (force) {
    if (GP.cache.events && !force && Date.now() - GP.cache.at < 30000) return Promise.resolve(GP.cache.events);
    return GP.api("events").then(function (r) { if (r.ok) { GP.cache.events = r.events; GP.cache.at = Date.now(); } return r.ok ? r.events : []; });
  };
  GP.me = function () {
    if (!GP.token()) return Promise.resolve(null);
    if (GP.user && GP.user.approved !== false) return Promise.resolve(GP.user);   // an organizer who is still waiting for approval is re-checked on every page
    return GP.api("me", {}).then(function (r) { GP.user = r.ok ? r.user : null; return GP.user; });
  };

  /* ---------- shells ---------- */
  GP.theme = function (t) { document.documentElement.setAttribute("data-theme", t); localStorage.setItem("gp-theme", t); var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#0b0524" : "#0b0524"; };
  /* ---------- install as an app (the check-in page on a phone) ---------- */
  var deferredInstall = null;
  function installCards(hide) { Array.prototype.forEach.call(document.querySelectorAll(".install-card"), function (c) { c.hidden = hide; }); }
  root.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; installCards(false); });
  root.addEventListener("appinstalled", function () { deferredInstall = null; installCards(true); GP.toast("Installed. Open Check-in from your home screen.", "ok"); });
  function standalone() { return (root.matchMedia && root.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
  GP.installCard = function () {
    if (standalone()) return "";
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent), mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!mobile && !deferredInstall) return "";
    return '<div class="install-card"' + (ios || deferredInstall ? "" : " hidden") + '><span class="ic-i">' + icon("scan") + '</span><div><b>Install the check-in app</b><p>' + (ios ? "Tap Share, then Add to Home Screen. It opens full screen like an app." : "Add Gatepass Check-in to your home screen. It opens full screen, ready to scan.") + "</p></div>" + (ios ? "" : '<button class="btn btn-primary btn-sm" data-act="installApp">Install</button>') + "</div>";
  };
  GP.acts.installApp = function () {
    if (!deferredInstall) { GP.toast("Open your browser menu and choose Install app or Add to Home screen.", "ok"); return; }
    deferredInstall.prompt(); deferredInstall.userChoice.then(function () { deferredInstall = null; });
  };
  GP.acts.theme = function () { GP.theme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"); GP.$$('[data-act="theme"]').forEach(function (b) { b.innerHTML = icon(document.documentElement.getAttribute("data-theme") === "dark" ? "sun" : "moon"); }); };
  GP.acts.menu = function () { var s = $("#sheetNav"); if (s) s.hidden = !s.hidden; };
  GP.acts.logout = function () { GP.setToken(""); GP.user = null; GP.toast("Logged out"); location.hash = "#/"; };
  var NAV = [["#/events", "Events"], ["#/host", "Host an event"], ["#/find", "Find my tickets"]];
  function themeBtn() { return "";} function themeBtnOld() { return '<button class="ico" data-act="theme" aria-label="Switch light and dark theme">' + icon(document.documentElement.getAttribute("data-theme") === "dark" ? "sun" : "moon") + "</button>"; }
  GP.publicShell = function (inner, o) {
    o = o || {};
    var cur = location.hash.split("?")[0], u = GP.user;
    var links = NAV.map(function (n) { return '<a href="' + n[0] + '"' + (cur.indexOf(n[0]) === 0 ? ' aria-current="page"' : "") + ">" + n[1] + "</a>"; }).join("");
    return (DEMO ? '<div class="demo-bar"><div class="wrap"><span><b>Demo mode.</b> Everything you do here stays in this browser; no real tickets or emails are sent.</span><button data-act="demoReset">Reset demo data</button></div></div>' : "") +
      '<header class="top"><div class="wrap top-in"><a class="logo" href="#/" aria-label="Gatepass home">' + LOGO + 'gatepass</a><nav class="nav" aria-label="Main">' + links + '</nav><div class="top-r">' + themeBtn() +
      (u ? '<a class="btn btn-primary btn-sm" href="#/dash">Dashboard ' + icon("arrow") + "</a>" : '<a class="btn btn-ghost btn-sm hide-m" href="#/login">Sign in</a><a class="btn btn-primary btn-sm hide-m" href="#/signup">Host an event</a>') +
      '<button class="ico menu-btn" data-act="menu" aria-label="Menu">' + icon("menu") + '</button></div></div><div class="sheet-nav" id="sheetNav" hidden>' + links + (u ? "" : '<a href="#/login">Sign in</a><a href="#/signup">Create organizer account</a>') + "</div></header>" +
      '<main id="main">' + inner + "</main>" +
      (o.nofoot ? "" : '<footer class="foot"><div class="wrap foot-in"><div><a class="logo" href="#/">' + LOGO + 'gatepass</a><p style="margin-top:10px;max-width:34ch">Ticketing for events in Bangladesh. Sell tickets, check people in, get paid.</p></div><nav><a href="#/events">Browse events</a><a href="#/host">Host an event</a><a href="#/find">Find my tickets</a><a href="#/login">Organizer login</a></nav><p>© ' + new Date().getFullYear() + " Gatepass</p></div></footer>");
  };
  var DASH = [["#/dash", "Overview", "chart", /^#\/dash$/], ["#/dash/events", "Events", "ticket", /^#\/dash\/(events|e\/|new)/], ["#/dash/scan", "Check-in", "scan", /^#\/dash\/scan/], ["#/dash/account", "Account", "user", /^#\/dash\/account/]];
  GP.pendingBanner = function () {
    var u = GP.user; if (!u || u.approved !== false) return "";
    var rejected = u.status === "rejected";
    return '<div class="verify-banner' + (rejected ? " bad" : "") + '" role="status"><span class="vb-i">' + icon(rejected ? "x" : "clock") + '</span><div><b>' + (rejected ? "We could not verify your account" : "Your account is waiting for verification") + '</b><p>' + (rejected ? "You cannot launch events yet. Reply to the email we sent you and tell us about your event." : "Our team is checking your organizer account. You can look around the dashboard now, and you can launch events as soon as it is approved. We will email you.") + '</p></div><button class="btn btn-line btn-sm" data-act="refreshStatus">Check status</button></div>';
  };
  GP.acts.refreshStatus = function (el) {
    GP.btnBusy(el, true);
    GP.api("me", {}).then(function (r) { if (r.ok) GP.user = r.user; GP.toast(r.ok && r.user.approved ? "You are verified. You can launch events now." : "Still waiting for verification.", r.ok && r.user.approved ? "ok" : ""); root.dispatchEvent(new Event("hashchange")); });
  };
  GP.dashShell = function (inner) {
    var h = location.hash, u = GP.user || {}, mk = function (cls) { return DASH.map(function (d) { return '<a class="' + cls + '" href="' + d[0] + '"' + (d[3].test(h) ? ' aria-current="page"' : "") + ">" + icon(d[2]) + "<span>" + d[1] + "</span></a>"; }).join(""); };
    return '<div class="dash"><aside class="side"><a class="logo" href="#/">' + LOGO + 'gatepass</a>' + mk("sl") + '<a class="sl" href="#/events" target="_blank" rel="noopener">' + icon("globe") + "<span>Public site</span></a>" +
      '<div class="me"><div class="av" style="width:40px;height:40px;font-size:16px;border-radius:12px">' + GP.initial(u.name) + '</div><div style="min-width:0"><b>' + esc(u.name || "") + '</b><small>' + esc(u.org || "") + '</small></div><button class="ico" style="margin-left:auto;width:36px;height:36px" data-act="logout" aria-label="Log out">' + icon("logout") + "</button></div></aside>" +
      '<div style="min-width:0"><div class="dtop"><a class="logo" href="#/">' + LOGO + 'gatepass</a><div class="acts">' + themeBtn() + '</div></div><main class="main" id="main">' + GP.pendingBanner() + inner + '</main></div></div><nav class="tab-bar" aria-label="Dashboard">' + mk("") + "</nav>";
  };
  GP.acts.demoReset = function () { GP.confirm("Reset the demo?", "This clears every event, order and account you made here and loads the sample data again.", "Reset", true).then(function (y) { if (y) { root.GatepassDemo.reset(); location.hash = "#/"; location.reload(); } }); };

  /* ---------- demo inbox: the e-mails the system would have sent ---------- */
  function inboxBtn() {
    if (!DEMO) return;
    var n = root.GatepassDemo.inbox().length, b = $(".demo-inbox");
    if (!b) { b = document.createElement("div"); b.className = "demo-inbox"; document.body.appendChild(b); }
    b.innerHTML = '<button data-act="inbox">' + icon("mail") + 'Demo inbox <span class="cnt">' + n + "</span></button>";
  }
  GP.acts.inbox = function () {
    var list = root.GatepassDemo.inbox(), m = GP.open('<h2>Demo inbox</h2><p class="mute" style="margin:6px 0 18px">The real system e-mails these to the buyer. Here you can read them.</p>' + (list.length ? list.map(function (x, i) {
      return '<button class="mail-item" data-act="mail" data-i="' + i + '"><b>' + esc(x.subject) + "</b><small>To " + esc(x.to) + " · " + GP.ago(x.at) + "</small></button>";
    }).join("") + '<button class="btn btn-ghost btn-sm" data-act="inboxClear">Clear inbox</button>' : '<div class="empty" style="padding:30px">No e-mails yet. Register for an event to see one.</div>'), "drawer");
    m.style.width = "min(680px, 100%)";
  };
  GP.acts.mail = function (el) {
    var x = root.GatepassDemo.inbox()[+el.getAttribute("data-i")]; if (!x) return;
    var m = GP.open('<button class="btn btn-ghost btn-sm" data-act="inbox" style="margin-bottom:14px">' + icon("back") + 'Inbox</button><h2 style="font-size:20px;margin-bottom:14px">' + esc(x.subject) + '</h2><iframe class="mail-frame" sandbox title="E-mail"></iframe>', "drawer");
    m.style.width = "min(680px, 100%)"; m.querySelector("iframe").srcdoc = x.html;
  };
  GP.acts.inboxClear = function () { root.GatepassDemo.clearInbox(); GP.close(); };
  if (DEMO) root.addEventListener("gp-mail", inboxBtn);

  /* ---------- router ---------- */
  var seq = 0;
  GP.route = function (re, fn) { GP.routes.push([re, fn]); };
  GP.go = function (h) { if (location.hash === h) route(); else location.hash = h; };
  GP.query = function () { var q = location.hash.split("?")[1] || "", o = {}; q.split("&").forEach(function (p) { if (p) { var kv = p.split("="); o[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || "").replace(/\+/g, " ")); } }); return o; };
  GP.mount = function (html, o) {
    app.innerHTML = o && o.dash ? GP.dashShell(html) : GP.publicShell(html, o);
    document.body.classList.toggle("in-dash", !!(o && o.dash)); document.body.classList.remove("has-sbar");
    reveal(); inboxBtn();
    if (o && o.title) document.title = o.title + " · Gatepass"; else document.title = "Gatepass · Ticketing for events that fill up";
  };
  GP.loading = function () { app.querySelector("main") ? 0 : 0; };
  function reveal() {
    var els = GP.$$(".rv:not(.in)"); if (!els.length) return;
    if (!("IntersectionObserver" in root)) { els.forEach(function (e) { e.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { threshold: .12 });
    els.forEach(function (e) { io.observe(e); });
  }
  GP.reveal = reveal;
  function route() {
    var path = location.hash.replace(/^#/, "").split("?")[0] || "/", my = ++seq;
    if (path.charAt(0) !== "/") path = "/" + path;
    GP.close(); if (GP.cleanup) { GP.cleanup(); GP.cleanup = null; }
    for (var i = 0; i < GP.routes.length; i++) {
      var m = GP.routes[i][0].exec(path);
      if (m) {
        var ret = GP.routes[i][1].apply(null, m.slice(1).map(decodeURIComponent).concat([function () { return my === seq; }]));
        if (ret && ret.catch) ret.catch(function (e) { console.error(e); GP.mount('<div class="wrap sec"><div class="empty"><h3>Something went wrong</h3><p>' + esc(e && e.message || e) + '</p><p style="margin-top:14px"><a class="btn btn-ghost" href="#/">Back to home</a></p></div></div>'); });
        if (!/^\/(checkout|t)\b/.test(path)) root.scrollTo(0, 0);
        return;
      }
    }
    GP.mount('<div class="wrap sec"><div class="empty"><h3>Page not found</h3><p>That page does not exist.</p><p style="margin-top:14px"><a class="btn btn-primary" href="#/">Go home</a></p></div></div>', { title: "Not found" });
  }

  /* ---------- global events ---------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]");
    if (el) { var f = GP.acts[el.getAttribute("data-act")]; if (f) { if (el.tagName === "A" && !el.getAttribute("href")) e.preventDefault(); f(el, e); } return; }
    if (e.target.closest("#sheetNav a")) { var s = $("#sheetNav"); if (s) s.hidden = true; }
  });
  document.addEventListener("submit", function (e) { var f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault(); var h = GP.forms[f.getAttribute("data-form")]; if (h) h(f, e); });
  GP.btnBusy = function (b, on, label) { if (!b) return; if (on) { b.disabled = true; b.dataset.l = b.innerHTML; b.innerHTML = '<span class="spin"></span>' + (label ? " " + esc(label) : ""); } else { b.disabled = false; if (b.dataset.l) b.innerHTML = b.dataset.l; } };
  GP.formData = function (f) { var o = {}; new FormData(f).forEach(function (v, k) { o[k] = v; }); return o; };
  GP.start = function () {
    GP.theme("light");
    root.addEventListener("hashchange", route);
    (GP.token() ? GP.me() : Promise.resolve()).then(function () { route(); barOff(); });
  };
})(self);
