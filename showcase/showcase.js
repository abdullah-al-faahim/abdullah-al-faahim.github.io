(function () {
  var root = document.documentElement;
  var now = new Date();

  document.querySelectorAll("[data-years]").forEach(function (el) {
    el.textContent = now.getFullYear() - (+el.dataset.years || 2018);
  });
  document.getElementById("year").textContent = now.getFullYear();

  // Mobile menu
  var menu = document.querySelector(".menu");
  var links = document.getElementById("links");
  function setMenu(open) {
    links.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", open);
    menu.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  menu.addEventListener("click", function () { setMenu(!links.classList.contains("open")); });
  links.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });

  // Submenus (About, Apps): click or keyboard opens one (hover does too on desktop, in CSS)
  document.querySelectorAll(".sub-toggle").forEach(function (toggle, _, all) {
    var item = toggle.closest(".has-sub");
    function set(open) {
      item.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", open);
    }
    toggle.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = !item.classList.contains("open");
      all.forEach(function (t) { if (t !== toggle) t.closest(".has-sub").classList.remove("open"), t.setAttribute("aria-expanded", false); });
      set(open);
    });
    document.addEventListener("click", function (e) { if (!item.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { set(false); } });
    item.querySelectorAll(".sub a").forEach(function (a) {
      a.addEventListener("click", function () { set(false); a.blur(); });
    });
  });

  // Header shadow once scrolled
  var top = document.querySelector(".top");
  function onScroll() { top.classList.toggle("scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Work grid: filters and "show more"
  var FIRST = window.matchMedia("(max-width: 720px)").matches ? 6 : 12;
  var cards = Array.prototype.slice.call(document.querySelectorAll("#grid .card"));
  var filters = document.querySelectorAll("#filters button");
  var more = document.getElementById("more");
  var expanded = false;
  var current = "all";

  function apply() {
    var shown = 0;
    cards.forEach(function (card) {
      var match = current === "all" || card.dataset.c === current;
      var visible = match && (expanded || current !== "all" || shown < FIRST);
      card.hidden = !visible;
      if (visible) { shown++; card.classList.add("in"); }
    });
    more.hidden = expanded || current !== "all";
  }
  filters.forEach(function (button) {
    button.addEventListener("click", function () {
      current = button.dataset.c;
      filters.forEach(function (b) { b.setAttribute("aria-pressed", b === button); });
      apply();
    });
  });
  more.addEventListener("click", function () {
    expanded = true;
    apply();
    var next = cards[FIRST];
    if (next) next.focus();
  });
  apply();

  // Lightbox
  var lb = document.getElementById("lb");
  var lbImg = document.getElementById("lbImg");
  var lbTitle = document.getElementById("lbTitle");
  var lbCat = document.getElementById("lbCat");
  var lbLink = document.getElementById("lbLink");
  var index = 0;
  var opener = null;

  function visibleCards() { return cards.filter(function (c) { return !c.hidden; }); }
  function show(card) {
    var list = visibleCards();
    index = list.indexOf(card);
    lbImg.src = card.dataset.full;
    lbImg.alt = card.dataset.title;
    lbTitle.textContent = card.dataset.title;
    lbCat.textContent = card.dataset.cat + " · " + card.dataset.src;
    lbLink.href = card.dataset.url;
    lbLink.lastChild.textContent = "View on " + card.dataset.src;
  }
  function step(d) {
    var list = visibleCards();
    show(list[(index + d + list.length) % list.length]);
  }
  cards.forEach(function (card) {
    card.addEventListener("click", function () {
      opener = card;
      show(card);
      if (typeof lb.showModal === "function") lb.showModal();
      else window.open(card.dataset.url, "_blank", "noopener");
    });
  });
  document.getElementById("lbClose").addEventListener("click", function () { lb.close(); });
  document.getElementById("lbPrev").addEventListener("click", function () { step(-1); });
  document.getElementById("lbNext").addEventListener("click", function () { step(1); });
  lb.addEventListener("click", function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  lb.addEventListener("close", function () { if (opener) opener.focus(); });

  // Swipe between projects on touch screens
  var x0 = null;
  lb.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    x0 = null;
  });

  // Apps whose page isn't published yet: switch the card to it as soon as the address answers
  document.querySelectorAll(".app[data-live]").forEach(function (card) {
    if (!window.fetch) return;
    var url = card.dataset.live;
    fetch(url, { method: "HEAD", cache: "no-store" }).then(function (r) {
      if (!r.ok) return;
      var btns = card.querySelectorAll(".acts .btn");
      var primary = btns[0], secondary = btns[1];
      var arrow = primary.querySelector("svg");
      // The page is live: open it under the site menu at /apps/<repo>/
      url = card.dataset.open || url;
      primary.href = url;
      primary.textContent = "Open app page ";
      if (arrow) primary.appendChild(arrow);
      if (secondary) { secondary.href = card.dataset.apk; secondary.textContent = "Download APK"; }
      card.querySelector(".url").textContent = location.host + url;
    }).catch(function () {});
  });

  // Viewer dialog: app live pages open in a frame; Behance and Dribbble open a
  // profile preview (those sites refuse to be framed, so the preview is built from my own work)
  (function () {
    var box = document.getElementById("viewBox");
    if (!box || typeof box.showModal !== "function") return;
    var frame = document.getElementById("vbFrame");
    var title = document.getElementById("vbTitle");
    var sub = document.getElementById("vbSub");
    var openLink = document.getElementById("vbOpen");
    var panels = box.querySelectorAll(".pf-panel");
    var opener = null;

    function show(t, s, url, label) {
      title.textContent = t;
      sub.textContent = s;
      openLink.href = url;
      openLink.lastChild.textContent = label;
      box.showModal();
    }
    function hideAll() {
      panels.forEach(function (p) { p.hidden = true; });
      frame.hidden = true;
      frame.removeAttribute("src");
      box.classList.remove("framed");
    }
    function openFrame(url, name) {
      hideAll();
      frame.hidden = false;
      frame.title = name + " live page";
      frame.src = url;
      box.classList.add("framed");
      // "Open" leads to the app page under the site menu (/apps/<repo>/) when it is one of the app pages
      var full = /^\/[^\/]+\/$/.test(url) && document.querySelector('#appsSub a[href="/apps' + url + '"]') ? "/apps" + url : url;
      show(name, location.host + url, full, "Open in new tab");
    }
    function openProfile(kind) {
      hideAll();
      var panel = box.querySelector('.pf-panel[data-panel="' + kind + '"]');
      if (!panel) return false;
      panel.hidden = false;
      panel.querySelectorAll("img").forEach(function (img) { img.loading = "eager"; });
      box.querySelector(".vb-body").scrollTop = 0;
      show(panel.dataset.title, panel.dataset.sub, panel.dataset.url, panel.dataset.label);
      return true;
    }

    document.addEventListener("click", function (e) {
      var a = e.target.closest("[data-frame], [data-profile]");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      opener = a;
      if (a.hasAttribute("data-frame")) openFrame(a.getAttribute("href"), a.dataset.title || a.textContent.trim());
      else if (!openProfile(a.dataset.profile)) window.open(a.href, "_blank", "noopener");
    });
    document.getElementById("vbClose").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("close", function () {
      frame.removeAttribute("src");
      if (opener) opener.focus();
    });
  })();

  // CV preview: every [data-cv] link opens the pages in a dialog; without JS the link opens the PDF.
  // The dialog has its own address, /#cv, so the "Copy link" button gives a link that opens it directly.
  (function () {
    var box = document.getElementById("cvBox");
    if (!box || typeof box.showModal !== "function") return;
    var opener = null;
    var plain = function () { return location.pathname + location.search; };
    function openCv(from) {
      opener = from || null;
      box.querySelectorAll("img").forEach(function (img) { img.loading = "eager"; });
      if (!box.open) box.showModal();
      box.querySelector(".cv-pages").scrollTop = 0;
      if (location.hash !== "#cv") history.replaceState(null, "", plain() + "#cv");
    }
    document.querySelectorAll("[data-cv]").forEach(function (link) {
      link.addEventListener("click", function (e) {
        e.preventDefault();
        openCv(link);
      });
    });
    document.getElementById("cvClose").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("close", function () {
      if (location.hash === "#cv") history.replaceState(null, "", plain());
      if (opener) opener.focus();
    });

    // Copy the direct link to this dialog
    var copy = document.getElementById("cvCopy");
    if (copy) {
      var label = copy.querySelector("span");
      copy.addEventListener("click", function () {
        var url = location.origin + location.pathname + "#cv";
        var done = function () {
          label.textContent = "Link copied";
          copy.classList.add("copied");
          setTimeout(function () { label.textContent = "Copy link"; copy.classList.remove("copied"); }, 2200);
        };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(done, function () { window.prompt("Copy this link", url); });
        else window.prompt("Copy this link", url);
      });
    }

    // Opening the site at /#cv (or switching to it) shows the CV straight away
    if (location.hash === "#cv") openCv();
    window.addEventListener("hashchange", function () { if (location.hash === "#cv") openCv(); });
  })();

  // Clients strip: the page ships with every logo, sized by tools/process_clients.py. The deploy
  // rewrites clients/clients.json from the clients/ folder, so a fresh list replaces the built one.
  (function () {
    var strip = document.getElementById("logoStrip");
    if (!strip) return;
    var row = strip.querySelector(".logo-row");
    var logos = Array.prototype.map.call(row.children, function (el) {
      var img = el.querySelector("img");
      return { name: el.title, src: img.getAttribute("src"), w: +img.getAttribute("width") || 0, h: +img.getAttribute("height") || 0, dark: el.classList.contains("dark") };
    });

    function tile(l) {
      var span = document.createElement("span");
      span.className = l.dark ? "client dark" : "client";
      span.title = l.name;
      var img = document.createElement("img");
      img.src = l.src;
      img.alt = l.name;
      img.decoding = "async";
      if (l.w && l.h) {
        img.width = l.w; img.height = l.h;
        img.style.setProperty("--w", l.w + "px");
        img.style.setProperty("--h", l.h + "px");
      }
      span.appendChild(img);
      return span;
    }
    // A second row, scrolling the other way
    var row2 = document.createElement("div");
    row2.className = "logo-row rev";
    strip.appendChild(row2);

    function fill(r, set) {
      r.textContent = "";
      set.forEach(function (l) { r.appendChild(tile(l)); });
      // Repeat the set until one half is wider than the screen, then double it so the loop is seamless
      var one = r.scrollWidth || 1;
      var copies = Math.max(1, Math.ceil((window.innerWidth * 1.2) / one));
      var half = [];
      for (var c = 0; c < copies; c++) set.forEach(function (l) { half.push(l); });
      r.textContent = "";
      half.concat(half).forEach(function (l) { r.appendChild(tile(l)); });
      r.style.animationDuration = Math.max(20, (one * copies) / 40) + "s";
    }
    function render() {
      // Alternate logos between the two rows; with only a few, both rows show them all
      var a = logos.filter(function (_, i) { return i % 2 === 0; });
      var b = logos.filter(function (_, i) { return i % 2 === 1; });
      if (logos.length < 8) { a = logos; b = logos.slice().reverse(); }
      fill(row, a);
      fill(row2, b);
    }

    render();
    if (!window.fetch) return;
    fetch(strip.dataset.folder + "/clients.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw r; return r.json(); })
      .then(function (list) {
        if (!Array.isArray(list) || !list.length || typeof list[0] !== "object") return;
        var same = list.length === logos.length && list.every(function (l, i) { return l.src === logos[i].src; });
        if (!same) { logos = list; render(); }
      })
      .catch(function () {});
  })();

  // Reveal on scroll and highlight the current section in the nav
  if ("IntersectionObserver" in window) {
    var reveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          reveal.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".rv").forEach(function (el) { reveal.observe(el); });

    var navLinks = links.querySelectorAll("a");
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          if (a.getAttribute("href") === "#" + entry.target.id) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
        document.querySelectorAll(".has-sub").forEach(function (h) {
          h.classList.toggle("child-current", !!h.querySelector(".sub a[aria-current]"));
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    document.querySelectorAll("main section[id]").forEach(function (s) { spy.observe(s); });
  } else {
    document.querySelectorAll(".rv").forEach(function (el) { el.classList.add("in"); });
  }
})();

// Readers count from GoatCounter (fahim.goatcounter.com), filled in after the page settles.
// Hidden until a number arrives, so nothing shows if the counter is off or unreachable.
(function () {
  var els = document.querySelectorAll("[data-reads]");
  if (!els.length || !window.fetch) return;
  function put(path, n) {
    document.querySelectorAll('[data-reads="' + path + '"]').forEach(function (el) {
      el.textContent = " · " + n + (n === "1" ? " reader" : " readers");
      el.hidden = false;
    });
  }
  function load() {
    var seen = {};
    els.forEach(function (el) {
      var path = el.getAttribute("data-reads");
      if (seen[path]) return;
      seen[path] = true;
      var key = "reads2:" + path, hit = null;
      try { hit = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (e) {}
      if (hit && Date.now() - hit.t < 600000) return hit.n && put(path, hit.n);
      // "start" = the day counting began: it also skips a stale cached 0 that the plain URL kept serving
      fetch("https://fahim.goatcounter.com/counter/" + encodeURIComponent(path) + ".json?start=2026-11-09")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var n = d && String(d.count || "").trim();
          if (n && n !== "0") put(path, n);
          try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), n: n || "" })); } catch (e) {}
        })
        .catch(function () {});
    });
  }
  var idle = window.requestIdleCallback || function (f) { setTimeout(f, 800); };
  if (document.readyState === "complete") idle(load); else addEventListener("load", function () { idle(load); });
})();

/* Back to top button */
(function () {
  if (document.querySelector(".to-top")) return;
  var b = document.createElement("button");
  b.type = "button";
  b.className = "to-top";
  b.setAttribute("aria-label", "Back to top");
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>';
  document.body.appendChild(b);
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  b.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    // Move keyboard focus to the top of the page without showing the hidden "Skip to content" link
    var m = document.querySelector("header") || document.body;
    if (!m.hasAttribute("tabindex")) m.setAttribute("tabindex", "-1");
    m.style.outline = "none";
    m.focus({ preventScroll: true });
  });
  var on = false;
  function check() {
    var s = window.scrollY > window.innerHeight * 1.5;
    if (s !== on) { on = s; b.classList.toggle("show", s); }
  }
  addEventListener("scroll", check, { passive: true });
  check();
})();

// Stats: each number counts up once, the first time its row scrolls into view (skipped for reduced motion).
(function () {
  if (window.__statCounters) return;
  window.__statCounters = true;
  var grids = document.querySelectorAll(".num-grid");
  if (!grids.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  function digits(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (/\d/.test(n.nodeValue)) return n;
    return null;
  }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  grids.forEach(function (grid) {
    var items = [];
    grid.querySelectorAll(".num b").forEach(function (b) {
      var node = digits(b), m = node && node.nodeValue.match(/^(\D*)(\d[\d,]*)([\s\S]*)$/);
      if (!m) return;
      var span = document.createElement("span");
      span.className = "cnt";
      node.parentNode.insertBefore(span, node);
      span.appendChild(node);
      var it = { node: node, pre: m[1], to: parseInt(m[2].replace(/,/g, ""), 10), suf: m[3], span: span };
      span.style.minWidth = span.getBoundingClientRect().width + "px";   // keep the final width so nothing jumps while counting
      node.nodeValue = it.pre + "0" + it.suf;
      items.push(it);
    });
    if (!items.length) return;
    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      var start = null, dur = 1500;
      function frame(ts) {
        if (start === null) start = ts;
        var t = Math.min(1, (ts - start) / dur);
        items.forEach(function (it) { it.node.nodeValue = it.pre + Math.round(it.to * ease(t)) + it.suf; });
        if (t < 1) requestAnimationFrame(frame);
        else items.forEach(function (it) { it.span.style.minWidth = ""; });
      }
      requestAnimationFrame(frame);
    }, { threshold: 0.35 });
    io.observe(grid);
  });
})();

/* ---------- Home: the app cards as an auto-swiping carousel ---------- */
(function () {
  var list = document.getElementById("appsList");
  if (!list || list.children.length < 2) return;
  var slides = [].slice.call(list.children).filter(function (c) { return c.classList.contains("app"); });
  if (slides.length < 2) return;
  var INTERVAL = 5000;                 // one swipe every 5 seconds, exactly
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var car = document.createElement("div"); car.className = "apps-car";
  car.setAttribute("role", "region"); car.setAttribute("aria-roledescription", "carousel"); car.setAttribute("aria-label", "Featured apps");
  list.parentNode.insertBefore(car, list); car.appendChild(list);
  list.classList.add("apps-track"); list.setAttribute("tabindex", "0");
  slides.forEach(function (s, i) { s.setAttribute("role", "group"); s.setAttribute("aria-label", "App " + (i + 1) + " of " + slides.length); });

  function arrow(dir) {
    var b = document.createElement("button"); b.type = "button"; b.className = "car-btn " + dir;
    b.setAttribute("aria-label", dir === "prev" ? "Previous app" : "Next app");
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (dir === "prev" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6") + '"/></svg>';
    return b;
  }
  var prev = arrow("prev"), next = arrow("next"), dots = document.createElement("div");
  dots.className = "car-dots";
  slides.forEach(function (s, i) {
    var d = document.createElement("button"); d.type = "button"; d.setAttribute("aria-label", "Show app " + (i + 1));
    d.addEventListener("click", function () { go(i, true); }); dots.appendChild(d);
  });
  car.appendChild(prev); car.appendChild(next); car.appendChild(dots);

  var cur = 0, held = false, visible = true, hold = 0;
  function width() { return list.clientWidth; }
  function mark() {
    cur = Math.max(0, Math.min(slides.length - 1, Math.round(list.scrollLeft / Math.max(1, slides[0].offsetWidth + gap()))));
    slides.forEach(function (s, i) { s.classList.toggle("is-on", i === cur); });
    [].forEach.call(dots.children, function (d, i) {
      if (i < slides.length) { d.className = i === cur ? "on" : ""; d.setAttribute("aria-current", i === cur ? "true" : "false"); }
    });
  }
  function gap() { return parseFloat(getComputedStyle(list).columnGap || getComputedStyle(list).gap) || 0; }
  function go(i, user) {
    if (user) hold = Date.now() + 12000;   // after a manual swipe, leave it alone for a while
    i = (i + slides.length) % slides.length;
    list.scrollTo({ left: i * (slides[0].offsetWidth + gap()), behavior: still ? "auto" : "smooth" });
  }
  prev.addEventListener("click", function () { go(cur - 1, true); });
  next.addEventListener("click", function () { go(cur + 1, true); });
  list.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1, true); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1, true); }
  });
  var raf, scrollTimer; list.addEventListener("scroll", function () {
    car.classList.add("swiping"); clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { car.classList.remove("swiping"); }, 600);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(mark);
  }, { passive: true });
  ["pointerdown", "touchstart", "wheel"].forEach(function (t) { list.addEventListener(t, function () { hold = Date.now() + 12000; }, { passive: true }); });
  car.addEventListener("mouseenter", function () { held = true; }); car.addEventListener("mouseleave", function () { held = false; });
  car.addEventListener("focusin", function () { held = true; }); car.addEventListener("focusout", function () { held = false; });
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.35 }).observe(car);
  window.addEventListener("resize", function () { go(cur, false); });
  mark();
  // Waits under the mouse, on keyboard focus and after a manual swipe. With "reduce motion" on, slides change without sliding.
  setInterval(function () {
    if (held || !visible || document.hidden || Date.now() < hold) return;
    go(cur + 1, false);
  }, INTERVAL);
})();

/* ---------- Home: photo gallery (tools/build_gallery.py writes the section) ---------- */
(function () {
  var gal = document.querySelector(".gal");
  if (!gal) return;
  var box = document.getElementById("galBox"), items = [];
  [].forEach.call(gal.querySelectorAll(".gal-item"), function (a) { items[+a.dataset.i] = a; });

  // The rows drift slowly, every second one the other way, and loop. The browser's own animation
  // engine moves them (not a script changing the scroll position), so they stay smooth while the
  // page is busy. They start by themselves even with "reduce motion" on (the owner's choice), and
  // wait only while the popup is open, during a sideways drag, and on a photo reached with Tab.
  if (!gal.animate || !window.PointerEvent) { popup(function () {}); return; }   // old browsers: plain scrolling rows
  var SPEED = +gal.dataset.speed || 36;   // pixels a second
  var tabbed = false, focused = false, dragged = false;
  gal.classList.add("moving");
  var rows = [].map.call(gal.querySelectorAll(".gal-row"), function (el, n) {
    return { el: el, own: [].slice.call(el.children), dir: n % 2 ? -1 : 1, loop: 0, anim: null, drag: false };
  });
  function left(el) { return el.getBoundingClientRect().left; }
  // Not play(): a browser may keep an animation it has to start "pending" for seconds. A set start time runs at once.
  function run(a) {
    if (a.pending || a.playState !== "running") a.startTime = document.timeline.currentTime - a.currentTime;
  }
  function sync() {
    rows.forEach(function (r) {
      if (!r.anim) return;
      if (r.drag || focused || (box && box.open)) r.anim.pause(); else run(r.anim);
    });
  }
  function measure() {
    rows.forEach(function (r) {
      var gap = parseFloat(getComputedStyle(r.el).columnGap) || 0;
      var loop = r.own[r.own.length - 1].getBoundingClientRect().right - left(r.own[0]) + gap;
      if (loop <= gap || (r.anim && Math.abs(loop - r.loop) < .1 && r.el.children.length >= r.own.length * sets(loop))) return;
      // Enough copies to fill the screen for the whole loop, so it never shows an end
      while (r.el.children.length < r.own.length * sets(loop)) {
        r.own.forEach(function (li) {
          var c = li.cloneNode(true);
          c.setAttribute("aria-hidden", "true");
          c.firstChild.tabIndex = -1;
          r.el.appendChild(c);
        });
      }
      var at = r.anim ? (r.anim.currentTime / r.time) % 1 : 0;
      if (r.anim) r.anim.cancel();
      r.loop = loop;
      r.time = loop / SPEED * 1000;
      r.anim = r.el.animate([{ transform: "translate3d(0,0,0)" }, { transform: "translate3d(" + -loop + "px,0,0)" }],
        { duration: r.time, iterations: Infinity, direction: r.dir < 0 ? "reverse" : "normal" });
      r.anim.currentTime = at * r.time;
    });
    sync();
  }
  function sets(loop) { return Math.ceil(gal.clientWidth / loop) + 1; }
  function nudge(r, px) {              // move a row by hand, px to the right
    var t = r.anim.currentTime - r.dir * px / SPEED * 1000;
    r.anim.currentTime = ((t % r.time) + r.time) % r.time;
  }
  // Drag or swipe a row sideways; it glides on a little, then drifts again
  rows.forEach(function (r) {
    var id = null, x = 0, x0 = 0, at = 0, v = 0, glide = 0;
    r.el.addEventListener("pointerdown", function (e) {
      if (!r.anim || !e.isPrimary || e.button !== 0) return;
      cancelAnimationFrame(glide);
      id = e.pointerId; x = x0 = e.clientX; at = e.timeStamp; v = 0; dragged = false;
      if (r.drag) { r.drag = false; sync(); }
    });
    r.el.addEventListener("pointermove", function (e) {
      if (e.pointerId !== id) return;
      if (!r.drag) {
        if (Math.abs(e.clientX - x0) < 8) return;
        r.drag = dragged = true; x = e.clientX; at = e.timeStamp;
        r.el.setPointerCapture(id);
        sync();
        return;
      }
      var dx = e.clientX - x, dt = Math.max(1, e.timeStamp - at);
      nudge(r, dx);
      v = .7 * dx / dt + .3 * v;       // pixels a millisecond
      x = e.clientX; at = e.timeStamp;
    });
    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      if (!r.drag) return;
      if (e.timeStamp - at > 80) v = 0;
      var last = performance.now();
      (function step() {
        var now = performance.now(), dt = Math.min(50, now - last);
        last = now;
        nudge(r, v * dt);
        v *= Math.pow(.995, dt);
        if (Math.abs(v) > .04) glide = requestAnimationFrame(step);
        else { r.drag = false; sync(); }
      })();
    }
    r.el.addEventListener("pointerup", end);
    r.el.addEventListener("pointercancel", end);
  });
  gal.addEventListener("dragstart", function (e) { e.preventDefault(); });
  gal.addEventListener("click", function (e) {   // letting go after a drag is not a click on a photo
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; }
  }, true);
  // A photo reached with the Tab key is brought on screen and waits there
  document.addEventListener("keydown", function (e) { tabbed = e.key === "Tab"; dragged = false; }, true);
  gal.addEventListener("focusin", function (e) {
    gal.scrollLeft = 0;
    if (!tabbed) return;
    focused = true;
    sync();
    var r = rows.filter(function (q) { return q.el.contains(e.target); })[0], b = e.target.getBoundingClientRect();
    if (r && r.anim && (b.left < 16 || b.right > gal.clientWidth - 16)) nudge(r, Math.min(16 - b.left, -1 - left(r.el)));
  });
  gal.addEventListener("focusout", function () { focused = false; sync(); });
  // Load every photo shortly before the gallery is reached, so none has to appear while moving
  function ready() { [].forEach.call(gal.querySelectorAll("img"), function (i) { i.loading = "eager"; }); }
  if ("IntersectionObserver" in window) {
    var near = new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; })) { near.disconnect(); ready(); }
    }, { rootMargin: "800px 0px" });
    near.observe(gal);
  } else ready();
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  measure();
  popup(sync);

  // Popup: the photo, with its details under it when it has any. Without dialog support the links open the large photo instead.
  function popup(changed) {
    if (!box || typeof box.showModal !== "function") return;
    var img = document.getElementById("galImg"), prev = document.getElementById("galPrev"), next = document.getElementById("galNext"), info = document.getElementById("galInfo"), cur = 0;
    prev.hidden = next.hidden = items.length < 2;
    function show(i) {
      cur = (i + items.length) % items.length;
      img.removeAttribute("src");          // never show the last photo while the next one loads
      img.alt = items[cur].firstChild.alt;
      img.src = items[cur].href;
      if (!info) return;
      info.hidden = true;
      [].forEach.call(info.children, function (d) {
        d.hidden = +d.dataset.i !== cur;
        if (!d.hidden) info.hidden = false;
      });
      info.scrollTop = 0;
      fit();
    }
    // The photo gets the height its details leave free
    function fit() { if (info) box.style.setProperty("--info", info.offsetHeight + "px"); }
    window.addEventListener("resize", fit);
    gal.addEventListener("click", function (e) {
      var a = e.target.closest(".gal-item");
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      show(+a.dataset.i);
      box.showModal();
      fit();
      changed();
    });
    function step(d) { if (items.length > 1) show(cur + d); }
    prev.addEventListener("click", function () { step(-1); });
    next.addEventListener("click", function () { step(1); });
    document.getElementById("galClose").addEventListener("click", function () { box.close(); });
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
    box.addEventListener("close", function () { img.removeAttribute("src"); items[cur].focus({ preventScroll: true }); changed(); });
    var x0 = null;
    box.addEventListener("touchstart", function (e) { x0 = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
      x0 = null;
    });
  }
})();
