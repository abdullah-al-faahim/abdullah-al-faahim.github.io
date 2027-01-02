// Wall of Fame: filter, sort, popup with a link of its own per piece, a tour, a random pick, and a visitor
// certificate for people who look around. What a visitor has seen stays in their browser. Without this
// script the page is still a readable list with every story and link.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var grid = $("wfGrid"), pop = $("wfPop"), cert = $("wfCert");
  if (!grid || !pop || !pop.showModal) { document.documentElement.classList.remove("js"); return; }
  var all = [].slice.call(grid.children);
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var NEED = +grid.dataset.need, KEY = "wall-of-fame-seen";

  // ---- What has been seen
  var seen = {};
  try { JSON.parse(localStorage.getItem(KEY) || "[]").forEach(function (s) { seen[s] = 1; }); } catch (e) {}
  function found() { return all.filter(function (p) { return seen[p.id]; }).length; }
  function progress() {
    var n = found();
    all.forEach(function (p) { p.classList.toggle("seen", !!seen[p.id]); });
    $("wfFoundText").textContent = n < NEED
      ? (n ? "You\u2019ve seen " + n + " of " + all.length + ". " : "") + "Open " + (NEED - n) + (n ? " more" : NEED > 1 ? " pieces" : " piece") + " to earn a certificate of your own."
      : n < all.length ? "You\u2019ve seen " + n + " of " + all.length + " pieces." : "You\u2019ve seen the whole wall. Thank you!";
    document.querySelector(".wf-track i").style.width = Math.min(100, 100 * n / (n < NEED ? NEED : all.length)) + "%";
    $("wfClaim").hidden = !NEED || n < NEED;
  }
  function mark(p) {
    if (seen[p.id]) return;
    seen[p.id] = 1;
    try { localStorage.setItem(KEY, JSON.stringify(Object.keys(seen))); } catch (e) {}
    progress();
    if (NEED && found() === NEED) confetti(pop);
  }

  // ---- Filter and order; pieces glide to their new place
  var kind = "all", chips = [].slice.call(document.querySelectorAll("#wfFilters button"));
  function shown() { return [].slice.call(grid.children).filter(function (p) { return !p.hidden; }); }
  function arrange() {
    var before = calm ? null : all.map(function (p) { return p.hidden ? null : p.getBoundingClientRect(); });
    var how = $("wfSort").value, year = function (p) { return +p.dataset.year; };
    all.slice().sort(function (a, b) {
      if (how === "wall" || year(a) === year(b)) return all.indexOf(a) - all.indexOf(b);
      if (!year(a) || !year(b)) return year(a) ? -1 : 1;             // undated pieces go last
      return how === "new" ? year(b) - year(a) : year(a) - year(b);
    }).forEach(function (p) { p.hidden = kind !== "all" && p.dataset.kind !== kind; grid.appendChild(p); });
    var n = shown().length;
    $("wfCount").textContent = n + (n === 1 ? " piece" : " pieces") + " shown";
    if (before) all.forEach(function (p, i) {
      if (p.hidden || !p.animate) return;
      var a = before[i], b = p.getBoundingClientRect();
      if (b.top > innerHeight && (!a || a.top > innerHeight)) return;
      p.animate(a ? [{ transform: "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px)" }, { transform: "none" }]
        : [{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" });
    });
  }
  chips.forEach(function (c) {
    c.addEventListener("click", function () {
      kind = c.dataset.k;
      chips.forEach(function (x) { x.setAttribute("aria-pressed", x === c); });
      arrange();
    });
  });
  $("wfSort").addEventListener("change", arrange);

  // ---- Popup
  var list = [], at = 0, tour = false;
  function show(i) {
    at = (i + list.length) % list.length;
    var p = list[at], stage = $("wfStage"), body = $("wfBody");
    stage.textContent = "";
    if (p.dataset.img) {
      var img = new Image();
      img.alt = p.querySelector(".wf-more h2").textContent;
      img.src = p.dataset.img;
      var frame = document.createElement("span");
      frame.style.setProperty("--r", p.dataset.ratio);
      img.style.backgroundImage = "url(" + p.dataset.thumb + ")";
      frame.className = "wf-framed";
      frame.appendChild(img);
      stage.appendChild(frame);
    } else {
      var f = p.querySelector(".wf-face").cloneNode(true);
      f.removeAttribute("style");
      f.setAttribute("aria-hidden", "true");
      stage.appendChild(f);
    }
    body.innerHTML = p.querySelector(".wf-more").innerHTML;
    body.querySelector("h2").id = "wfPopTitle";
    $("wfKind").textContent = p.querySelector(".wf-open .sr").textContent.replace(/:\s*$/, "");
    $("wfPos").textContent = (tour ? "Tour stop " : "") + (at + 1) + " of " + list.length;
    $("wfPrev").hidden = $("wfNext").hidden = list.length < 2;
    $("wfShare").lastChild.textContent = "Share";
    history.replaceState(null, "", "#" + p.id);
    pop.scrollTop = 0;
    mark(p);
  }
  function open(pieces, p, isTour) {
    list = pieces; tour = !!isTour;
    if (!pop.open) pop.showModal();
    show(Math.max(0, pieces.indexOf(p)));
  }
  grid.addEventListener("click", function (e) {
    var a = e.target.closest(".wf-open");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    open(shown(), a.parentNode);
  });
  $("wfPrev").addEventListener("click", function () { show(at - 1); });
  $("wfNext").addEventListener("click", function () { show(at + 1); });
  $("wfClose").addEventListener("click", function () { pop.close(); });
  pop.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") show(at - 1);
    if (e.key === "ArrowRight") show(at + 1);
  });
  [pop, cert].forEach(function (d) { d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); });
  pop.addEventListener("close", function () {
    history.replaceState(null, "", location.pathname + location.search);
    var a = list[at] && list[at].querySelector(".wf-open");
    if (a && !list[at].hidden) { a.focus({ preventScroll: true }); a.scrollIntoView({ block: "nearest" }); }
  });
  var x0 = null;
  pop.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  pop.addEventListener("touchend", function (e) {
    if (!x0) return;
    var t = e.changedTouches[0], dx = t.clientX - x0.clientX, dy = t.clientY - x0.clientY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) show(at + (dx < 0 ? 1 : -1));
    x0 = null;
  });
  $("wfShare").addEventListener("click", function () {
    var label = $("wfShare").lastChild, url = location.href;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
    var ask = function () { window.prompt("Copy this link", url); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { label.textContent = "Link copied"; }, ask); else ask();
  });

  // ---- Tour (the highlighted pieces, oldest first) and random pick (something new if possible)
  var stops = all.filter(function (p) { return "tour" in p.dataset; }).sort(function (a, b) { return (a.dataset.year || 0) - (b.dataset.year || 0); });
  stops = stops.filter(function (p) { return +p.dataset.year; }).concat(stops.filter(function (p) { return !+p.dataset.year; }));
  if ($("wfTour")) $("wfTour").hidden = !stops.length;
  if ($("wfTour")) $("wfTour").addEventListener("click", function () { open(stops, stops[0], true); });
  if ($("wfRandom")) $("wfRandom").addEventListener("click", function () {
    var fresh = all.filter(function (p) { return !seen[p.id]; }), from = fresh.length ? fresh : all;
    open(all, from[Math.floor(Math.random() * from.length)]);
  });
  function fromLink() {
    var p = location.hash && $(decodeURIComponent(location.hash.slice(1)));
    if (p && all.indexOf(p) > -1) open(all, p);
  }
  addEventListener("hashchange", fromLink);

  // ---- Pieces lean towards the mouse
  if (!calm && matchMedia("(hover: hover) and (pointer: fine)").matches) grid.addEventListener("pointermove", function (e) {
    var a = e.target.closest(".wf-open");
    if (!a) return;
    var f = a.firstElementChild.nextElementSibling, r = a.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    f.style.setProperty("--ry", ((x - .5) * 9).toFixed(1) + "deg");
    f.style.setProperty("--rx", ((.5 - y) * 9).toFixed(1) + "deg");
    f.style.setProperty("--mx", (x * 100).toFixed() + "%");
    f.style.setProperty("--my", (y * 100).toFixed() + "%");
    if (!a.onpointerleave) a.onpointerleave = function () { f.style.removeProperty("--rx"); f.style.removeProperty("--ry"); };
  });

  function confetti(where) {
    if (calm || !where.animate) return;
    var colours = ["#6b4aff", "#f2b91d", "#15803d", "#e5484d", "#8f7eff"], r = where.getBoundingClientRect();
    for (var i = 0; i < 70; i++) (function () {
      var b = document.createElement("i"), x = r.left + r.width / 2, y = r.top + r.height / 3;
      b.className = "wf-bit";
      b.style.background = colours[i % colours.length];
      where.appendChild(b);
      b.animate([{ transform: "translate(" + x + "px," + y + "px)", opacity: 1 },
        { transform: "translate(" + (x + (Math.random() - .5) * 700) + "px," + (y + 120 + Math.random() * 420) + "px) rotate(" + Math.random() * 900 + "deg)", opacity: 0 }],
        { duration: 1300 + Math.random() * 1100, easing: "cubic-bezier(.15,.6,.4,1)" }).onfinish = function () { b.remove(); };
    })();
  }

  // ---- Visitor certificate, drawn in the browser
  var canvas = $("wfCanvas"), nameBox = $("wfName");
  function draw() {
    var c = canvas.getContext("2d"), W = canvas.width, H = canvas.height, who = nameBox.value.trim() || "Curious Visitor";
    var line = function (text, y, font, colour) { c.font = font; c.fillStyle = colour; c.fillText(text, W / 2, y); };
    var fit = function (text, y, weight, size, colour) {          // as large as the certificate is wide enough for
      var font;
      do { font = weight + " " + size + "px Sora, 'Hind Siliguri', 'Noto Sans Bengali', sans-serif"; c.font = font; size -= 4; } while (c.measureText(text).width > W - 300 && size > 24);
      line(text, y, font, colour);
    };
    c.fillStyle = "#fffdf6"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "#5a25ff"; c.lineWidth = 22; c.strokeRect(40, 40, W - 80, H - 80);
    c.strokeStyle = "#cdbf93"; c.lineWidth = 3; c.strokeRect(74, 74, W - 148, H - 148);
    c.textAlign = "center";
    fit(canvas.dataset.title, 270, 400, 92, "#1e066f");
    line(canvas.dataset.line, 380, "400 34px Sora, sans-serif", "#6a6a75");
    fit(who, 530, 600, 104, "#151515");
    line("for exploring " + found() + " of " + all.length + " pieces on the", 650, "400 38px Sora, sans-serif", "#151515");
    line(canvas.dataset.wall, 706, "400 38px Sora, sans-serif", "#151515");
    c.beginPath(); c.arc(W / 2, 856, 74, 0, 7); c.fillStyle = "#f2b91d"; c.fill();
    c.beginPath(); c.arc(W / 2, 856, 58, 0, 7); c.strokeStyle = "#fff3c4"; c.lineWidth = 5; c.stroke();
    c.beginPath();
    for (var i = 0; i < 10; i++) { var r = i % 2 ? 17 : 40, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(W / 2 + r * Math.cos(a), 858 + r * Math.sin(a)); }
    c.fillStyle = "#3b2a00"; c.fill();
    line(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + "  \u00b7  abdullahalfahim.bd/wall-of-fame", 1010, "400 28px Sora, sans-serif", "#6a6a75");
  }
  $("wfClaim").addEventListener("click", function () {
    cert.showModal(); draw(); confetti(cert);
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("400 40px Sora"), document.fonts.load("600 40px Sora")]).then(draw, function () {});
  });
  nameBox.addEventListener("input", draw);
  nameBox.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); });
  $("wfSave").addEventListener("click", function () {
    canvas.toBlob(function (blob) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = canvas.dataset.title + ".png";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    }, "image/png");
  });

  if ($("wfSort").value !== "wall") { var calmWas = calm; calm = true; arrange(); calm = calmWas; }   // another order chosen in the admin panel
  progress();
  fromLink();
})();
