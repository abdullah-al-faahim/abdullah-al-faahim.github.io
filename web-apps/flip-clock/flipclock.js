/* Flip Clock (/web-apps/flip-clock/): clock, study timer, timer, stopwatch, countdown and alarm on one flip display.
   All times are kept as timestamps, so they stay right in a background tab and after a reload (saved in localStorage). */
(function () {
  "use strict";
  var root = document.getElementById("fc");
  if (!root) return;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "fc-v1", BASE_TITLE = "Flip Clock";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var stage = $("swStage"), clockEl = $("fcClock"), labelEl = $("fcLabel"), goBtn = $("fcGo"), secBtn = $("fcSec"), skipBtn = $("fcSkip");

  function two(n) { return (n < 10 ? "0" : "") + n; }
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  // ---------- Saved state ----------
  function defaults() {
    return {
      theme: "dark", h24: false,
      sw: { running: false, base: 0, start: 0, laps: [] },
      tm: { h: 0, m: 5, s: 0, running: false, end: 0, left: null },
      st: { type: "work", dur: { work: 25, short: 5, long: 15 }, running: false, end: 0, left: null, cycle: 0, tasks: [], log: {} },
      cd: { target: 0, title: "", fired: true },
      al: []
    };
  }
  var S = defaults();
  try {
    var raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw) { var d0 = defaults(); Object.keys(d0).forEach(function (k) { S[k] = raw[k] !== undefined ? raw[k] : d0[k]; }); }
    else {   // the first version of this page was only a stopwatch
      var old = JSON.parse(localStorage.getItem("sw-state-v1") || "null");
      if (old && typeof old.base === "number") S.sw = old;
      var ot = localStorage.getItem("sw-theme"); if (ot) S.theme = ot;
    }
  } catch (e) { /* first visit */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }

  // ---------- Flip display ----------
  function Card(el, label) {
    el.insertAdjacentHTML("afterbegin",
      '<div class="sw-top"><b>00</b></div><div class="sw-bot"><b>00</b></div><div class="sw-ft"><b>00</b></div><div class="sw-fb"><b>00</b></div>' +
      (label ? '<span class="fc-cl">' + label + "</span>" : ""));
    var t = el.querySelector(".sw-top b"), b = el.querySelector(".sw-bot b"), ft = el.querySelector(".sw-ft b"), fb = el.querySelector(".sw-fb b");
    var cur = "00", timer = 0;
    function settle() { clearTimeout(timer); el.classList.remove("flip"); b.textContent = cur; }
    function wide(v) { el.classList.toggle("x3", v.length > 2); }
    return {
      set: function (v) {
        if (v === cur) return;
        if (el.classList.contains("flip")) settle();
        var old = cur; cur = v; wide(v);
        t.textContent = v; fb.textContent = v;
        if (reduce || document.hidden) { b.textContent = v; ft.textContent = v; return; }
        ft.textContent = old;
        void el.offsetWidth;
        el.classList.add("flip");
        timer = setTimeout(settle, 520);
      },
      jump: function (v) { cur = v; wide(v); t.textContent = b.textContent = ft.textContent = fb.textContent = v; el.classList.remove("flip"); }
    };
  }
  var layoutKey = "", cards = [], csEl = null, shown = [];
  function layout(labels, withCs) {
    var key = labels.join("|") + (withCs ? "+cs" : "");
    if (key === layoutKey) return;
    layoutKey = key; cards = []; csEl = null; shown = [];
    clockEl.innerHTML = "";
    var n = labels.length;
    labels.forEach(function (l, i) {
      if (i) clockEl.insertAdjacentHTML("beforeend", '<i class="sw-colon" aria-hidden="true"></i>');
      var el = document.createElement("div"); el.className = "sw-card";
      clockEl.appendChild(el); cards.push(Card(el, l));
    });
    if (withCs) {
      clockEl.insertAdjacentHTML("beforeend", '<div class="sw-card sw-cs" aria-hidden="true"><div class="sw-flat"><b>00</b></div></div>');
      csEl = clockEl.querySelector(".sw-cs b");
    }
    var items = n + (n - 1) + (withCs ? 1 : 0);
    var total = n * 1.53 + (n - 1) * .26 + (items - 1) * .1 + (withCs ? .96 : 0);
    clockEl.style.setProperty("--k", (90 / total).toFixed(2));
    clockEl.style.setProperty("--cap", (n <= 2 ? 190 : 150) + "px");
    clockEl.classList.toggle("has-l", labels[0] !== "");
  }
  function paint(vals, cs, jump) {
    vals.forEach(function (v, i) { if (shown[i] !== v || jump) { jump ? cards[i].jump(v) : cards[i].set(v); shown[i] = v; } });
    if (csEl && cs != null) csEl.textContent = cs;
  }

  // ---------- Sound and the "time is up" dialog ----------
  var actx = null, ringTimer = 0, ringStop = 0, queue = [], current = null;
  function unlock() {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) { /* no sound */ }
  }
  ["pointerdown", "keydown"].forEach(function (ev) { document.addEventListener(ev, unlock, { passive: true }); });
  function beeps() {
    if (!actx) return;
    for (var i = 0; i < 3; i++) {
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * .22;
      o.type = "sine"; o.frequency.value = 880; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .02); g.gain.linearRampToValueAtTime(0, t + .17);
      o.start(t); o.stop(t + .2);
    }
  }
  function stopSound() { clearInterval(ringTimer); clearTimeout(ringStop); }
  var ring = $("fcRing");
  function showRing(r) {
    current = r;
    $("ringT").textContent = r.title; $("ringP").textContent = r.text;
    $("ringAlt").textContent = r.alt ? r.alt.label : ""; $("ringAlt").hidden = !r.alt;
    ring.hidden = false; $("ringOk").focus();
    stopSound(); beeps(); ringTimer = setInterval(beeps, 1500); ringStop = setTimeout(stopSound, 45000);
  }
  function notify(r) { if (current) queue.push(r); else showRing(r); }
  function closeRing(useAlt) {
    var r = current; current = null; ring.hidden = true; stopSound();
    if (r) { var f = useAlt && r.alt ? r.alt.fn : r.ok; if (f) f(); }
    if (queue.length) showRing(queue.shift());
  }
  $("ringOk").addEventListener("click", function () { closeRing(false); });
  $("ringAlt").addEventListener("click", function () { closeRing(true); });

  // ---------- Clock ----------
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function clockVals() {
    var d = new Date(), h = d.getHours(), ap = h < 12 ? "AM" : "PM";
    if (!S.h24) h = h % 12 || 12;
    return { v: [two(h), two(d.getMinutes()), two(d.getSeconds())], ap: ap, date: DAYS[d.getDay()] + ", " + d.getDate() + " " + MON[d.getMonth()] + " " + d.getFullYear() };
  }

  // ---------- Stopwatch ----------
  var sw = S.sw;
  function swElapsed() { return sw.running ? sw.base + (Date.now() - sw.start) : sw.base; }
  function fmt(ms) {
    var cs = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000) % 60, m = Math.floor(ms / 60000) % 60, h = Math.floor(ms / 3600000);
    return (h ? two(h) + ":" : "") + two(m) + ":" + two(s) + "." + two(cs);
  }
  var lapsBox = $("swLaps"), lapBody = $("swBody");
  function drawLaps(fresh) {
    var n = sw.laps.length;
    lapsBox.hidden = !n;
    if (!n) { lapBody.innerHTML = ""; return; }
    var rows = sw.laps.map(function (t, i) { return { n: i + 1, lap: t - (i ? sw.laps[i - 1] : 0), total: t }; });
    var best = -1, worst = -1;
    if (n > 1) rows.forEach(function (r, i) { if (best < 0 || r.lap < rows[best].lap) best = i; if (worst < 0 || r.lap > rows[worst].lap) worst = i; });
    lapBody.innerHTML = rows.slice().reverse().map(function (r) {
      var cls = r.n - 1 === best ? "best" : r.n - 1 === worst ? "worst" : "";
      return '<tr class="' + cls + (fresh && r.n === n ? " new" : "") + '"><td>' + r.n + "</td><td>" + fmt(r.lap) + "</td><td>" + fmt(r.total) + "</td></tr>";
    }).join("");
  }
  $("swCopy").addEventListener("click", function (e) {
    var b = e.currentTarget, text = "Lap\tLap time\tTotal time\n" + sw.laps.map(function (t, i) { return (i + 1) + "\t" + fmt(t - (i ? sw.laps[i - 1] : 0)) + "\t" + fmt(t); }).join("\n");
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { var o = b.textContent; b.textContent = "Copied"; setTimeout(function () { b.textContent = o; }, 1500); }, function () {});
  });

  // ---------- Timer ----------
  var tm = S.tm;
  function tmTotal() { return ((tm.h * 60 + tm.m) * 60 + tm.s) * 1000; }
  function tmLeft() { return tm.running ? Math.max(0, tm.end - Date.now()) : tm.left != null ? tm.left : tmTotal(); }
  var PRESETS = [["15 sec", 15], ["20 sec", 20], ["30 sec", 30], ["45 sec", 45], ["1 min", 60], ["2 min", 120], ["3 min", 180], ["4 min", 240], ["5 min", 300], ["10 min", 600], ["15 min", 900],
                 ["20 min", 1200], ["25 min", 1500], ["30 min", 1800], ["45 min", 2700], ["60 min", 3600]];
  $("tmPresets").innerHTML = PRESETS.map(function (p) { return '<button type="button" data-s="' + p[1] + '">' + p[0] + "</button>"; }).join("");
  function tmInputs() { $("tmH").value = tm.h; $("tmM").value = tm.m; $("tmS").value = tm.s; }
  function tmSet(sec) { tm.h = Math.floor(sec / 3600); tm.m = Math.floor(sec / 60) % 60; tm.s = sec % 60; tm.running = false; tm.left = null; tmInputs(); save(); ui(); render(true); }
  $("tmPresets").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) tmSet(+b.getAttribute("data-s")); });
  ["tmH", "tmM", "tmS"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      tm.h = Math.min(99, Math.max(0, parseInt($("tmH").value, 10) || 0));
      tm.m = Math.min(59, Math.max(0, parseInt($("tmM").value, 10) || 0));
      tm.s = Math.min(59, Math.max(0, parseInt($("tmS").value, 10) || 0));
      tm.running = false; tm.left = null; save(); ui(); render(true);
    });
  });
  tmInputs();

  // ---------- Study timer ----------
  var st = S.st, TYPES = { work: "Work session", short: "Short break", long: "Long break" };
  function stTotal() { return st.dur[st.type] * 60000; }
  function stLeft() { return st.running ? Math.max(0, st.end - Date.now()) : st.left != null ? st.left : stTotal(); }
  $("fcTypes").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    st.type = b.getAttribute("data-type"); st.running = false; st.left = null; save(); ui(); renderStudy(); render(true);
  });
  [["stWork", "work"], ["stShort", "short"], ["stLong", "long"]].forEach(function (p) {
    $(p[0]).value = st.dur[p[1]];
    $(p[0]).addEventListener("input", function () {
      st.dur[p[1]] = Math.max(1, Math.min(180, parseInt(this.value, 10) || 1));
      if (st.type === p[1] && !st.running) st.left = null;
      save(); ui(); render(true);
    });
  });
  function activeTask() { for (var i = 0; i < st.tasks.length; i++) if (!st.tasks[i].done) return st.tasks[i]; return null; }
  function stFinish() {
    var wasWork = st.type === "work";
    st.running = false; st.left = null;
    if (wasWork) {
      var k = dayKey(), L = st.log[k] || (st.log[k] = { n: 0, min: 0 });
      L.n++; L.min += st.dur.work; st.cycle++;
      var a = activeTask(); if (a) { a.spent++; if (a.spent >= a.est) a.done = true; }
      st.type = st.cycle % 4 === 0 ? "long" : "short";
    } else st.type = "work";
    var nt = st.type;
    save(); ui(); renderStudy(); render(true);
    notify({ title: wasWork ? "Work session complete" : "Break is over", text: wasWork ? "Nice focus. Time for a " + (nt === "long" ? "long" : "short") + " break." : "Ready for the next work session?",
             alt: { label: nt === "work" ? "Start work" : "Start break", fn: function () { st.end = Date.now() + stTotal(); st.running = true; save(); ui(); } } });
  }
  function renderStudy() {
    document.querySelectorAll("#fcTypes button").forEach(function (b) { b.setAttribute("aria-checked", b.getAttribute("data-type") === st.type ? "true" : "false"); });
    $("stEmpty").hidden = st.tasks.length > 0;
    var act = activeTask();
    $("stList").innerHTML = st.tasks.map(function (t) {
      return '<li class="' + (t.done ? "done" : t === act ? "act" : "") + '" data-id="' + t.id + '"><label><input type="checkbox"' + (t.done ? " checked" : "") + "><span>" + esc(t.t) + "</span></label>" +
             "<em>" + t.spent + "/" + t.est + '</em><button type="button" class="fc-x" aria-label="Delete task">&times;</button></li>';
    }).join("");
    var L = st.log[dayKey()] || { n: 0, min: 0 };
    $("stToday").textContent = "Today: " + L.n + " completed · " + L.min + " min focused";
    var days = [], max = 1, i, d, e;
    for (i = 6; i >= 0; i--) { d = new Date(); d.setDate(d.getDate() - i); e = st.log[dayKey(d)]; days.push({ d: d, m: e ? e.min : 0 }); max = Math.max(max, e ? e.min : 0); }
    $("stBars").innerHTML = days.map(function (x) {
      return '<div title="' + x.m + ' min"><i style="height:' + Math.max(4, Math.round(x.m / max * 100)) + '%"></i><span>' + DAYS[x.d.getDay()].slice(0, 3) + "</span></div>";
    }).join("");
  }
  $("stForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("stTask").value.trim(); if (!t) return;
    st.tasks.push({ id: Date.now() + Math.random().toString(36).slice(2, 5), t: t, est: Math.max(1, Math.min(20, parseInt($("stEst").value, 10) || 1)), spent: 0, done: false });
    $("stTask").value = ""; save(); renderStudy(); render(true);
  });
  $("stList").addEventListener("click", function (e) {
    var li = e.target.closest("li"); if (!li) return;
    var i = st.tasks.findIndex(function (t) { return t.id === li.getAttribute("data-id"); }); if (i < 0) return;
    if (e.target.closest(".fc-x")) st.tasks.splice(i, 1);
    else if (e.target.type === "checkbox") st.tasks[i].done = e.target.checked;
    else return;
    save(); renderStudy(); render(true);
  });
  $("stClear").addEventListener("click", function () { st.tasks = st.tasks.filter(function (t) { return !t.done; }); save(); renderStudy(); render(true); });
  $("stReset").addEventListener("click", function () { if (confirm("Clear your study history on this device?")) { st.log = {}; save(); renderStudy(); } });

  // ---------- Countdown ----------
  var cd = S.cd;
  function nextYearDate(m, day) { var n = new Date(), t = new Date(n.getFullYear(), m, day); if (t <= n) t = new Date(n.getFullYear() + 1, m, day); return t; }
  function nextTime(h) { var n = new Date(), t = new Date(n.getFullYear(), n.getMonth(), n.getDate(), h); if (t <= n) t.setDate(t.getDate() + 1); return t; }
  var CP = [
    ["Midnight", function () { return [nextTime(0), "Midnight"]; }], ["Noon", function () { return [nextTime(12), "Noon"]; }], ["Evening", function () { return [nextTime(18), "Evening"]; }],
    ["Christmas", function () { return [nextYearDate(11, 25), "Christmas"]; }], ["New Year", function () { return [nextYearDate(0, 1), "New Year's Day"]; }],
    ["Valentine's", function () { return [nextYearDate(1, 14), "Valentine's Day"]; }], ["Halloween", function () { return [nextYearDate(9, 31), "Halloween"]; }],
    ["5 Minutes", function () { return [new Date(Date.now() + 300000), "5 minutes"]; }], ["1 Hour", function () { return [new Date(Date.now() + 3600000), "1 hour"]; }],
    ["1 Day", function () { return [new Date(Date.now() + 86400000), "1 day"]; }]
  ];
  $("cdPresets").innerHTML = CP.map(function (p, i) { return '<button type="button" data-i="' + i + '">' + p[0] + "</button>"; }).join("");
  function fillCd() {
    var d = new Date(cd.target); $("cdDate").value = d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
    $("cdTime").value = two(d.getHours()) + ":" + two(d.getMinutes()); $("cdName").value = cd.title;
  }
  function cdSet(date, title) { cd.target = date.getTime(); cd.title = title || ""; cd.fired = false; save(); fillCd(); render(true); }
  $("cdPresets").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; var r = CP[+b.getAttribute("data-i")][1](); cdSet(r[0], r[1]); });
  $("cdForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var p = $("cdDate").value.split("-"), t = $("cdTime").value.split(":");
    if (p.length < 3) return;
    cdSet(new Date(+p[0], +p[1] - 1, +p[2], +t[0] || 0, +t[1] || 0), $("cdName").value.trim());
  });
  if (!cd.target) { var ny = CP[4][1](); cd.target = ny[0].getTime(); cd.title = ny[1]; cd.fired = false; save(); }
  fillCd();

  // ---------- Alarm ----------
  var al = S.al;
  (function () {
    var h = "", m = "", i;
    for (i = 1; i <= 12; i++) h += "<option>" + i + "</option>";
    for (i = 0; i < 60; i++) m += "<option>" + two(i) + "</option>";
    $("alH").innerHTML = h; $("alM").innerHTML = m;
    var n = new Date(); n.setMinutes(n.getMinutes() + 1);
    $("alH").value = n.getHours() % 12 || 12; $("alM").value = two(n.getMinutes()); $("alP").value = n.getHours() < 12 ? "AM" : "PM";
    $("alDays").innerHTML = ["S", "M", "T", "W", "T", "F", "S"].map(function (l, i) { return '<button type="button" aria-pressed="false" data-d="' + i + '" title="' + DAYS[i] + '">' + l + "</button>"; }).join("");
  })();
  $("alDays").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") === "true" ? "false" : "true"); });
  function tlabel(a) {
    if (S.h24) return two(a.h) + ":" + two(a.m);
    return (a.h % 12 || 12) + ":" + two(a.m) + " " + (a.h < 12 ? "AM" : "PM");
  }
  function dayText(a) { return a.days.length === 0 ? "Once" : a.days.length === 7 ? "Every day" : a.days.map(function (d) { return DAYS[d].slice(0, 3); }).join(" "); }
  function renderAlarms() {
    $("alEmpty").hidden = al.length > 0;
    $("alList").innerHTML = al.slice().sort(function (a, b) { return a.h * 60 + a.m - (b.h * 60 + b.m); }).map(function (a) {
      return '<li data-id="' + a.id + '" class="' + (a.on ? "" : "off-a") + '"><div><b>' + tlabel(a) + "</b><span>" + esc(a.label || "Alarm") + " · " + dayText(a) + "</span></div>" +
             '<label class="fc-sw"><input type="checkbox"' + (a.on ? " checked" : "") + ' aria-label="Alarm on"><i></i></label><button type="button" class="fc-x" aria-label="Delete alarm">&times;</button></li>';
    }).join("");
  }
  $("alAdd").addEventListener("click", function () {
    var h = (parseInt($("alH").value, 10) % 12) + ($("alP").value === "PM" ? 12 : 0), m = parseInt($("alM").value, 10);
    var days = [].map.call(document.querySelectorAll("#alDays [aria-pressed=true]"), function (b) { return +b.getAttribute("data-d"); });
    al.push({ id: Date.now() + "", h: h, m: m, label: $("alLabel").value.trim(), days: days, on: true, last: "" });
    $("alLabel").value = ""; save(); renderAlarms(); render(true);
  });
  $("alList").addEventListener("click", function (e) {
    var li = e.target.closest("li"); if (!li) return;
    var i = al.findIndex(function (a) { return a.id === li.getAttribute("data-id"); }); if (i < 0) return;
    if (e.target.closest(".fc-x")) al.splice(i, 1);
    else if (e.target.type === "checkbox") al[i].on = e.target.checked;
    else return;
    save(); renderAlarms(); render(true);
  });
  function nextAlarm() {
    var best = null, now = new Date();
    al.forEach(function (a) {
      if (!a.on) return;
      for (var k = 0; k < 8; k++) {
        var t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, a.h, a.m, 0);
        if (t <= now) continue;
        if (a.days.length && a.days.indexOf(t.getDay()) < 0) continue;
        if (!best || t < best.t) best = { t: t, a: a };
        break;
      }
    });
    return best;
  }
  function checkAlarms() {
    var n = new Date(), stamp = dayKey(n) + " " + n.getHours() + ":" + n.getMinutes();
    al.forEach(function (a) {
      if (!a.on || a.h !== n.getHours() || a.m !== n.getMinutes() || a.last === stamp) return;
      if (a.days.length && a.days.indexOf(n.getDay()) < 0) return;
      a.last = stamp; if (!a.days.length) a.on = false;
      save(); renderAlarms();
      notify({ title: "Alarm", text: (a.label || "Alarm") + " · " + tlabel(a), alt: { label: "Snooze 5 min", fn: function () {
        var t = new Date(Date.now() + 300000);
        al.push({ id: Date.now() + "", h: t.getHours(), m: t.getMinutes(), label: (a.label || "Alarm") + " (snoozed)", days: [], on: true, last: "" }); save(); renderAlarms();
      } } });
    });
  }
  renderAlarms();

  // ---------- Modes and buttons ----------
  var MODES = ["clock", "study", "timer", "stopwatch", "countdown", "alarm"], mode = "clock", titleNow = "";
  var PLAY = '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>';
  var PAUSE = '<rect x="6" y="4" width="4.2" height="16" rx="1.2"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"/>';
  var FLAG = '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', RESET = '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>';
  function lab(btn, text, icon) { btn.querySelector("span").textContent = text; if (icon) btn.querySelector("svg").innerHTML = icon; }
  var KEYS = {
    clock: "<kbd>F</kbd> full screen &middot; <kbd>1</kbd> to <kbd>6</kbd> switch mode",
    study: "<kbd>Space</kbd> start / pause &middot; <kbd>R</kbd> reset &middot; <kbd>F</kbd> full screen",
    timer: "<kbd>Space</kbd> start / pause &middot; <kbd>R</kbd> reset &middot; <kbd>F</kbd> full screen",
    stopwatch: "<kbd>Space</kbd> start / pause &middot; <kbd>L</kbd> lap &middot; <kbd>R</kbd> reset &middot; <kbd>F</kbd> full screen",
    countdown: "<kbd>F</kbd> full screen &middot; <kbd>1</kbd> to <kbd>6</kbd> switch mode", alarm: "<kbd>F</kbd> full screen &middot; <kbd>1</kbd> to <kbd>6</kbd> switch mode"
  };
  function ui() {
    var run = false, started = false;
    if (mode === "stopwatch") {
      run = sw.running; started = sw.base > 0;
      lab(secBtn, run ? "Lap" : "Reset", run ? FLAG : RESET); secBtn.dataset.act = run ? "lap" : "reset";
    } else if (mode === "timer") {
      run = tm.running; started = tm.left != null; lab(secBtn, "Reset", RESET); secBtn.dataset.act = "reset";
    } else if (mode === "study") {
      run = st.running; started = st.left != null; lab(secBtn, "Reset", RESET); secBtn.dataset.act = "reset";
    } else return;
    lab(goBtn, run ? "Pause" : started ? "Resume" : "Start", run ? PAUSE : PLAY);
    secBtn.disabled = !run && !started;
    goBtn.disabled = mode === "timer" && !run && !started && tmTotal() === 0;
    goBtn.classList.toggle("on", run); goBtn.setAttribute("aria-pressed", run ? "true" : "false");
  }
  function setMode(m) {
    if (MODES.indexOf(m) < 0) m = "clock";
    mode = m; root.setAttribute("data-mode", m);
    document.querySelectorAll("#fcTabs button").forEach(function (b) { var on = b.getAttribute("data-mode") === m; b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; });
    document.querySelectorAll("#fc [data-for]").forEach(function (el) { el.classList.toggle("off", el.getAttribute("data-for").split(" ").indexOf(m) < 0); });
    $("fcCtl").classList.toggle("off", m === "clock" || m === "countdown" || m === "alarm");
    $("fcKeys").innerHTML = KEYS[m];
    if (m === "study") layout(["", ""], false);
    else if (m === "stopwatch") layout(["", "", ""], true);
    else if (m === "countdown") layout(["Days", "Hours", "Minutes", "Seconds"], false);
    else layout(["", "", ""], false);
    if (m === "study") renderStudy();
    ui(); render(true);
  }
  $("fcTabs").addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    var m = b.getAttribute("data-mode"); if (location.hash.slice(1) !== m) location.hash = m; else setMode(m);
  });
  $("fcTabs").addEventListener("keydown", function (e) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    var i = (MODES.indexOf(mode) + (e.key === "ArrowRight" ? 1 : -1) + MODES.length) % MODES.length;
    location.hash = MODES[i]; $("fcTabs").querySelector('[data-mode="' + MODES[i] + '"]').focus();
  });
  window.addEventListener("hashchange", function () { setMode(location.hash.slice(1)); });

  // ---------- Showing the current mode ----------
  function render(jump) {
    var tt = "", v;
    if (mode === "clock" || mode === "alarm") {
      var c = clockVals(); paint(c.v, null, jump); tt = c.v[0] + ":" + c.v[1];
      if (mode === "clock") labelEl.textContent = (S.h24 ? "" : c.ap + " · ") + c.date;
      else { var nx = nextAlarm(); labelEl.textContent = nx ? "Next alarm: " + DAYS[nx.t.getDay()].slice(0, 3) + " " + tlabel(nx.a) + (nx.a.label ? " · " + nx.a.label : "") : "No alarm set"; }
    } else if (mode === "stopwatch") {
      var ms = swElapsed(), s = Math.floor(ms / 1000);
      v = [two(Math.floor(s / 3600)), two(Math.floor(s / 60) % 60), two(s % 60)];
      paint(v, two(Math.floor(ms / 10) % 100), jump); labelEl.textContent = sw.running ? "Running" : sw.base ? "Paused" : "Ready";
      tt = (v[0] !== "00" ? v[0] + ":" : "") + v[1] + ":" + v[2];
    } else if (mode === "timer") {
      var sec = Math.ceil(tmLeft() / 1000);
      v = [two(Math.floor(sec / 3600)), two(Math.floor(sec / 60) % 60), two(sec % 60)];
      paint(v, null, jump); labelEl.textContent = tm.running ? "Counting down" : tm.left != null ? "Paused" : "Set the time below";
      tt = (v[0] !== "00" ? v[0] + ":" : "") + v[1] + ":" + v[2];
    } else if (mode === "study") {
      var ss = Math.ceil(stLeft() / 1000), a = activeTask();
      v = [two(Math.floor(ss / 60)), two(ss % 60)];
      paint(v, null, jump); labelEl.textContent = TYPES[st.type] + (st.type === "work" && a ? " · " + a.t : "");
      tt = v[0] + ":" + v[1];
    } else {
      var left = Math.max(0, Math.ceil((cd.target - Date.now()) / 1000));
      v = [two(Math.floor(left / 86400)), two(Math.floor(left / 3600) % 24), two(Math.floor(left / 60) % 60), two(left % 60)];
      paint(v, null, jump); labelEl.textContent = left ? (cd.title || "Countdown") : (cd.title ? cd.title + " · time's up" : "Time's up");
      tt = (v[0] !== "00" ? v[0] + "d " : "") + v[1] + ":" + v[2] + ":" + v[3];
    }
    var title = tt + " · " + BASE_TITLE + " · " + mode.charAt(0).toUpperCase() + mode.slice(1);
    if (title !== titleNow) { document.title = title; titleNow = title; }
  }
  function tick() {
    var now = Date.now();
    if (tm.running && tm.end <= now) {
      tm.running = false; tm.left = null; save(); ui();
      notify({ title: "Time's up", text: "Your timer finished.", alt: { label: "Restart", fn: function () { tm.end = Date.now() + tmTotal(); tm.running = true; save(); ui(); } } });
    }
    if (st.running && st.end <= now) stFinish();
    if (cd.target && !cd.fired && now >= cd.target) {
      cd.fired = true; save();
      if (now - cd.target < 60000) notify({ title: cd.title || "Countdown finished", text: "The countdown has reached zero." });
    }
    checkAlarms();
    render(false);
  }
  function loop() { tick(); setTimeout(loop, mode === "stopwatch" && sw.running && !document.hidden ? 33 : 100); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) render(true); });

  // ---------- Controls ----------
  var wl = null;
  function wake(on) {
    if (!("wakeLock" in navigator)) return;
    if (on && !wl) navigator.wakeLock.request("screen").then(function (l) { wl = l; l.addEventListener("release", function () { wl = null; }); }, function () {});
    else if (!on && wl) { wl.release(); wl = null; }
  }
  function anyRunning() { return sw.running || tm.running || st.running; }
  function go() {
    unlock();
    if (mode === "stopwatch") { if (sw.running) { sw.base = swElapsed(); sw.running = false; } else { sw.start = Date.now(); sw.running = true; } }
    else if (mode === "timer") {
      if (tm.running) { tm.left = tmLeft(); tm.running = false; }
      else { var l = tm.left != null ? tm.left : tmTotal(); if (l <= 0) return; tm.end = Date.now() + l; tm.running = true; }
    } else if (mode === "study") {
      if (st.running) { st.left = stLeft(); st.running = false; } else { st.end = Date.now() + (st.left != null ? st.left : stTotal()); st.running = true; }
    } else return;
    save(); ui(); render(false); wake(anyRunning());
  }
  function second() {
    if (secBtn.disabled) return;
    if (mode === "stopwatch") {
      if (sw.running) { sw.laps.push(swElapsed()); save(); drawLaps(true); }
      else { sw.base = 0; sw.start = 0; sw.laps = []; save(); drawLaps(); }
    } else if (mode === "timer") { tm.running = false; tm.left = null; save(); }
    else if (mode === "study") { st.running = false; st.left = null; save(); }
    ui(); render(true); wake(anyRunning());
  }
  goBtn.addEventListener("click", go);
  secBtn.addEventListener("click", second);
  skipBtn.addEventListener("click", function () {
    st.type = st.type === "work" ? "short" : "work"; st.running = false; st.left = null; save(); ui(); renderStudy(); render(true);
  });

  // ---------- Theme, 12 / 24 hour, full screen ----------
  var themeBtns = root.querySelectorAll(".sw-themes button");
  function theme(name) {
    root.setAttribute("data-theme", name); S.theme = name; save();
    themeBtns.forEach(function (b) { b.setAttribute("aria-checked", b.getAttribute("data-theme") === name ? "true" : "false"); });
  }
  themeBtns.forEach(function (b) { b.addEventListener("click", function () { theme(b.getAttribute("data-theme")); }); });
  theme(["dark", "light", "midnight", "sand"].indexOf(S.theme) < 0 ? "dark" : S.theme);
  var h24 = $("fcH24");
  function drawH24() { h24.textContent = S.h24 ? "24h" : "12h"; h24.setAttribute("aria-pressed", S.h24 ? "true" : "false"); }
  h24.addEventListener("click", function () { S.h24 = !S.h24; save(); drawH24(); renderAlarms(); render(true); });
  drawH24();

  var fs = $("swFs");
  function fsChange() {
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement) || stage.classList.contains("pseudo-fs");
    fs.setAttribute("aria-label", on ? "Exit full screen" : "Full screen");
    document.documentElement.classList.toggle("fc-lock", stage.classList.contains("pseudo-fs"));
  }
  function fullscreen() {
    var on = document.fullscreenElement || document.webkitFullscreenElement;
    if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else if (stage.requestFullscreen) stage.requestFullscreen().catch(function () {});
    else if (stage.webkitRequestFullscreen) stage.webkitRequestFullscreen();
    else { stage.classList.toggle("pseudo-fs"); fsChange(); }
  }
  fs.addEventListener("click", fullscreen);
  document.addEventListener("fullscreenchange", fsChange);
  document.addEventListener("webkitfullscreenchange", fsChange);

  // ---------- Keyboard ----------
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (current) { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); closeRing(false); } return; }
    var tag = (e.target && e.target.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    var k = e.key.toLowerCase();
    if (k === " " || k === "spacebar") { if (tag === "BUTTON" || tag === "A") return; e.preventDefault(); go(); }
    else if (k === "l" && mode === "stopwatch" && sw.running) second();
    else if (k === "r" && !$("fcCtl").classList.contains("off")) { if (!(mode === "stopwatch" && sw.running)) second(); }
    else if (k === "f") fullscreen();
    else if (/^[1-6]$/.test(k)) location.hash = MODES[+k - 1];
    else if (k === "escape" && stage.classList.contains("pseudo-fs")) { stage.classList.remove("pseudo-fs"); fsChange(); }
  });

  // ---------- Start ----------
  drawLaps();
  setMode(MODES.indexOf(location.hash.slice(1)) >= 0 ? location.hash.slice(1) : "clock");
  if (anyRunning()) wake(true);
  loop();
})();
