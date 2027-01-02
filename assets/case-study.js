// The case study popup of the project gallery (home page and Utopia page). Markup: tools/site_designs.py.
// A project's content is a small file in /showcase/cases/, loaded when it opens. Every project has its own
// link, #project-<name>, and the browser's back button closes the popup.
(function () {
  var grid = document.getElementById("grid"), lb = document.getElementById("lb");
  if (!grid || !lb || typeof lb.showModal !== "function") return;
  var $ = function (id) { return document.getElementById(id); };
  var cards = [].slice.call(grid.querySelectorAll(".card"));
  var box = $("cs"), body = $("csBody"), video = $("csVideo"), KEY = "#project-";
  var card = null, opener = null, pushed = false, files = {}, leaveTo = "";

  // Next and previous go through the chosen category, also the projects "Show all" still hides
  function list() {
    var on = document.querySelector('#filters [aria-pressed="true"]'), cat = on ? on.dataset.c : "all";
    var l = cards.filter(function (c) { return cat === "all" || c.dataset.c === cat; });
    return l.indexOf(card) < 0 ? cards : l;
  }
  function plain() { return location.pathname + location.search; }
  function address(c) { return c.dataset.name ? KEY + c.dataset.name : plain(); }
  function named() {
    var h = location.hash;
    return h.indexOf(KEY) === 0 ? cards.filter(function (c) { return c.dataset.name === h.slice(KEY.length); })[0] : null;
  }
  function get(u) {
    if (!files[u]) {
      files[u] = fetch(u).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (d) { return d.html; });
      files[u].catch(function () { delete files[u]; });
    }
    return files[u];
  }
  // A project without a case study: its picture
  function picture(c) {
    var i = new Image(), b = document.createElement("div");
    i.src = c.dataset.full; i.alt = c.dataset.title;
    b.className = "cs-pic still"; b.appendChild(i);
    body.replaceChildren(b);
  }
  function show(c) {
    card = c;
    $("lbTitle").textContent = c.dataset.title;
    $("lbCat").textContent = c.dataset.cat;
    box.scrollTop = 0;
    if (!c.dataset.case) return picture(c);
    body.innerHTML = '<p class="cs-wait">Loading…</p>';
    get(c.dataset.case).then(function (html) { if (card === c && lb.open) body.innerHTML = html; }, function () { if (card === c) picture(c); });
  }
  function open(c, fromLink) {
    opener = c;
    if (!lb.open) lb.showModal();
    show(c);
    box.focus();
    pushed = !fromLink;
    if (pushed) history.pushState(null, "", address(c));
  }
  function step(d) {
    var l = list();
    show(l[(l.indexOf(card) + d + l.length) % l.length]);
    history.replaceState(null, "", address(card));
  }

  cards.forEach(function (c) { c.addEventListener("click", function () { open(c); }); });
  $("lbClose").addEventListener("click", function () { lb.close(); });
  $("lbPrev").addEventListener("click", function () { step(-1); });
  $("lbNext").addEventListener("click", function () { step(1); });
  $("csNext").addEventListener("click", function () { step(1); box.focus(); });
  $("csBook").addEventListener("click", function (e) {
    var to = this.getAttribute("href");
    if (to.charAt(0) !== "#") return;
    e.preventDefault();
    leaveTo = to;
    lb.close();
  });
  lb.addEventListener("click", function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener("keydown", function (e) {
    if (e.target.tagName === "VIDEO" || e.target.classList.contains("zoom")) return;
    if (e.key === "ArrowLeft") step(-1);
    if (e.key === "ArrowRight") step(1);
  });
  lb.addEventListener("close", function () {
    var to = leaveTo;
    leaveTo = "";
    body.replaceChildren();   // stops its videos
    if (video) video.pause();
    if (to) { pushed = false; history.replaceState(null, "", plain()); location.hash = to; return; }
    if (opener && !opener.hidden) opener.focus({ preventScroll: true });
    if (pushed) { pushed = false; history.back(); }
    else if (location.hash.indexOf(KEY) === 0) history.replaceState(null, "", plain());
  });
  // Back, forward, and a project's link opened on the page itself
  window.addEventListener("popstate", function () {
    var c = named();
    if (c && (!lb.open || card !== c)) open(c, true);
    else if (!c && lb.open) { pushed = false; lb.close(); }
  });

  // Click a picture to zoom
  body.addEventListener("click", function (e) {
    var b = e.target.closest("button.cs-pic");
    if (!b) return;
    var r = b.getBoundingClientRect(), at = e.detail ? (e.clientX - r.left) / r.width : 0.5;
    b.classList.toggle("zoom");
    b.scrollLeft = b.classList.contains("zoom") ? at * (b.scrollWidth - b.clientWidth) : 0;
  });
  // A quick sideways swipe changes the project, except on a zoomed picture or a video
  var t0 = null;
  box.addEventListener("touchstart", function (e) {
    t0 = e.touches.length > 1 || e.target.closest(".zoom, video") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }, { passive: true });
  box.addEventListener("touchend", function (e) {
    if (!t0) return;
    var x = e.changedTouches[0].clientX - t0.x, y = e.changedTouches[0].clientY - t0.y, quick = Date.now() - t0.t < 600;
    t0 = null;
    if (quick && Math.abs(x) > 80 && Math.abs(x) > Math.abs(y) * 2) step(x < 0 ? 1 : -1);
  });
  // The "Let's collaborate" video plays while it is in view
  if (video && "IntersectionObserver" in window) {
    video.muted = true;
    new IntersectionObserver(function (en) {
      if (!en[en.length - 1].isIntersecting || !lb.open) { video.pause(); return; }
      if (!video.src) video.src = video.dataset.src;
      var p = video.play(); if (p) p.catch(function () {});
    }, { root: box }).observe(video);
  }

  var first = named();
  if (first) open(first, true);
})();
