/* Site-wide motion: scroll progress bar, staggered reveals, headline word-in, card tilt and glow,
   magnetic buttons with a click ripple, smooth anchors and a soft page fade.
   Loaded on every page by assets/footer.js. Everything switches off for "reduce motion" and
   touch-only devices skip the pointer effects. Safe to remove: the pages work without it. */
(function () {
  "use strict";
  if (window.__motion) return;
  window.__motion = true;
  var doc = document.documentElement;
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  var css = [
    "html{scroll-behavior:smooth}",
    ".mo-bar{position:fixed;left:0;top:0;height:3px;width:100%;transform:scaleX(0);transform-origin:0 50%;z-index:9999;pointer-events:none;background:linear-gradient(90deg,#6b4aff,#b4ff3c);will-change:transform}",
    ".mo-pre .mo{opacity:0;transform:translateY(26px) scale(.985)}",
    ".mo{transition:opacity .7s cubic-bezier(.2,.7,.2,1) var(--d,0ms),transform .7s cubic-bezier(.2,.7,.2,1) var(--d,0ms)}",
    ".mo.mo-in{opacity:1!important;transform:none!important}",
    ".mo-w{display:inline-block;opacity:0;transform:translateY(.55em);animation:mo-word .7s cubic-bezier(.2,.7,.2,1) forwards;animation-delay:calc(var(--i)*55ms + 120ms)}",
    "@keyframes mo-word{to{opacity:1;transform:none}}",
    ".mo-tilt{transition:transform .5s cubic-bezier(.2,.7,.2,1),box-shadow .3s ease}",
    ".mo-tilt.mo-live{transition:transform .12s ease-out,box-shadow .3s ease;transform:perspective(900px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg)) translateY(-4px)!important;box-shadow:0 18px 40px -18px rgb(20 10 60/.35);position:relative;z-index:2}",
    ".mo-tilt::after{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(260px circle at var(--mx,50%) var(--my,50%),rgb(255 255 255/.22),transparent 60%)}",
    ".mo-tilt.mo-live::after{opacity:1}",
    ".mo-tilt img{transition:transform .6s cubic-bezier(.2,.7,.2,1)}",
    ".mo-tilt.mo-live img{transform:scale(1.04)}",
    ".mo-mag{transition:transform .25s cubic-bezier(.2,.7,.2,1)}",
    ".mo-rip{position:absolute;border-radius:50%;pointer-events:none;background:rgb(255 255 255/.45);transform:scale(0);animation:mo-rip .6s ease-out forwards}",
    "@keyframes mo-rip{to{transform:scale(1);opacity:0}}",
    ".btn,.u2-btn,.sf-top{position:relative;overflow:hidden}",
    ".btn:active,.u2-btn:active{transform:scale(.97)}",
    "body{animation:mo-fade .45s ease both}",
    "@keyframes mo-fade{from{opacity:0}to{opacity:1}}",
    ".sf-col a,.socials a{transition:transform .2s ease,color .2s ease,border-color .2s ease}",
    ".sf-col a:hover{transform:translateX(4px)}",
    ".socials a:hover{transform:translateY(-3px)}",
    "@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.mo-bar{display:none}.mo-pre .mo{opacity:1;transform:none}.mo-w{animation:none;opacity:1;transform:none}body{animation:none}}"
  ].join("\n");
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);
  if (calm) return;

  // 1. Scroll progress bar
  var bar = document.createElement("div");
  bar.className = "mo-bar";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var tick = false;
  function prog() {
    tick = false;
    var h = doc.scrollHeight - innerHeight;
    bar.style.transform = "scaleX(" + (h > 0 ? Math.min(1, scrollY / h) : 0) + ")";
  }
  addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(prog); } }, { passive: true });
  prog();

  // 2. Headline: the first h1 slides in word by word
  var h1 = document.querySelector("h1");
  if (h1 && !h1.closest(".post, article") && h1.textContent.length < 140) {
    var i = 0, walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT), nodes = [], n;
    while ((n = walker.nextNode())) if (n.nodeValue.trim()) nodes.push(n);
    nodes.forEach(function (t) {
      var frag = document.createDocumentFragment();
      t.nodeValue.split(/(\s+)/).forEach(function (p) {
        if (!p) return;
        if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(" ")); return; }
        var s = document.createElement("span");
        s.className = "mo-w";
        s.style.setProperty("--i", i++);
        s.textContent = p;
        frag.appendChild(s);
      });
      t.parentNode.replaceChild(frag, t);
    });
  }

  // 3. Staggered reveals for everything that is not already animated by .rv
  if ("IntersectionObserver" in window) {
    var sel = "main section h2, main section .sub, .sf-cta .hero-actions, .socials li, .card, .post-card, .sp-card, .al-card, .why-card, .u2-card, .qf-card, .panel, .num, .client, .sf-col, .sf-brand, .sf-news, figure";
    var seen = new Set(), els = [];
    document.querySelectorAll(sel).forEach(function (el) {
      if (el.closest(".rv, .mo, .filters-wrap, [hidden], .hero, .u2-hero, header")) return;
      if (el.classList.contains("rv")) return;
      var r = el.getBoundingClientRect();
      if (r.top < innerHeight * 0.9 && r.bottom > 0) return;   // already on screen: leave it alone
      if (seen.has(el)) return;
      seen.add(el);
      els.push(el);
    });
    var idx = new Map();
    els.forEach(function (el) {
      var p = el.parentElement, k = idx.get(p) || 0;
      idx.set(p, k + 1);
      el.classList.add("mo");
      el.style.setProperty("--d", Math.min(k, 6) * 70 + "ms");
    });
    doc.classList.add("mo-pre");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        e.target.classList.add("mo-in");
        setTimeout(function () { e.target.classList.remove("mo"); e.target.classList.remove("mo-in"); e.target.style.removeProperty("--d"); }, 1200);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
    setTimeout(function () { els.forEach(function (el) { el.classList.add("mo-in"); }); }, 6000);   // never leave anything hidden
  }

  // 4. Pointer effects (mouse / trackpad only)
  if (!fine) return;
  var cardSel = ".card, .post-card, .sp-card, .al-card, .why-card, .u2-card, .qf-card";
  document.querySelectorAll(cardSel).forEach(function (el) {
    if (el.offsetWidth > 560 || el.offsetHeight > 640 || el.closest(".mk-bio")) return;
    el.classList.add("mo-tilt");
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty("--ry", ((x - 0.5) * 7).toFixed(2) + "deg");
      el.style.setProperty("--rx", ((0.5 - y) * 7).toFixed(2) + "deg");
      el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
      el.classList.add("mo-live");
    });
    el.addEventListener("pointerleave", function () { el.classList.remove("mo-live"); });
  });

  document.querySelectorAll(".btn, .u2-btn").forEach(function (b) {
    b.classList.add("mo-mag");
    b.addEventListener("pointermove", function (e) {
      var r = b.getBoundingClientRect();
      b.style.transform = "translate(" + ((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1) + "px," + ((e.clientY - r.top - r.height / 2) * 0.2).toFixed(1) + "px)";
    });
    b.addEventListener("pointerleave", function () { b.style.transform = ""; });
    b.addEventListener("pointerdown", function (e) {
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2, s = document.createElement("span");
      s.className = "mo-rip";
      s.style.cssText = "width:" + d + "px;height:" + d + "px;left:" + (e.clientX - r.left - d / 2) + "px;top:" + (e.clientY - r.top - d / 2) + "px";
      b.appendChild(s);
      setTimeout(function () { s.remove(); }, 650);
    });
  });
})();
