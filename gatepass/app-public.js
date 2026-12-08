/* Gatepass app: the pages everyone sees (home, events, event, checkout, ticket, find, host, sign in and sign up). */
(function (root) {
  "use strict";
  var GP = root.GP, G = root.Gatepass, U = GP.U, esc = GP.esc, money = GP.money, icon = GP.icon;
  var CATS = G.CATS;

  /* ---------- parts ---------- */
  function card(ev) {
    var state = ev.phase === "ended" ? '<span class="pill">Ended</span>' : ev.soldOut ? '<span class="pill bad">Sold out</span>' : ev.left > 0 && ev.left <= 20 ? '<span class="pill warn">' + ev.left + " left</span>" : "";
    return '<a class="ev rv' + (ev.phase === "ended" ? " ended" : "") + '" href="#/e/' + esc(ev.id) + '" style="' + GP.pal(ev) + '">' +
      GP.art(ev, GP.dchip(ev.start) + (state ? '<div class="tags">' + state + "</div>" : "")) +
      '<div class="ev-b"><span class="ev-cat">' + esc(ev.category) + "</span><h3>" + esc(ev.title) + '</h3><div class="ev-m"><span>' + icon("clock") + esc(GP.shortDate(ev.start)) + "</span><span>" + icon("pin") + esc([ev.venue, ev.city].filter(Boolean).join(", ")) + '</span></div>' +
      '<div class="ev-f">' + GP.priceLabel(ev) + '<span class="ev-go">' + icon("arrow") + "</span></div></div></a>";
  }
  GP.card = card;
  function grid(list) { return list.length ? '<div class="grid">' + list.map(card).join("") + "</div>" : '<div class="empty"><h3>No events found</h3><p>Try another search or category, or check back soon.</p></div>'; }
  function skeleton() { return '<div class="grid">' + [1, 2, 3, 4].map(function () { return '<div class="sk" style="height:360px;border-radius:26px"></div>'; }).join("") + "</div>"; }
  var DEMO_QR = "GP-DEMO7K3M";
  function mockTicket(c1, c2, title, who, tier) {
    return '<div class="tkw"><div class="tk" style="--c1:' + c1 + ";--c2:" + c2 + '"><div class="tk-main"><div class="tk-k"><span>Concert · admit one</span><span>' + DEMO_QR + '</span></div><h3>' + title + '</h3><dl><div><dt>Date</dt><dd>Sat, 20 Dec · 6 PM</dd></div><div><dt>Ticket</dt><dd>' + tier + '</dd></div><div><dt>Venue</dt><dd>Hatirjheel</dd></div><div><dt>Holder</dt><dd>' + who + '</dd></div></dl></div><div class="tk-stub"><div><div class="lbl">Entry code</div><div class="tk-code">' + DEMO_QR + '</div></div><div class="tk-qr">' + GP.qrSvg(DEMO_QR) + "</div></div></div></div>";
  }

  /* ---------- home ---------- */
  GP.route(/^\/?$/, function (ok) {
    GP.mount('<section class="hero"><i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i><div class="wrap hero-grid"><div>' +
      '<span class="kicker"><b>New</b> Tickets in the inbox, scanned at the gate</span>' +
      '<h1>Fill the room.<br><span class="grad-text">Skip the chaos.</span></h1><p class="lead">Gatepass sells your tickets, takes the payment hassle away and checks people in with a phone. For concerts, workshops, matches and meetups across Bangladesh.</p>' +
      '<form class="search" data-form="homeSearch" role="search"><input type="search" name="q" placeholder="Search events, venues, cities" aria-label="Search events"><select name="cat" aria-label="Category"><option value="">All categories</option>' + CATS.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") + '</select><button class="btn btn-primary" type="submit">' + icon("search") + "Search</button></form>" +
      '<div class="cta-row"><a class="btn btn-ink" href="#/events">Browse events ' + icon("arrow") + '</a><a class="btn btn-line" href="#/host">Host an event</a></div>' +
      '<div class="hero-stats"><div><b>2 min</b><span>to set up an event</span></div><div><b>0 app</b><span>to install for guests</span></div><div><b>৳0</b><span>platform fee</span></div></div></div>' +
      '<div class="stage" aria-hidden="true"><div class="mock m2">' + mockTicket("#7c5cff", "#2ee6d6", "Design Systems Day", "Sadia R.", "Workshop") + '</div><div class="mock">' + mockTicket("#ff5c39", "#ff2e93", "Winter Wave Live", "Nadia K.", "VIP") + '</div>' +
      '<div class="chip-f cf1">' + icon("check") + "<div>Checked in<small>Gate A · 6:02 PM</small></div></div><div class=\"chip-f cf2\">" + icon("wallet") + "<div>৳ 48,000 sold<small>Last 24 hours</small></div></div></div></div></section>" +
      '<section class="sec" style="padding-top:30px"><div class="wrap"><div class="sec-h"><div><h2>Happening soon</h2><p>Pick an event, choose your tickets and get them by email in a minute.</p></div><a class="btn btn-ghost" href="#/events">See all events ' + icon("arrow") + '</a></div><div class="cats" id="cats">' +
      '<button class="cat" aria-pressed="true" data-act="homeCat" data-c="">All</button>' + CATS.slice(0, 9).map(function (c) { return '<button class="cat" aria-pressed="false" data-act="homeCat" data-c="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + '</div><div id="homeGrid">' + skeleton() + "</div></div></section>" +
      '<section class="sec"><div class="wrap"><div class="sec-h"><div><h2>Everything an organizer needs</h2><p>One tool from the first ticket to the last scan. No spreadsheets, no WhatsApp screenshots.</p></div></div><div class="bento">' +
      bn("s3 glow", "ticket", "Tickets that look like tickets", "Every guest gets an e-mail ticket with a QR code, ready for the gate, on the phone or on paper.") +
      bn("s3", "wallet", "Get paid the way people pay here", "Take bKash, Nagad or bank transfers. Seats are held for the buyer, and you confirm in one tap.") +
      bn("s2", "scan", "Scan at the gate", "Use any phone as a scanner. It flags duplicates and unpaid tickets at once.") +
      bn("s2", "chart", "Live sales dashboard", "See revenue, tickets sold and check-ins as they happen, tier by tier.") +
      bn("s2", "tag", "Promo codes and tiers", "Early bird, student, VIP. Set limits, sale windows and discount codes.") +
      '</div></div></section>' +
      '<section class="sec"><div class="wrap"><div class="sec-h"><div><h2>For guests: three taps</h2></div></div><div class="steps"><div class="step rv"><h3>Pick your tickets</h3><p>Choose the type and how many. See what is left, live.</p></div><div class="step rv"><h3>Pay your way</h3><p>Free events issue tickets at once. Paid ones are held while you pay by bKash, Nagad or bank.</p></div><div class="step rv"><h3>Show the QR</h3><p>Your ticket arrives by email. Open it at the gate and you are in.</p></div></div></div></section>' +
      '<section class="sec"><div class="wrap"><div class="band rv"><h2>Ready to sell out your next event?</h2><p>Create your organizer account, publish an event and share the link. It takes about two minutes.</p><a class="btn btn-lg" href="#/signup">Start hosting, it is free ' + icon("arrow") + "</a></div></div></section>", { title: "" });
    function bn(cls, ic, h, p) { return '<div class="bn rv ' + cls + '"><div class="vis" style="color:var(--g2)">' + icon(ic).replace("<svg", '<svg style="width:72px;height:72px;opacity:.9" ') + "</div><h3>" + h + "</h3><p>" + p + "</p></div>"; }
    var all = [];
    GP.events().then(function (evs) { if (!ok()) return; all = evs.filter(function (e) { return e.phase !== "ended"; }); draw(""); });
    function draw(c) { var g = document.getElementById("homeGrid"); if (!g) return; var list = all.filter(function (e) { return !c || e.category === c; }).slice(0, 8); g.innerHTML = grid(list); GP.reveal(); }
    GP.acts.homeCat = function (el) { GP.$$("#cats .cat").forEach(function (b) { b.setAttribute("aria-pressed", b === el ? "true" : "false"); }); draw(el.getAttribute("data-c")); };
  });
  GP.forms.homeSearch = function (f) { var d = GP.formData(f); location.hash = "#/events?q=" + encodeURIComponent(d.q || "") + "&cat=" + encodeURIComponent(d.cat || ""); };

  /* ---------- all events ---------- */
  GP.route(/^\/events\/?$/, function (ok) {
    var q = GP.query();
    GP.mount('<section class="wrap" style="padding-top:44px"><h1 style="font-size:clamp(34px,5vw,56px);letter-spacing:-.05em">Find your next event</h1><p class="mute" style="margin:10px 0 28px">Concerts, workshops, sports and more, happening across Bangladesh.</p></section>' +
      '<div class="filters"><div class="wrap"><input type="search" id="fq" placeholder="Search by name, venue or city" value="' + esc(q.q || "") + '" aria-label="Search"><select id="fc" aria-label="Category"><option value="">All categories</option>' + CATS.map(function (c) { return "<option" + (q.cat === c ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + '</select><select id="fw" aria-label="When"><option value="">Any date</option><option value="week">Next 7 days</option><option value="month">Next 30 days</option><option value="past">Past events</option></select><select id="fp" aria-label="Price"><option value="">Any price</option><option value="free">Free</option><option value="paid">Paid</option></select></div></div>' +
      '<section class="wrap" style="padding-bottom:20px"><div id="list">' + skeleton() + '</div></section>', { title: "Events" });
    var all = [];
    function now() { return new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 16); }
    function draw() {
      var s = document.getElementById("fq").value.trim().toLowerCase(), c = document.getElementById("fc").value, w = document.getElementById("fw").value, p = document.getElementById("fp").value, n = now();
      var list = all.filter(function (e) {
        if (s && (e.title + " " + e.venue + " " + e.city + " " + e.category + " " + e.organizer).toLowerCase().indexOf(s) < 0) return false;
        if (c && e.category !== c) return false;
        if (w === "past") { if (e.phase !== "ended") return false; } else if (e.phase === "ended") return false;
        if (w === "week" && e.start > U.addH(n, 24 * 7)) return false;
        if (w === "month" && e.start > U.addH(n, 24 * 30)) return false;
        if (p === "free" && e.from > 0) return false; if (p === "paid" && e.from === 0) return false;
        return true;
      });
      if (w === "past") list.reverse();
      document.getElementById("list").innerHTML = '<p class="mute" style="margin-bottom:16px">' + list.length + " event" + (list.length === 1 ? "" : "s") + "</p>" + grid(list); GP.reveal();
    }
    var dd = GP.debounce(draw, 120);
    ["fq", "fc", "fw", "fp"].forEach(function (id) { document.getElementById(id).addEventListener(id === "fq" ? "input" : "change", id === "fq" ? dd : draw); });
    GP.events(true).then(function (evs) { if (!ok()) return; all = evs; draw(); });
  });

  /* ---------- one event ---------- */
  GP.route(/^\/e\/([^/]+)\/?$/, function (id, ok) {
    GP.mount('<div class="wrap" style="padding:40px 0"><div class="sk" style="height:380px;border-radius:26px"></div></div>');
    return GP.api("event", { id: id, preview: 1 }).then(function (r) {
      if (!ok()) return;
      if (!r.ok) { GP.mount('<div class="wrap sec"><div class="empty"><h3>Event not found</h3><p>It may have been removed or is not published yet.</p><p style="margin-top:14px"><a class="btn btn-primary" href="#/events">Browse events</a></p></div></div>', { title: "Not found" }); return; }
      var ev = r.event, sel = {}, ended = ev.phase === "ended" || ev.status === "cancelled", where = [ev.venue, ev.city].filter(Boolean).join(", ");
      var paras = esc(ev.description || ev.summary || "");
      var sellable = ev.tiers.filter(function (t) { return t.state === "ok"; });
      GP.mount('<div class="ev-hero" style="' + GP.pal(ev) + '"><div class="wrap"><a class="crumb" href="#/events">' + icon("back") + 'All events</a>' +
        '<div class="ev-cover" data-l="' + GP.initial(ev.title) + '">' + (ev.cover ? '<img src="' + esc(ev.cover) + '" alt="" onerror="this.remove()">' : "") + '</div>' +
        '<div class="ev-cols"><div><div class="acts"><span class="pill brand">' + esc(ev.category) + "</span>" + (ev.status === "draft" ? '<span class="pill warn">Draft preview</span>' : "") + (ev.status === "cancelled" ? '<span class="pill bad">Cancelled</span>' : ev.phase === "ended" ? '<span class="pill">Ended</span>' : ev.phase === "live" ? '<span class="pill ok"><i></i>Happening now</span>' : "") + (ev.soldOut ? '<span class="pill bad">Sold out</span>' : "") + '</div><h1 class="ev-title">' + esc(ev.title) + "</h1>" +
        (ev.summary ? '<p class="mute" style="font-size:18px;max-width:60ch">' + esc(ev.summary) + "</p>" : "") +
        '<div class="facts"><div class="fact"><span class="fi">' + icon("cal") + '</span><div><b>' + esc(U.range(ev).split(" · ")[0]) + "</b><small>" + esc(U.range(ev).split(" · ").slice(1).join(" · ")) + '</small></div><a href="' + esc(U.gcal(ev)) + '" target="_blank" rel="noopener">Add to calendar</a></div>' +
        '<div class="fact"><span class="fi">' + icon("pin") + "</span><div><b>" + esc(ev.venue) + "</b><small>" + esc(ev.city) + "</small></div>" + (ev.mapUrl ? '<a href="' + esc(ev.mapUrl) + '" target="_blank" rel="noopener">Open map</a>' : "") + "</div></div>" +
        '<div class="about"><h2>About this event</h2><p>' + paras + '</p></div><div class="host-card"><span class="av">' + GP.initial(ev.organizer) + '</span><div><small class="mute">Hosted by</small><b style="display:block;font-size:17px">' + esc(ev.organizer) + '</b></div>' + (ev.contact ? '<a class="btn btn-ghost btn-sm" style="margin-left:auto" href="mailto:' + esc(ev.contact) + '">' + icon("mail") + "Contact</a>" : "") + "</div>" +
        '<div style="margin-top:24px" class="acts"><button class="btn btn-ghost btn-sm" data-act="share" data-t="' + esc(ev.title) + '">' + icon("share") + "Share</button></div></div>" +
        '<aside><div class="picker" id="picker"><h3>' + (ended ? "Ticket sales have ended" : "Choose your tickets") + "</h3>" + (ended ? '<p class="mute">This event is no longer selling tickets. <a class="grad-text" href="#/events"><b>See upcoming events</b></a></p>' : tiersHtml(ev) + '<div class="sum" id="sum"></div><div id="promoBox"></div><button class="btn btn-primary btn-block btn-lg" id="go" data-act="checkout" disabled>Select tickets</button><p class="faint" style="font-size:12.5px;text-align:center;margin-top:12px">' + (ev.from ? "Seats are held while you pay. No account needed." : "Free. Your ticket arrives by email.") + "</p>") + "</div></aside></div></div></div>" +
        (ended ? "" : '<div class="sbar" id="sbar"><div id="sbarP">' + GP.priceLabel(ev) + '</div><button class="btn btn-primary" data-act="sbarGo">' + (sellable.length ? "Get tickets" : "View") + "</button></div>"), { title: ev.title });
      document.body.classList.add("has-sbar");
      if (ended) { GP.$$("#sbar").forEach(function (e) { e.remove(); }); document.body.classList.remove("has-sbar"); return; }
      var disc = 0, promo = "", promoOk = false;
      function qty() { return Object.keys(sel).reduce(function (a, k) { return a + sel[k]; }, 0); }
      function sub() { return ev.tiers.reduce(function (a, t) { return a + (sel[t.id] || 0) * t.price; }, 0); }
      function paint() {
        var n = qty(), s = sub(), tot = Math.max(0, s - disc), go = document.getElementById("go");
        GP.$$("[data-tier]").forEach(function (row) { var t = row.getAttribute("data-tier"), o = row.querySelector("output"); o.textContent = sel[t] || 0; row.classList.toggle("sel", !!sel[t]); });
        document.getElementById("sum").innerHTML = n ? ev.tiers.filter(function (t) { return sel[t.id]; }).map(function (t) { return "<div><span>" + sel[t.id] + " × " + esc(t.name) + "</span><span>" + (t.price ? money(t.price * sel[t.id]) : "Free") + "</span></div>"; }).join("") + (disc ? '<div><span>Promo ' + esc(promo) + '</span><span style="color:var(--ok)">−' + money(disc) + "</span></div>" : "") + '<div class="tot"><span>Total</span><span>' + (tot ? money(tot) : "Free") + "</span></div>" : "";
        document.getElementById("promoBox").innerHTML = n && ev.hasPromo && s > 0 ? '<div class="promo"><input type="text" id="pc" placeholder="Promo code" value="' + esc(promo) + '" autocomplete="off"><button class="btn btn-ghost btn-sm" data-act="applyPromo">Apply</button></div><div style="margin:8px 0 14px;min-height:1px" id="pm"></div>' : "";
        go.disabled = !n; go.innerHTML = n ? (tot ? "Continue · " + money(tot) : "Get free ticket" + (n > 1 ? "s" : "")) : "Select tickets";
        var sp = document.getElementById("sbarP"); if (sp) sp.innerHTML = n ? '<span class="price"><small>' + n + " ticket" + (n > 1 ? "s" : "") + "</small>" + (tot ? money(tot) : "Free") + "</span>" : GP.priceLabel(ev);
        var sb = document.querySelector('[data-act="sbarGo"]'); if (sb) sb.textContent = n ? "Continue" : "Get tickets";
      }
      GP.acts.step = function (el) {
        var row = el.closest("[data-tier]"), t = ev.tiers.filter(function (x) { return x.id === row.getAttribute("data-tier"); })[0], d = +el.getAttribute("data-d");
        var v = Math.max(0, Math.min(t.max, (sel[t.id] || 0) + d)); if (v) sel[t.id] = v; else delete sel[t.id];
        GP.$$("[data-tier]").forEach(function (r) { var tt = ev.tiers.filter(function (x) { return x.id === r.getAttribute("data-tier"); })[0], n = sel[tt.id] || 0; r.querySelector('[data-d="-1"]').disabled = n <= 0; r.querySelector('[data-d="1"]').disabled = n >= tt.max || tt.state !== "ok"; });
        if (promo) { disc = 0; promoOk = false; promo = ""; }
        paint();
      };
      GP.acts.applyPromo = function (el) {
        var code = document.getElementById("pc").value.trim(), pm = document.getElementById("pm"); if (!code) return;
        GP.btnBusy(el, true);
        GP.api("promo", { event: ev.id, code: code, items: Object.keys(sel).map(function (k) { return { tier: k, qty: sel[k] }; }) }).then(function (r) {
          if (r.ok) { disc = r.discount; promo = r.promo; promoOk = true; paint(); document.getElementById("pm").innerHTML = '<span style="color:var(--ok);font-size:13.5px;font-weight:500">Code applied</span>'; }
          else { GP.btnBusy(el, false); pm.innerHTML = '<span class="err">' + esc(r.error) + "</span>"; }
        });
      };
      GP.acts.checkout = function () { sessionStorage.setItem("gp-cart", JSON.stringify({ event: ev.id, items: Object.keys(sel).map(function (k) { return { tier: k, qty: sel[k] }; }), promo: promoOk ? promo : "" })); location.hash = "#/checkout/" + ev.id; };
      GP.acts.sbarGo = function () { if (qty()) GP.acts.checkout(); else document.getElementById("picker").scrollIntoView({ behavior: "smooth", block: "center" }); };
      GP.acts.share = function (el) { var u = location.href, t = el.getAttribute("data-t"); if (navigator.share) navigator.share({ title: t, url: u }).catch(function () {}); else GP.copy(u, "Link copied"); };
      GP.cleanup = function () { document.body.classList.remove("has-sbar"); };
      GP.$$('[data-tier] [data-d="-1"]').forEach(function (b) { b.disabled = true; });
      paint();
    });
  });
  function tiersHtml(ev) {
    return ev.tiers.map(function (t) {
      var note = t.state === "soldout" ? '<span class="pill bad">Sold out</span>' : t.state === "soon" ? '<span class="pill info">On sale ' + esc(U.fmtDate(t.salesStart).replace(/^\w+, /, "")) + "</span>" : t.state === "closed" ? '<span class="pill">Sales closed</span>' : t.low ? '<span class="pill warn">Only ' + t.left + " left</span>" : "";
      return '<div class="tier' + (t.state === "ok" ? "" : " dim") + '" data-tier="' + esc(t.id) + '"><div style="min-width:0"><b>' + esc(t.name) + "</b>" + (t.desc ? "<small>" + esc(t.desc) + "</small>" : "") + '<span class="pr">' + (t.price ? money(t.price) : "Free") + "</span>" + (note ? '<div style="margin-top:8px">' + note + "</div>" : "") + "</div>" +
        (t.state === "ok" ? '<div class="step-n"><button type="button" data-act="step" data-d="-1" aria-label="Fewer ' + esc(t.name) + '">−</button><output aria-live="polite">0</output><button type="button" data-act="step" data-d="1" aria-label="More ' + esc(t.name) + '">+</button></div>' : '<output style="display:none">0</output>') + "</div>";
    }).join("");
  }

  /* ---------- checkout ---------- */
  GP.route(/^\/checkout\/([^/]+)\/?$/, function (id, ok) {
    var cart; try { cart = JSON.parse(sessionStorage.getItem("gp-cart")); } catch (e) { cart = null; }
    if (!cart || cart.event !== id || !cart.items.length) { location.replace("#/e/" + id); return; }
    GP.mount('<div class="wrap" style="padding:40px 0"><div class="sk" style="height:420px"></div></div>');
    return GP.api("event", { id: id }).then(function (r) {
      if (!ok()) return;
      if (!r.ok) { location.replace("#/events"); return; }
      var ev = r.event, items = cart.items.map(function (i) { var t = ev.tiers.filter(function (x) { return x.id === i.tier; })[0]; return t ? { t: t, q: i.qty } : null; }).filter(Boolean);
      var sub = items.reduce(function (a, i) { return a + i.t.price * i.q; }, 0), count = items.reduce(function (a, i) { return a + i.q; }, 0), disc = 0, total = sub;
      var me = GP.user, prefill = JSON.parse(sessionStorage.getItem("gp-buyer") || "{}");
      function sumHtml() {
        return items.map(function (i) { return "<div><span>" + i.q + " × " + esc(i.t.name) + "</span><span>" + (i.t.price ? money(i.t.price * i.q) : "Free") + "</span></div>"; }).join("") + (disc ? '<div><span>Promo ' + esc(cart.promo) + '</span><span style="color:var(--ok)">−' + money(disc) + "</span></div>" : "") + '<div class="tot"><span>Total</span><span>' + (total ? money(total) : "Free") + "</span></div>";
      }
      var methods = ev.methods || [];
      GP.mount('<div class="wrap" style="padding:36px 0 40px;' + GP.pal(ev) + '"><a class="crumb" href="#/e/' + esc(ev.id) + '">' + icon("back") + 'Back to event</a><div class="co"><div><h1>Almost there</h1><p class="mute" style="margin-bottom:26px">' + (total ? "Reserve your seats now and pay after. We hold them for you." : "Enter your details and we will email your free ticket.") + '</p>' +
        '<form data-form="order" novalidate><div class="panel"><h3 style="margin-bottom:16px">Your details</h3><div class="field" style="margin-bottom:14px"><span>Full name</span><input type="text" name="name" autocomplete="name" required value="' + esc(prefill.name || (me && me.name) || "") + '"></div><div class="row"><div class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required placeholder="Tickets are sent here" value="' + esc(prefill.email || (me && me.email) || "") + '"></div><div class="field"><span>Phone</span><input type="tel" name="phone" autocomplete="tel" required placeholder="01XXXXXXXXX" value="' + esc(prefill.phone || "") + '"></div></div>' +
        (count > 1 ? '<label class="switch" style="margin-top:16px"><input type="checkbox" id="hold"><i></i><span>Put a different name on each ticket</span></label><div id="holders" hidden style="display:grid;gap:10px;margin-top:12px"></div>' : "") + "</div>" +
        (total ? '<div class="panel"><h3 style="margin-bottom:6px">How will you pay?</h3><p class="mute" style="font-size:14px;margin-bottom:16px">You pay the organizer directly. After you place the order we email you the details and hold your seats for ' + (ev.holdHours || 24) + ' hours.</p><div class="opt-grid">' + (methods.length ? methods.map(function (m, i) { return '<label class="opt"><input type="radio" name="method" value="' + esc(m) + '"' + (i === 0 ? " checked" : "") + '><div><b>' + esc(m) + "</b></div></label>"; }).join("") : '<div class="note warn">This organizer has not set up payment yet.</div>') + "</div></div>" : "") +
        '<div class="field" hidden><span>Leave empty</span><input type="text" name="hp" tabindex="-1" autocomplete="off"></div><div id="msg" class="err" role="alert"></div><button class="btn btn-primary btn-lg" type="submit"' + (total && !methods.length ? " disabled" : "") + '>' + (total ? "Place order · " + money(total) : "Get my free ticket" + (count > 1 ? "s" : "")) + "</button><p class=\"faint\" style=\"font-size:13px\">By continuing you agree to share your details with the organizer of this event.</p></form></div>" +
        '<aside><div class="panel" style="position:relative"><div class="tkw"><div class="art" style="border-radius:18px;margin-bottom:16px;aspect-ratio:16/8" data-l="' + GP.initial(ev.title) + '">' + (ev.cover ? '<img src="' + esc(ev.cover) + '" alt="">' : "") + '</div></div><span class="ev-cat" style="color:var(--g2)">' + esc(ev.category) + '</span><h3 style="font-size:21px;margin:6px 0 10px">' + esc(ev.title) + '</h3><div class="ev-m" style="margin-bottom:6px"><span>' + icon("clock") + esc(GP.shortDate(ev.start)) + "</span><span>" + icon("pin") + esc(ev.venue) + '</span></div><div class="sum" id="csum">' + sumHtml() + "</div></div></aside></div></div>", { title: "Checkout" });
      if (cart.promo) GP.api("promo", { event: ev.id, code: cart.promo, items: cart.items }).then(function (p) { if (p.ok && ok()) { disc = p.discount; total = p.total; var c = document.getElementById("csum"); if (c) c.innerHTML = sumHtml(); } });
      var hold = document.getElementById("hold");
      if (hold) hold.addEventListener("change", function () {
        var box = document.getElementById("holders"); box.hidden = !hold.checked; if (!hold.checked) { box.innerHTML = ""; return; }
        var n = 0, out = ""; items.forEach(function (i) { for (var k = 0; k < i.q; k++) { n++; out += '<input type="text" name="holder' + n + '" placeholder="Ticket ' + n + " · " + esc(i.t.name) + '" maxlength="80">'; } }); box.innerHTML = out;
      });
      GP.forms.order = function (f) {
        var d = GP.formData(f), msg = document.getElementById("msg"), btn = f.querySelector("button[type=submit]"); msg.textContent = "";
        if (d.name.trim().length < 2) { msg.textContent = "Please enter your name."; return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) { msg.textContent = "Please enter a valid email. Your tickets are sent there."; return; }
        if (d.phone.replace(/\D/g, "").length < 7) { msg.textContent = "Please enter a phone number the organizer can reach."; return; }
        var holders = []; Object.keys(d).forEach(function (k) { if (/^holder\d+$/.test(k)) holders.push(d[k]); });
        sessionStorage.setItem("gp-buyer", JSON.stringify({ name: d.name, email: d.email, phone: d.phone }));
        GP.btnBusy(btn, true, "Placing order");
        GP.api("order", { event: ev.id, items: cart.items, name: d.name, email: d.email, phone: d.phone, method: d.method || "", promo: cart.promo || "", holders: holders, hp: d.hp }).then(function (r) {
          if (!r.ok) { GP.btnBusy(btn, false); msg.textContent = r.error; if (r.code === "soldout") GP.events(true); return; }
          sessionStorage.removeItem("gp-cart"); location.hash = "#/t/" + r.order.id + "/" + r.order.key + "?new=1" + (r.mailed === false ? "&m=0" : "");
        });
      };
    });
  });

  /* ---------- the order and its tickets ---------- */
  function ticketCard(od, t, ev) {
    var off = od.status !== "confirmed";
    return '<div class="tkw no-break"><div class="tk' + (off ? " off" : "") + '" style="' + GP.pal(ev) + '">' + (t.checkedIn ? '<span class="scanned">Used</span>' : "") + '<div class="tk-main"><div class="tk-k"><span>' + esc(ev.category) + (off ? " · reserved" : " · admit one") + "</span><span>" + esc(od.id) + "</span></div><h3>" + esc(ev.title) + '</h3><dl><div><dt>Date</dt><dd>' + esc(U.fmtDate(ev.start)) + "<br>" + esc(U.fmtTime(ev.start)) + '</dd></div><div><dt>Venue</dt><dd>' + esc(ev.venue) + (ev.city ? ", " + esc(ev.city) : "") + '</dd></div><div><dt>Ticket</dt><dd>' + esc(t.tierName) + '</dd></div><div><dt>Holder</dt><dd>' + esc(t.holder) + "</dd></div></dl></div>" +
      '<div class="tk-stub"><div><div class="lbl">' + (off ? "Status" : "Entry code") + '</div>' + (off ? '<div class="tk-st">' + (od.status === "cancelled" ? "Cancelled" : "Awaiting payment") + "</div>" : '<div class="tk-code">' + esc(t.id) + "</div>") + '<small class="mute">' + (off ? "Activates after payment" : "One scan per ticket") + '</small></div><div class="tk-qr">' + GP.qrSvg(t.id) + "</div></div></div></div>";
  }
  GP.route(/^\/t\/([^/]+)\/([^/]+)\/?$/, function (id, key, ok) {
    var first = true, timer = 0;
    function load() {
      return GP.api("order_get", { id: id, key: key }).then(function (r) {
        if (!ok()) return;
        if (!r.ok) { GP.mount('<div class="wrap sec"><div class="empty"><h3>Order not found</h3><p>' + esc(r.error) + '</p><p style="margin-top:14px"><a class="btn btn-primary" href="#/find">Find my tickets</a></p></div></div>', { title: "Order" }); return; }
        draw(r.order);
      });
    }
    function draw(od) {
      var ev = od.event, isNew = GP.query().new === "1", st = od.status, pending = st === "pending" && !od.expired, gone = st === "cancelled" || od.expired;
      var banner = st === "confirmed" ? '<div class="tk-banner ok"><span class="bi">' + icon("check") + '</span><div><h2>' + (isNew ? "You are in!" : "Your tickets are ready") + "</h2><p>" + (od.tickets.length > 1 ? od.tickets.length + " tickets" : "1 ticket") + " for " + esc(ev.title) + ". " + (GP.query().m === "0" ? "Our email is running late, so keep this page: save the link or take a screenshot of the QR code. You can also find your tickets again with your email on the Find my tickets page." : "We also emailed them to " + esc(od.email) + ". If it is not in your inbox, check spam. This page always works too.") + "</p></div></div>"
        : pending ? '<div class="tk-banner warn"><span class="bi">' + icon("clock") + '</span><div><h2>Seats reserved. Pay to confirm.</h2><p>We are holding your seats for <b>' + GP.lft(od.expires) + "</b>. Your tickets activate once the organizer confirms your payment.</p></div></div>"
        : '<div class="tk-banner bad"><span class="bi">' + icon("alert") + '</span><div><h2>' + (od.expired ? "This reservation expired" : "This order was cancelled") + "</h2><p>" + (od.expired ? "The payment window ended and the seats were released. You can book again." : "Its tickets no longer work.") + ' <a class="grad-text" href="#/e/' + esc(ev.id) + '"><b>Back to the event</b></a></p></div></div>';
      var pay = pending ? '<div class="panel pay"><div><div class="lbl">Amount to pay</div><div class="pay-amt">' + money(od.total) + '</div></div><ul class="how"><li><span>Send the amount with <b>' + esc(od.method) + '</b> to the number below.</span></li><li><span>Write <b>' + esc(od.id) + '</b> as the reference.</span></li><li><span>Paste your <b>transaction ID</b> here so the organizer can match it.</span></li><li><span>You get an email with your active tickets once it is confirmed.</span></li></ul>' +
        ((od.pay.methods || []).filter(function (m) { return m.label === od.method; }).concat((od.pay.methods || []).filter(function (m) { return m.label !== od.method; })).map(function (m) { return '<div class="pm"><div><b>' + esc(m.label) + "</b><span>" + esc(m.detail) + '</span></div><button class="btn btn-ghost btn-sm" data-act="copyTxt" data-t="' + esc(m.detail.split(/\s/)[0]) + '">' + icon("copy") + "Copy</button></div>"; }).join("")) + (od.pay.note ? '<div class="note">' + esc(od.pay.note) + "</div>" : "") +
        '<form data-form="payref" style="display:grid;gap:12px"><div class="row"><div class="field"><span>Paid with</span><select name="method">' + (od.pay.methods || []).map(function (m) { return "<option" + (m.label === od.method ? " selected" : "") + ">" + esc(m.label) + "</option>"; }).join("") + '</select></div><div class="field"><span>Transaction ID</span><input type="text" name="ref" placeholder="e.g. 9HK3L2P0QA" value="' + esc(od.ref || "") + '" autocomplete="off"></div></div><div id="pmsg" class="err"></div><button class="btn btn-primary" type="submit">' + (od.ref ? "Update transaction ID" : "I have paid, send the ID") + "</button></form></div>" : "";
      GP.mount('<div class="wrap" style="padding:40px 0 20px"><div class="tk-page" id="tkpage"><a class="crumb no-print" href="#/events">' + icon("back") + 'Browse events</a>' + banner + pay +
        (gone ? "" : od.tickets.map(function (t) { return ticketCard(od, t, ev); }).join("")) +
        (gone ? "" : '<div class="acts no-print">' + (st === "confirmed" ? '<button class="btn btn-ink" onclick="print()">' + icon("print") + 'Print tickets</button>' : "") + '<a class="btn btn-ghost" href="' + esc(U.gcal(ev)) + '" target="_blank" rel="noopener">' + icon("cal") + 'Add to calendar</a>' + (ev.mapUrl ? '<a class="btn btn-ghost" href="' + esc(ev.mapUrl) + '" target="_blank" rel="noopener">' + icon("pin") + "Directions</a>" : "") + '<button class="btn btn-ghost" data-act="copyTxt" data-t="' + esc(location.href.split("?")[0]) + '">' + icon("copy") + "Copy ticket link</button></div>") +
        '<div class="kv no-print"><div><span>Order</span><b class="mono">' + esc(od.id) + "</b></div><div><span>Name</span><b>" + esc(od.name) + "</b></div><div><span>Total</span><b>" + (od.total ? money(od.total) : "Free") + (od.promo ? " (code " + esc(od.promo) + ")" : "") + "</b></div><div><span>Status</span><b>" + GP.statusPill(od.expired ? "cancelled" : st) + "</b></div></div></div></div>", { title: "Your tickets" });
      if (isNew && first && st === "confirmed") GP.confetti(); first = false;
      clearTimeout(timer);
      if (pending) timer = setTimeout(function () { if (ok()) load(); }, 20000);   // pick up the organizer's confirmation without a reload
      GP.cleanup = function () { clearTimeout(timer); };
    }
    GP.forms.payref = function (f) {
      var d = GP.formData(f), b = f.querySelector("button[type=submit]"), m = document.getElementById("pmsg"); m.textContent = ""; GP.btnBusy(b, true);
      GP.api("order_pay", { id: id, key: key, ref: d.ref, method: d.method }).then(function (r) { if (!r.ok) { GP.btnBusy(b, false); m.textContent = r.error; return; } GP.toast("Thanks. The organizer will confirm your payment soon.", "ok"); draw(r.order); });
    };
    GP.acts.copyTxt = function (el) { GP.copy(el.getAttribute("data-t")); };
    return load();
  });

  /* ---------- find my tickets ---------- */
  GP.route(/^\/find\/?$/, function () {
    GP.mount('<div class="wrap" style="padding:60px 0;max-width:560px"><h1 style="font-size:clamp(32px,5vw,48px)">Find my tickets</h1><p class="mute" style="margin:12px 0 28px">Enter the email you booked with. We will send you a link to every order made with it.</p><form data-form="find" class="panel" style="display:grid;gap:16px"><div class="field"><span>Email</span><input type="email" name="email" required placeholder="you@example.com" autocomplete="email"></div><div id="fmsg"></div><button class="btn btn-primary" type="submit">Email me my tickets</button></form></div>', { title: "Find my tickets" });
  });
  GP.forms.find = function (f) {
    var d = GP.formData(f), b = f.querySelector("button"), m = document.getElementById("fmsg"); GP.btnBusy(b, true, "Sending");
    GP.api("find", { email: d.email }).then(function (r) {
      GP.btnBusy(b, false);
      if (!r.ok) { m.innerHTML = '<div class="note bad">' + esc(r.error) + "</div>"; return; }
      if (r.demo) m.innerHTML = r.orders.length ? '<div class="note ok" style="margin-bottom:10px">Demo mode shows the links here instead of emailing them:</div>' + r.orders.map(function (o) { return '<a class="pm" href="#/t/' + o.id + "/" + o.key + '" style="margin-bottom:8px"><div><b>' + esc(o.title) + "</b><span>" + esc(U.fmtDate(o.start)) + " · " + (o.status === "pending" ? "awaiting payment" : "confirmed") + "</span></div>" + icon("arrow") + "</a>"; }).join("") : '<div class="note">No orders with that email yet.</div>';
      else m.innerHTML = '<div class="note ok">If there are orders for this email, a message with the links is on its way. Check your spam folder too.</div>';
    });
  };

  /* ---------- host landing ---------- */
  GP.route(/^\/host\/?$/, function () {
    var faq = [["What does Gatepass cost?", "Nothing. There is no platform fee and no monthly plan. You keep every taka your guests pay you."], ["How do guests pay?", "You choose the payment methods, for example bKash, Nagad or a bank account. Guests reserve their seats, pay you directly and send the transaction ID. You confirm with one tap and their tickets turn active. Free tickets are issued at once."], ["Can I check people in at the gate?", "Yes. Open the check-in page on any phone, point the camera at the QR code and you see green for valid, amber for already used and red for invalid or unpaid."], ["What if an event sells out?", "The tier shows as sold out and nobody can book more. Seats held by unpaid orders return to sale when the payment window ends."], ["Can I sell tickets at the door?", "Yes. Add a sale by hand for cash or a free guest pass and the ticket is issued and emailed on the spot."]];
    GP.mount('<section class="hero" style="padding-bottom:20px"><i class="blob b1"></i><i class="blob b2"></i><div class="wrap" style="text-align:center;max-width:860px"><span class="kicker"><b>For organizers</b> Free, with no platform fee</span><h1 style="margin-top:24px">Sell tickets.<br><span class="grad-text">Not your weekend.</span></h1><p class="lead" style="margin-inline:auto">Create an event, share one link and watch the orders come in. Gatepass handles the tickets, the emails, the seat count and the gate.</p><div class="cta-row" style="justify-content:center"><a class="btn btn-primary btn-lg" href="#/signup">Create your organizer account ' + icon("arrow") + '</a><a class="btn btn-line btn-lg" href="#/login">Log in</a></div></div></section>' +
      '<section class="sec"><div class="wrap"><div class="bento">' +
      '<div class="bn s4 glow rv"><div class="vis"><div style="display:flex;gap:14px;align-items:end;height:100%;padding-bottom:6px;width:90%;max-width:520px">' + [38, 52, 44, 70, 62, 86, 100].map(function (h, i) { return '<i class="chart" style="display:block;flex:1;height:' + h + '%;border-radius:10px 10px 4px 4px;background:var(--grad);opacity:' + (.45 + i * .09) + '"></i>'; }).join("") + '</div></div><h3>Watch the sales roll in</h3><p>Revenue, tickets sold, seats held and check-ins on one dashboard, with a chart of the last 14 days.</p></div>' +
      '<div class="bn s2 rv"><div class="vis" style="color:var(--g2)">' + icon("scan").replace("<svg", '<svg style="width:76px;height:76px" ') + "</div><h3>Scan with a phone</h3><p>No hardware to rent.</p></div>" +
      '<div class="bn s2 rv"><div class="vis" style="color:var(--g3)">' + icon("tag").replace("<svg", '<svg style="width:76px;height:76px" ') + "</div><h3>Tiers and promo codes</h3><p>Early bird, VIP, student, with limits.</p></div>" +
      '<div class="bn s2 rv"><div class="vis" style="color:var(--ok)">' + icon("mail").replace("<svg", '<svg style="width:76px;height:76px" ') + "</div><h3>Ticket emails</h3><p>Designed like a real ticket, with payment steps.</p></div>" +
      '<div class="bn s2 rv"><div class="vis" style="color:var(--warn)">' + icon("users").replace("<svg", '<svg style="width:76px;height:76px" ') + "</div><h3>Guest list</h3><p>Export to CSV any time.</p></div></div></div></section>" +
      '<section class="sec"><div class="wrap"><div class="sec-h"><div><h2>Launch in three steps</h2></div></div><div class="steps"><div class="step rv"><h3>Create your event</h3><p>Title, date, venue, ticket types and how you want to be paid.</p></div><div class="step rv"><h3>Share the link</h3><p>Publish and send your event page anywhere: Facebook, WhatsApp, Instagram.</p></div><div class="step rv"><h3>Confirm and scan</h3><p>Confirm payments in one tap, then scan guests in on the day.</p></div></div></div></section>' +
      '<section class="sec"><div class="wrap" style="max-width:820px"><div class="sec-h"><div><h2>Questions</h2></div></div><div class="faq">' + faq.map(function (q) { return "<details><summary>" + q[0] + "</summary><p>" + q[1] + "</p></details>"; }).join("") + '</div></div></section><section class="sec" style="padding-top:0"><div class="wrap"><div class="band rv"><h2>Your first event is two minutes away</h2><p>No card, no contract, no fees.</p><a class="btn btn-lg" href="#/signup">Get started ' + icon("arrow") + "</a></div></div></section>", { title: "Host an event" });
  });

  /* ---------- sign in and sign up ---------- */
  function authPage(mode) {
    var up = mode === "signup", q = GP.query();
    GP.mount('<div class="auth"><div class="auth-art"><a class="logo" href="#/" style="position:absolute;left:40px;top:34px;color:#fff">' + GP.LOGO + 'gatepass</a><h2>' + (up ? "Host events people line up for." : "Welcome back.") + '</h2><ul><li>' + icon("check") + 'Free, with no platform fee</li><li>' + icon("check") + 'Tickets by email, with a QR code</li><li>' + icon("check") + 'Check-in with any phone</li></ul></div><div class="auth-form"><form data-form="' + mode + '" novalidate><div><h1>' + (up ? "Create your account" : "Log in") + '</h1><p class="mute" style="margin-top:8px">' + (up ? "For organizers. Guests do not need an account." : "To manage your events and orders.") + "</p></div>" +
      (up ? '<div class="field"><span>Your name</span><input type="text" name="name" autocomplete="name" required></div><div class="field"><span>Organization or brand <small>(shown on your events)</small></span><input type="text" name="org" autocomplete="organization"></div>' : "") +
      '<div class="field"><span>Email</span><input type="email" name="email" autocomplete="email" required' + (DEMOHINT(up) ? ' value="demo@gatepass.app"' : "") + '></div><div class="field"><span>Password' + (up ? " <small>(10+ characters, upper and lower case, a number and a symbol)</small>" : "") + '</span><input type="password" name="password" autocomplete="' + (up ? "new-password" : "current-password") + '" required' + (DEMOHINT(up) ? ' value="Gate#Pass2026"' : "") + '>' + (up ? '<div class="pw-meter" id="pwm" aria-live="polite"><i></i><i></i><i></i><i></i><small id="pwt">Pick a strong password</small></div>' : "") + '</div><div class="field" hidden><input type="text" name="hp" tabindex="-1" autocomplete="off"></div><div id="amsg" class="err" role="alert"></div><button class="btn btn-primary btn-lg" type="submit">' + (up ? "Create account" : "Log in") + '</button><p class="mute" style="text-align:center;font-size:14.5px">' + (up ? 'Already have an account? <a class="grad-text" href="#/login"><b>Log in</b></a>' : 'New here? <a class="grad-text" href="#/signup"><b>Create an account</b></a>') + "</p>" + (GP.DEMO && !up ? '<div class="note">Demo mode: the sample organizer is filled in for you.</div>' : "") + "</form></div></div>", { nofoot: true, title: up ? "Sign up" : "Log in" });
    function DEMOHINT(u) { return GP.DEMO && !u; }
    var done = function (r, b) {
      if (r.verify) { GP.toast("We sent a 6-digit code to " + r.email, "ok"); location.hash = "#/verify?e=" + encodeURIComponent(r.email) + (q.next ? "&next=" + encodeURIComponent(q.next) : ""); return; }
      if (!r.ok) { GP.btnBusy(b, false); document.getElementById("amsg").textContent = r.error; return; }
      GP.setToken(r.token); GP.user = r.user; GP.toast("Welcome, " + r.user.name.split(" ")[0] + "!", "ok"); location.hash = q.next ? "#" + q.next : "#/dash";
    };
    if (up) {   // live password strength
      var pi = document.querySelector('input[name=password]');
      pi.addEventListener("input", function () {
        var v = pi.value, n = (v.length >= 10) + (/[a-z]/.test(v) && /[A-Z]/.test(v)) + /\d/.test(v) + /[^A-Za-z0-9]/.test(v);
        document.getElementById("pwm").setAttribute("data-s", v ? n : 0);
        document.getElementById("pwt").textContent = !v ? "Pick a strong password" : n < 4 ? ["Too weak", "Too weak", "Getting there", "Almost there"][n] : "Strong";
      });
    }
    GP.forms[mode] = function (f) {
      var d = GP.formData(f), b = f.querySelector("button[type=submit]"); GP.btnBusy(b, true);
      if (up) { var pw = String(d.password || ""); if (pw.length < 10 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) { GP.btnBusy(b, false); document.getElementById("amsg").textContent = "Use 10 or more characters with upper and lower case letters, a number and a symbol."; return; } }
      GP.api(mode, d).then(function (r) { done(r, b); });
    };
  }
  /* ---------- email code ---------- */
  GP.route(/^\/verify\/?$/, function () {
    var q = GP.query(), email = q.e || "";
    if (!email) { location.replace("#/signup"); return; }
    GP.mount('<div class="auth"><div class="auth-art"><a class="logo" href="#/" style="position:absolute;left:40px;top:34px;color:#fff">' + GP.LOGO + 'gatepass</a><h2>Check your inbox.</h2><ul><li>' + icon("check") + 'Step 1: confirm your email with a code</li><li>' + icon("check") + 'Step 2: our team verifies your account</li><li>' + icon("check") + 'Step 3: launch your first event</li></ul></div><div class="auth-form"><form data-form="verify" novalidate><div><h1>Enter your code</h1><p class="mute" style="margin-top:8px">We sent a 6-digit code to <b>' + esc(email) + '</b>. It works for 10 minutes.</p></div>' +
      '<div class="field"><span>6-digit code</span><input type="text" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" placeholder="000000" required autofocus></div>' +
      (GP.DEMO ? '<div class="note">Demo mode: your code is in the <b>Demo inbox</b> (bottom right).</div>' : "") +
      '<div id="amsg" class="err" role="alert"></div><button class="btn btn-primary btn-lg" type="submit">Verify email</button><p class="mute" style="text-align:center;font-size:14.5px">No code yet? <button type="button" class="linkbtn" data-act="resendOtp" data-e="' + esc(email) + '">Send a new code</button></p></form></div></div>', { title: "Verify your email" });
    var f = document.querySelector("form[data-form=verify]"), inp = f.querySelector("input[name=code]");
    inp.addEventListener("input", function () { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); if (inp.value.length === 6) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event("submit", { cancelable: true })); });
    GP.forms.verify = function (fm) {
      var b = fm.querySelector("button[type=submit]"); GP.btnBusy(b, true);
      GP.api("verify_email", { email: email, code: inp.value }).then(function (r) {
        if (!r.ok) { GP.btnBusy(b, false); document.getElementById("amsg").textContent = r.error; return; }
        GP.setToken(r.token); GP.user = r.user; GP.toast("Email verified. Welcome, " + r.user.name.split(" ")[0] + "!", "ok"); location.hash = q.next ? "#" + q.next : "#/dash";
      });
    };
  });
  GP.acts.resendOtp = function (el) {
    var b = el; b.disabled = true;
    GP.api("resend_otp", { email: el.getAttribute("data-e") }).then(function (r) {
      GP.toast(r.ok ? "A new code is on its way." : r.error, r.ok ? "ok" : "bad");
      setTimeout(function () { b.disabled = false; }, 30000);
    });
  };
  /* ---------- the admin's review link ---------- */
  GP.route(/^\/review\/([^/]+)\/([^/]+)\/(approve|reject)\/?$/, function (uid, sig, want) {
    function show(r, msg) {
      var i = r.info, st = i.status;
      GP.mount('<section class="wrap" style="max-width:560px;padding:70px 0"><div class="panel"><h1 style="font-size:28px;margin-bottom:6px">Organizer review</h1><p class="mute" style="margin-bottom:18px">' + (msg || "Check the details, then approve or reject this organizer.") + '</p><div class="kv"><div><span>Name</span><b>' + esc(i.name) + '</b></div><div><span>Organization</span><b>' + esc(i.org) + '</b></div><div><span>Email</span><b>' + esc(i.email) + '</b></div><div><span>Email verified</span><b>' + (i.verified ? "Yes" : "No") + '</b></div><div><span>Status</span><b>' + esc(st) + '</b></div></div><div class="acts"><button class="btn btn-primary" data-act="reviewDo" data-d="approve"' + (st === "approved" ? " disabled" : "") + '>Approve</button><button class="btn btn-line" data-act="reviewDo" data-d="reject"' + (st === "rejected" ? " disabled" : "") + '>Reject</button></div></div></section>', { title: "Organizer review" });
    }
    GP.acts.reviewDo = function (el) {
      var b = el; GP.btnBusy(b, true);
      GP.api("review", { uid: uid, sig: sig, decision: b.getAttribute("data-d") }).then(function (r) { if (!r.ok) { GP.btnBusy(b, false); GP.toast(r.error, "bad"); return; } show(r, r.info.status === "approved" ? "Approved. We emailed the organizer." : "Rejected. We emailed the organizer."); });
    };
    GP.mount('<div class="wrap" style="padding:120px 0;text-align:center"><span class="spin" style="width:34px;height:34px;color:var(--brand-500)"></span></div>', { title: "Organizer review" });
    GP.api("review", { uid: uid, sig: sig, decision: "view" }).then(function (r) { if (!r.ok) { GP.mount('<section class="wrap" style="max-width:560px;padding:90px 0"><div class="empty"><h3>Link not valid</h3><p>' + esc(r.error) + '</p></div></section>', { title: "Organizer review" }); return; } show(r); });
  });
  GP.route(/^\/login\/?$/, function () { authPage("login"); });
  GP.route(/^\/signup\/?$/, function () { authPage("signup"); });
})(self);
