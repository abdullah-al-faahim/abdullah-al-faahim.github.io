/* Gatepass app: the organizer's side (dashboard, events, editor, orders, guests, check-in scanner, account). */
(function (root) {
  "use strict";
  var GP = root.GP, G = root.Gatepass, U = GP.U, esc = GP.esc, money = GP.money, icon = GP.icon, CATS = G.CATS;

  function dash(html, title) { GP.mount(html, { dash: true, title: title }); }
  function guard(fn) {   // every organizer page: needs a logged-in organizer
    return function () {
      var args = arguments;
      if (!GP.token()) { location.replace("#/login?next=" + encodeURIComponent(location.hash.slice(1))); return; }
      return GP.me().then(function (u) { if (!u) { location.replace("#/login?next=" + encodeURIComponent(location.hash.slice(1))); return; } return fn.apply(null, args); });
    };
  }
  function route(re, fn) { GP.route(re, guard(fn)); }
  function loadingPage() { dash('<div class="sk" style="height:46px;width:300px;margin-bottom:24px"></div><div class="stats">' + [1, 2, 3, 4].map(function () { return '<div class="sk" style="height:118px"></div>'; }).join("") + '</div><div class="sk" style="height:260px"></div>'); }
  function head(h, sub, actions) { return '<div class="dh"><div><h1>' + h + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + '</div><div class="acts">' + (actions || "") + "</div></div>"; }
  function stat(label, ic, val, sub, hot) { return '<div class="stat' + (hot ? " hot" : "") + '"><small>' + icon(ic) + label + "</small><b>" + val + "</b>" + (sub ? "<em>" + sub + "</em>" : "") + "</div>"; }
  function chart(series, label) {
    var max = Math.max.apply(null, series.map(function (s) { return s.n; }).concat([1]));
    return '<div class="chart" role="img" aria-label="' + esc(label) + '">' + series.map(function (s, i) { return '<i class="' + (s.n ? "" : "z") + '" style="height:' + Math.max(4, Math.round(s.n / max * 100)) + "%;animation-delay:" + i * 35 + 'ms" data-t="' + esc(s.day.slice(5)) + ": " + s.n + '"></i>'; }).join("") + '</div><div class="chart-x"><span>' + esc(U.fmtDate(series[0].day + "T00:00").replace(/^\w+, /, "").replace(/ \d{4}$/, "")) + "</span><span>Today</span></div>";
  }
  function th(ev) { return '<span class="th" style="' + GP.pal(ev) + '">' + (ev.cover ? '<img src="' + esc(ev.cover) + '" alt="" onerror="this.remove()">' : GP.initial(ev.title)) + "</span>"; }
  function bar(a, b) { return '<div class="prog" role="img" aria-label="' + a + " of " + b + '"><i style="width:' + Math.min(100, b ? Math.round(a / b * 100) : 0) + '%"></i></div>'; }

  /* ---------- overview ---------- */
  route(/^\/dash\/?$/, function (ok) {
    loadingPage();
    return GP.api("my_events").then(function (r) {
      if (!ok() || !r.ok) return;
      var t = r.totals, u = GP.user, up = r.events.filter(function (x) { return x.event.status === "published" && x.event.phase !== "ended"; });
      var need = r.recent.filter(function (o) { return o.status === "pending"; });
      dash(head("Hello, " + esc(u.name.split(" ")[0]), esc(u.org) + " · here is how your events are doing.", '<a class="btn btn-primary" href="#/dash/new">' + icon("plus") + "Create event</a>") +
        '<div class="stats">' + stat("Revenue", "coin", money(t.revenue), "Confirmed payments", true) + stat("Tickets sold", "ticket", t.sold, "Across all events") + stat("Checked in", "check", t.checked, t.sold ? Math.round(t.checked / t.sold * 100) + "% of sold" : "Nobody yet") + stat("Awaiting payment", "clock", t.pending, t.pending ? "Orders to confirm" : "All caught up") + "</div>" +
        '<div class="two"><div class="panel"><h3>Tickets sold</h3><p class="sub">Last 14 days, all events</p>' + chart(t.series, "Tickets sold per day") + '</div><div class="panel"><h3>Waiting for you</h3><p class="sub">Orders that need a payment check</p>' +
        (need.length ? '<div class="list">' + need.map(function (o) { return '<div class="li"><div><b>' + esc(o.name) + "</b><small>" + esc(o.event) + " · " + o.qty + " ticket" + (o.qty > 1 ? "s" : "") + '</small></div><div class="am">' + money(o.total) + '<small>' + GP.ago(o.created) + '</small></div><button class="btn btn-ok btn-sm" data-act="quickConfirm" data-id="' + esc(o.id) + '">Confirm</button></div>'; }).join("") + "</div>" : '<div class="empty" style="padding:34px 12px">' + icon("check").replace("<svg", '<svg style="width:34px;height:34px;margin:0 auto 10px;color:var(--ok)" ') + "Nothing to confirm right now.</div>") + "</div></div>" +
        '<div class="two" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div class="panel"><h3>Upcoming events</h3><p class="sub">Published and on sale</p>' + (up.length ? '<div class="list">' + up.slice(0, 5).map(function (x) { var e = x.event; return '<a class="li" href="#/dash/e/' + esc(e.id) + '">' + th(e) + '<div style="min-width:0"><b>' + esc(e.title) + "</b><small>" + esc(GP.shortDate(e.start)) + '</small></div><div class="am">' + x.stats.sold + "/" + x.stats.capacity + "<small>sold</small></div></a>"; }).join("") + "</div>" : '<div class="empty" style="padding:34px 12px">No upcoming events. <a class="grad-text" href="#/dash/new"><b>Create one</b></a></div>') + '</div><div class="panel"><h3>Recent orders</h3><p class="sub">Latest activity</p>' +
        (r.recent.length ? '<div class="list">' + r.recent.slice(0, 6).map(function (o) { return '<a class="li" href="#/dash/e/' + esc(o.eventId) + '?t=orders"><div style="min-width:0"><b>' + esc(o.name) + "</b><small>" + esc(o.event) + '</small></div><div class="am">' + (o.total ? money(o.total) : "Free") + "<small>" + GP.ago(o.created) + "</small></div></a>"; }).join("") + "</div>" : '<div class="empty" style="padding:34px 12px">No orders yet.</div>') + "</div></div>", "Dashboard");
      GP.acts.quickConfirm = function (el) { GP.btnBusy(el, true); GP.api("order_action", { id: el.getAttribute("data-id"), do: "confirm" }).then(function (x) { if (x.ok) { GP.toast("Payment confirmed. Tickets sent.", "ok"); GP.go("#/dash"); } else { GP.btnBusy(el, false); GP.toast(x.error, "bad"); } }); };
    });
  });

  /* ---------- events list ---------- */
  route(/^\/dash\/events\/?$/, function (ok) {
    loadingPage();
    return GP.api("my_events").then(function (r) {
      if (!ok() || !r.ok) return;
      dash(head("Events", r.events.length + " event" + (r.events.length === 1 ? "" : "s"), '<a class="btn btn-primary" href="#/dash/new">' + icon("plus") + "Create event</a>") +
        (r.events.length ? '<div class="tblw"><table class="t"><thead><tr><th>Event</th><th>Date</th><th>Status</th><th style="min-width:150px">Sold</th><th class="r">Revenue</th></tr></thead><tbody>' + r.events.map(function (x) {
          var e = x.event, s = x.stats;
          return '<tr data-href="#/dash/e/' + esc(e.id) + '"><td><div style="display:flex;gap:12px;align-items:center">' + th(e) + '<div><b style="display:block">' + esc(e.title) + "</b><small class=\"mute\">" + esc(e.venue) + "</small></div></div></td><td>" + esc(GP.shortDate(e.start)) + "</td><td>" + GP.evPill(e) + (x.pendingOrders ? ' <span class="pill warn">' + x.pendingOrders + " to confirm</span>" : "") + '</td><td><div style="display:grid;gap:6px"><span>' + s.sold + " / " + s.capacity + "</span>" + bar(s.sold, s.capacity) + '</div></td><td class="r"><b>' + money(s.revenue) + "</b></td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>No events yet</h3><p>Create your first event. It takes about two minutes.</p><p style="margin-top:16px"><a class="btn btn-primary" href="#/dash/new">' + icon("plus") + "Create event</a></p></div>"), "Events");
    });
  });
  document.addEventListener("click", function (e) { var tr = e.target.closest("tr[data-href]"); if (tr && !e.target.closest("a,button")) location.hash = tr.getAttribute("data-href"); });

  /* ---------- event editor ---------- */
  var PRESETS = { bKash: "01XXXXXXXXX (Personal)\nSend Money, then use your order ID as the reference", Nagad: "01XXXXXXXXX (Personal)", Rocket: "01XXXXXXXXX-X (Personal)", "Bank transfer": "Account name:\nAccount number:\nBank and branch:", "Cash at venue": "Pay the organizer in person before the event" };
  function tierRow(t) {
    t = t || { id: "", name: "", price: 0, qty: 100, max: 10, desc: "" };
    return '<div class="rep" data-row="tier"><input type="hidden" name="tid" value="' + esc(t.id || "") + '"><button type="button" class="ico x" data-act="rmRow" aria-label="Remove ticket type" style="width:34px;height:34px">' + icon("x") + '</button><div class="field"><span>Ticket name</span><input type="text" name="tname" value="' + esc(t.name) + '" placeholder="e.g. General, VIP, Student" maxlength="60" style="max-width:calc(100% - 44px)"></div><div class="row3 row"><div class="field"><span>Price (৳, 0 = free)</span><input type="number" name="tprice" min="0" value="' + (t.price || 0) + '" inputmode="numeric"></div><div class="field"><span>Quantity</span><input type="number" name="tqty" min="1" value="' + (t.qty || 100) + '" inputmode="numeric"></div><div class="field"><span>Max per order</span><input type="number" name="tmax" min="1" max="20" value="' + (t.max || 10) + '" inputmode="numeric"></div></div><div class="field"><span>Short note <small>(optional)</small></span><input type="text" name="tdesc" value="' + esc(t.desc || "") + '" maxlength="140" placeholder="What does this ticket include?"></div><div class="row"><div class="field"><span>Sales start <small>(optional)</small></span><input type="datetime-local" name="tfrom" value="' + esc(t.salesStart || "") + '"></div><div class="field"><span>Sales end <small>(optional)</small></span><input type="datetime-local" name="tto" value="' + esc(t.salesEnd || "") + '"></div></div></div>';
  }
  function payRow(m) { m = m || { label: "", detail: "" }; return '<div class="rep" data-row="pay"><button type="button" class="ico x" data-act="rmRow" aria-label="Remove" style="width:34px;height:34px">' + icon("x") + '</button><div class="field"><span>Method</span><input type="text" name="plabel" value="' + esc(m.label) + '" maxlength="40" placeholder="bKash" style="max-width:calc(100% - 44px)"></div><div class="field"><span>Number or account details</span><textarea name="pdetail" rows="2" maxlength="200" style="min-height:76px">' + esc(m.detail) + "</textarea></div></div>"; }
  function promoRow(p) { p = p || { code: "", type: "pct", value: 10, limit: 0 }; return '<div class="rep" data-row="promo"><button type="button" class="ico x" data-act="rmRow" aria-label="Remove" style="width:34px;height:34px">' + icon("x") + '</button><div class="row3 row" style="max-width:calc(100% - 44px)"><div class="field"><span>Code</span><input type="text" name="ccode" value="' + esc(p.code) + '" maxlength="16" placeholder="EARLY20" style="text-transform:uppercase"></div><div class="field"><span>Discount</span><select name="ctype"><option value="pct"' + (p.type === "pct" ? " selected" : "") + '>Percent off</option><option value="flat"' + (p.type === "flat" ? " selected" : "") + '>Taka off</option></select></div><div class="field"><span>Amount</span><input type="number" name="cvalue" min="1" value="' + (p.value || 10) + '"></div></div><div class="field"><span>Times it can be used <small>(0 = no limit)</small></span><input type="number" name="climit" min="0" value="' + (p.limit || 0) + '" style="max-width:200px"></div></div>'; }
  function editor(ev, isNew) {
    var d = ev || { title: "", category: "Concert", start: "", end: "", venue: "", city: "Dhaka", mapUrl: "", cover: "", palette: 0, summary: "", description: "", contact: GP.user.email, tiers: [{ name: "General", price: 500, qty: 100, max: 10, desc: "" }], promos: [], pay: { methods: [{ label: "bKash", detail: PRESETS.bKash }], note: "", holdHours: 24 } };
    if (!ev) { var t = new Date(Date.now() + 6 * 3600000 + 7 * 86400000); d.start = t.toISOString().slice(0, 10) + "T18:00"; d.end = t.toISOString().slice(0, 10) + "T22:00"; }
    var pal = G.PAL;
    dash('<a class="crumb" href="' + (isNew ? "#/dash/events" : "#/dash/e/" + esc(ev.id)) + '">' + icon("back") + (isNew ? "Events" : "Back to event") + "</a>" + head(isNew ? "Create an event" : "Edit event", isNew ? "Fill in the basics. You can change everything later." : esc(ev.title)) +
      '<div class="ed"><form id="edForm" data-form="saveEvent" novalidate>' +
      '<div class="panel"><h3>Basics</h3><div class="field"><span>Event title</span><input type="text" name="title" value="' + esc(d.title) + '" maxlength="120" placeholder="e.g. Winter Wave Live" required></div><div class="row"><div class="field"><span>Category</span><select name="category">' + CATS.map(function (c) { return "<option" + (c === d.category ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("") + '</select></div><div class="field"><span>Contact email <small>(guests and payment alerts)</small></span><input type="email" name="contact" value="' + esc(d.contact) + '"></div></div><div class="field"><span>One-line summary <small>(shown on cards)</small></span><input type="text" name="summary" value="' + esc(d.summary) + '" maxlength="160" placeholder="A short hook, up to 160 characters"></div><div class="field"><span>Description</span><textarea name="description" rows="6" maxlength="6000" placeholder="What is happening, who is it for, what should guests know?">' + esc(d.description) + "</textarea></div></div>" +
      '<div class="panel"><h3>When and where <small class="mute" style="font-weight:400;font-size:13px">· Dhaka time</small></h3><div class="row"><div class="field"><span>Starts</span><input type="datetime-local" name="start" value="' + esc(d.start) + '" required></div><div class="field"><span>Ends <small>(optional)</small></span><input type="datetime-local" name="end" value="' + esc(d.end) + '"></div></div><div class="row" style="margin-top:14px"><div class="field"><span>Venue or online link</span><input type="text" name="venue" value="' + esc(d.venue) + '" maxlength="160" placeholder="Venue name" required></div><div class="field"><span>City</span><input type="text" name="city" value="' + esc(d.city) + '" maxlength="60"></div></div><div class="field" style="margin-top:14px"><span>Map link <small>(optional, https)</small></span><input type="url" name="mapUrl" value="' + esc(d.mapUrl) + '" placeholder="https://maps.google.com/..."></div></div>' +
      '<div class="panel"><h3>Tickets</h3><div id="tiers">' + d.tiers.filter(function (t) { return !t.hidden; }).map(tierRow).join("") + '</div><button type="button" class="btn btn-ghost btn-sm" data-act="addTier">' + icon("plus") + 'Add ticket type</button>' + (d.tiers.some(function (t) { return t.hidden; }) ? '<p class="mute" style="font-size:13px;margin-top:12px">Ticket types that already have sales and were removed stay hidden from sale.</p>' : "") + "</div>" +
      '<div class="panel"><h3>Payment</h3><p class="mute" style="font-size:14px;margin:-8px 0 16px">Guests pay you directly. They see these details after they place an order, and in the ticket email. Free tickets skip this.</p><div id="pays">' + d.pay.methods.map(payRow).join("") + '</div><div class="acts" style="margin-bottom:16px">' + Object.keys(PRESETS).map(function (k) { return '<button type="button" class="btn btn-ghost btn-sm" data-act="addPay" data-k="' + esc(k) + '">' + icon("plus") + esc(k) + "</button>"; }).join("") + '</div><div class="row"><div class="field"><span>Hold unpaid seats for</span><select name="holdHours">' + [6, 12, 24, 48, 72, 168].map(function (h) { return '<option value="' + h + '"' + (+d.pay.holdHours === h ? " selected" : "") + ">" + (h < 48 ? h + " hours" : h / 24 + " days") + "</option>"; }).join("") + '</select></div></div><div class="field" style="margin-top:14px"><span>Note for guests <small>(optional)</small></span><textarea name="paynote" rows="2" maxlength="400" placeholder="e.g. Please send the exact amount.">' + esc(d.pay.note) + "</textarea></div></div>" +
      '<div class="panel"><h3>Promo codes <small class="mute" style="font-weight:400;font-size:13px">· optional</small></h3><div id="promos">' + d.promos.map(promoRow).join("") + '</div><button type="button" class="btn btn-ghost btn-sm" data-act="addPromo">' + icon("plus") + "Add promo code</button></div>" +
      '<div class="panel"><h3>Look</h3><div class="field"><span>Cover image link <small>(optional, https)</small></span><input type="url" name="cover" value="' + esc(d.cover) + '" placeholder="https://..."><small>Wide images work best (21:9). Without one, a colour cover is used.</small></div><div class="field" style="margin-top:14px"><span>Colour</span><div class="pal" id="pal">' + pal.map(function (p, i) { return '<button type="button" data-act="pickPal" data-i="' + i + '" aria-pressed="' + (+d.palette === i) + '" aria-label="Colour ' + (i + 1) + '" style="background:linear-gradient(135deg,' + p[0] + "," + p[1] + ')"></button>'; }).join("") + '</div><input type="hidden" name="palette" value="' + (+d.palette || 0) + '"></div></div>' +
      '<div id="edErr" class="err" role="alert"></div><div class="acts" style="position:sticky;bottom:0;padding:14px 0;background:linear-gradient(transparent,var(--bg) 40%)"><button class="btn btn-primary btn-lg" type="submit" data-go="save">' + (isNew ? "Save as draft" : "Save changes") + '</button>' + (isNew ? '<button class="btn btn-ink btn-lg" type="submit" data-go="publish">Save and publish</button>' : "") + '<a class="btn btn-ghost btn-lg" href="' + (isNew ? "#/dash/events" : "#/dash/e/" + esc(ev.id)) + '">Cancel</a></div></form>' +
      '<aside class="ed-prev"><div class="lbl">Live preview</div><div id="prev" style="pointer-events:none"></div><div class="note">This is how your event card looks to guests. Add tickets, then publish when you are ready.</div></aside></div>', isNew ? "Create event" : "Edit event");
    var form = document.getElementById("edForm");
    function read() {
      var f = form.elements, rows = function (k) { return GP.$$('[data-row="' + k + '"]', form); }, val = function (r, n) { return r.querySelector('[name="' + n + '"]').value; };
      return {
        title: f.title.value, category: f.category.value, contact: f.contact.value, summary: f.summary.value, description: f.description.value, start: f.start.value, end: f.end.value, venue: f.venue.value, city: f.city.value, mapUrl: f.mapUrl.value, cover: f.cover.value, palette: +f.palette.value || 0,
        tiers: rows("tier").map(function (r) { return { id: val(r, "tid"), name: val(r, "tname"), price: val(r, "tprice"), qty: val(r, "tqty"), max: val(r, "tmax"), desc: val(r, "tdesc"), salesStart: val(r, "tfrom"), salesEnd: val(r, "tto") }; }),
        promos: rows("promo").map(function (r) { return { code: val(r, "ccode"), type: val(r, "ctype"), value: val(r, "cvalue"), limit: val(r, "climit") }; }),
        pay: { methods: rows("pay").map(function (r) { return { label: val(r, "plabel"), detail: val(r, "pdetail") }; }), note: f.paynote.value, holdHours: +f.holdHours.value }
      };
    }
    function prev() {
      var e = read(), prices = e.tiers.map(function (t) { return +t.price || 0; });
      document.getElementById("prev").innerHTML = GP.card({ id: "x", title: e.title || "Your event title", category: e.category, start: e.start || "2026-01-01T18:00", venue: e.venue || "Venue", city: e.city, cover: /^https:\/\//.test(e.cover) ? e.cover : "", palette: e.palette, from: prices.length ? Math.min.apply(null, prices) : 0, left: 99, phase: "upcoming", soldOut: false }).replace("rv", "rv in");
    }
    form.addEventListener("input", GP.debounce(prev, 80)); form.addEventListener("change", prev); prev();
    GP.acts.addTier = function () { document.getElementById("tiers").insertAdjacentHTML("beforeend", tierRow()); prev(); };
    GP.acts.addPay = function (el) { var k = el.getAttribute("data-k"); document.getElementById("pays").insertAdjacentHTML("beforeend", payRow({ label: k, detail: PRESETS[k] })); };
    GP.acts.addPromo = function () { document.getElementById("promos").insertAdjacentHTML("beforeend", promoRow()); };
    GP.acts.rmRow = function (el) { el.closest(".rep").remove(); prev(); };
    GP.acts.pickPal = function (el) { form.elements.palette.value = el.getAttribute("data-i"); GP.$$("#pal button").forEach(function (b) { b.setAttribute("aria-pressed", b === el ? "true" : "false"); }); prev(); };
    var go = "save";
    form.addEventListener("click", function (e) { var b = e.target.closest("button[data-go]"); if (b) go = b.getAttribute("data-go"); });
    GP.forms.saveEvent = function (f, e) {
      var sub = (e && e.submitter) || f.querySelector("button[type=submit]"), err = document.getElementById("edErr"); err.textContent = "";
      GP.btnBusy(sub, true, "Saving");
      GP.api("event_save", { id: ev ? ev.id : "", event: read() }).then(function (r) {
        if (!r.ok) { GP.btnBusy(sub, false); err.textContent = r.error; err.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
        var finish = function () { GP.toast(isNew ? "Event created" : "Changes saved", "ok"); location.hash = "#/dash/e/" + r.id; };
        if (go === "publish") GP.api("event_status", { id: r.id, status: "published" }).then(function (s) { if (!s.ok) { GP.toast("Saved as a draft. " + s.error, "bad"); location.hash = "#/dash/e/" + r.id; } else finish(); });
        else finish();
      });
    };
  }
  function locked() {
    var rej = GP.user && GP.user.status === "rejected";
    dash(head("Create an event", "") + '<div class="panel" style="max-width:640px;text-align:center;padding:44px 28px"><div class="vb-big">' + icon(rej ? "x" : "clock") + '</div><h3 style="font-size:22px;margin-bottom:10px">' + (rej ? "Your account was not verified" : "Events open after verification") + '</h3><p class="mute" style="max-width:46ch;margin:0 auto 22px">' + (rej ? "Reply to the email we sent and tell us about your event, and we will take another look." : "You can log in and look around, but only verified organizers can launch events. Our team is checking your account and we will email you as soon as it is approved.") + '</p><a class="btn btn-ghost" href="#/dash">Back to the dashboard</a></div>', "Create event");
  }
  route(/^\/dash\/new\/?$/, function () { if (GP.user && GP.user.approved === false) return locked(); editor(null, true); });
  route(/^\/dash\/e\/([^/]+)\/edit\/?$/, function (id, ok) {
    return GP.api("manage", { id: id }).then(function (r) { if (!ok()) return; if (!r.ok) { location.replace("#/dash/events"); return; } editor(r.event, false); });
  });

  /* ---------- one event: overview, orders, guests ---------- */
  route(/^\/dash\/e\/([^/]+)\/?$/, function (id, ok) {
    var tab = GP.query().t || "overview";
    function load() { return GP.api("manage", { id: id }).then(function (r) { if (!ok()) return; if (!r.ok) { GP.toast(r.error, "bad"); location.replace("#/dash/events"); return; } draw(r); }); }
    var search = "", filt = "", gfilt = "";
    function draw(r) {
      var ev = r.event, pub = r.pub, s = r.stats, pend = r.orders.filter(function (o) { return o.status === "pending" && o.expires > new Date().toISOString(); });
      var url = location.origin + location.pathname + "#/e/" + ev.id;
      var tabs = [["overview", "Overview"], ["orders", "Orders" + (pend.length ? ' <span class="n">' + pend.length + "</span>" : "")], ["guests", "Guests"]];
      var state = ev.status === "published" ? (pub.phase === "ended" ? "" : '<button class="btn btn-ghost" data-act="setStatus" data-s="draft">Unpublish</button>') : ev.status === "cancelled" ? '<button class="btn btn-ghost" data-act="setStatus" data-s="published">Reopen</button>' : '<button class="btn btn-primary" data-act="setStatus" data-s="published">' + icon("bolt") + "Publish</button>";
      var body = tab === "orders" ? ordersTab(r) : tab === "guests" ? guestsTab(r) : overviewTab(r);
      dash('<a class="crumb" href="#/dash/events">' + icon("back") + "Events</a>" + head(esc(ev.title) + " " + GP.evPill(pub), esc(GP.shortDate(ev.start)) + " · " + esc(ev.venue), state + (ev.status === "published" ? '<a class="btn btn-ink" href="#/dash/e/' + esc(ev.id) + '/scan">' + icon("scan") + "Check-in</a>" : "") + '<button class="btn btn-ghost" data-act="addSale">' + icon("plus") + 'Add sale</button><a class="btn btn-ghost" href="#/dash/e/' + esc(ev.id) + '/edit">' + icon("edit") + "Edit</a>") +
        '<div class="note" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:22px"><span style="flex:1;min-width:200px;overflow-wrap:anywhere">' + (ev.status === "published" ? "Share this link: <b>" + esc(url) + "</b>" : "This event is not public yet. Publish it to share the link.") + '</span>' + (ev.status === "published" ? '<button class="btn btn-ghost btn-sm" data-act="copyLink" data-u="' + esc(url) + '">' + icon("copy") + 'Copy</button><a class="btn btn-ghost btn-sm" href="#/e/' + esc(ev.id) + '" target="_blank" rel="noopener">View page ' + icon("arrow") + "</a>" : '<a class="btn btn-ghost btn-sm" href="#/e/' + esc(ev.id) + '" target="_blank" rel="noopener">Preview ' + icon("eye") + "</a>") + "</div>" +
        '<div class="tabs" role="tablist">' + tabs.map(function (t) { return '<a role="tab" href="#/dash/e/' + esc(ev.id) + "?t=" + t[0] + '"' + (t[0] === tab ? ' aria-current="page"' : "") + ">" + t[1] + "</a>"; }).join("") + "</div>" + body, ev.title);
      wire(r);
    }
    function overviewTab(r) {
      var s = r.stats;
      return '<div class="stats">' + stat("Revenue", "coin", money(s.revenue), s.pendingAmt ? money(s.pendingAmt) + " awaiting payment" : "Confirmed payments", true) + stat("Tickets sold", "ticket", s.sold + '<span class="mute" style="font-size:.55em;font-weight:500"> / ' + s.capacity + "</span>", s.capacity ? Math.round(s.sold / s.capacity * 100) + "% of capacity" : "") + stat("Checked in", "check", s.checked, s.sold ? Math.round(s.checked / s.sold * 100) + "% of sold" : "") + stat("To confirm", "clock", s.pending, s.pending ? "Orders awaiting payment" : "All caught up") + "</div>" +
        '<div class="two"><div class="panel"><h3>Tickets sold</h3><p class="sub">Last 14 days</p>' + chart(s.series, "Tickets sold per day") + '</div><div class="panel"><h3>By ticket type</h3><p class="sub">Sold, held and revenue</p><div class="list">' + s.tiers.map(function (t) { return '<div class="li" style="display:grid;gap:8px;grid-template-columns:1fr auto"><div><b>' + esc(t.name) + (t.hidden ? ' <span class="pill">hidden</span>' : "") + "</b><small>" + (t.price ? money(t.price) : "Free") + " · " + t.sold + " sold" + (t.held ? ", " + t.held + " held" : "") + " of " + t.qty + '</small></div><div class="am">' + money(t.revenue) + '</div><div style="grid-column:1/-1">' + bar(t.sold + (t.held || 0), t.qty) + "</div></div>"; }).join("") + "</div></div></div>";
    }
    function ordersTab(r) {
      var list = r.orders.filter(function (o) { var sOk = !search || (o.name + " " + o.email + " " + o.id + " " + o.phone + " " + o.ref).toLowerCase().indexOf(search) >= 0; var st = o.status === "pending" && o.expires <= new Date().toISOString() ? "expired" : o.status; return sOk && (!filt || st === filt); });
      return '<div class="tools"><input type="search" id="osearch" placeholder="Search name, email, phone, order ID or transaction ID" value="' + esc(search) + '"><select id="ofilt"><option value="">All orders</option><option value="pending"' + (filt === "pending" ? " selected" : "") + '>Awaiting payment</option><option value="confirmed"' + (filt === "confirmed" ? " selected" : "") + '>Confirmed</option><option value="cancelled"' + (filt === "cancelled" ? " selected" : "") + '>Cancelled</option></select><button class="btn btn-ghost" data-act="exportOrders">' + icon("dl") + "Export CSV</button></div>" +
        (list.length ? '<div class="tblw"><table class="t"><thead><tr><th>Order</th><th>Buyer</th><th>Tickets</th><th>Payment</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>' + list.map(function (o) {
          var q = (o.items || []).reduce(function (a, i) { return a + i.qty; }, 0), exp = o.status === "pending" && o.expires <= new Date().toISOString();
          return '<tr data-act="openOrder" data-id="' + esc(o.id) + '"><td><b class="mono" style="font-size:13px">' + esc(o.id) + "</b><br><small class=\"mute\">" + GP.ago(o.created) + "</small></td><td><b>" + esc(o.name) + '</b><br><small class="mute">' + esc(o.email || o.phone) + "</small></td><td>" + q + "</td><td>" + (o.total ? esc(o.method) + (o.ref ? '<br><small class="mute mono">' + esc(o.ref) + "</small>" : o.status === "pending" ? '<br><small style="color:var(--warn)">no transaction ID yet</small>' : "") : "Free") + "</td><td>" + (exp ? '<span class="pill"><i></i>Expired</span>' : GP.statusPill(o.status)) + '</td><td class="r"><b>' + (o.total ? money(o.total) : "Free") + "</b></td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>' + (r.orders.length ? "No orders match" : "No orders yet") + "</h3><p>" + (r.orders.length ? "Try a different search." : "Share your event link to start selling.") + "</p></div>");
    }
    function guestsTab(r) {
      var rows = []; r.orders.forEach(function (o) { if (o.status === "confirmed") o.tickets.forEach(function (t) { rows.push({ t: t, o: o }); }); });
      var list = rows.filter(function (x) { var sOk = !search || (x.t.holder + " " + x.t.id + " " + x.o.email + " " + x.o.id).toLowerCase().indexOf(search) >= 0; return sOk && (!gfilt || (gfilt === "in" ? x.t.checkedIn : !x.t.checkedIn)); });
      return '<div class="tools"><input type="search" id="osearch" placeholder="Search guest, code or email" value="' + esc(search) + '"><select id="gfilt"><option value="">All guests</option><option value="in"' + (gfilt === "in" ? " selected" : "") + '>Checked in</option><option value="out"' + (gfilt === "out" ? " selected" : "") + '>Not yet</option></select><button class="btn btn-ghost" data-act="exportGuests">' + icon("dl") + "Export CSV</button></div>" +
        (list.length ? '<div class="tblw"><table class="t"><thead><tr><th>Guest</th><th>Ticket</th><th>Code</th><th>Checked in</th><th class="r">Action</th></tr></thead><tbody>' + list.map(function (x) {
          return '<tr style="cursor:default"><td><b>' + esc(x.t.holder) + '</b><br><small class="mute">' + esc(x.o.email || x.o.phone) + "</small></td><td>" + esc(x.t.tierName) + '</td><td class="mono" style="font-size:13px">' + esc(x.t.id) + "</td><td>" + (x.t.checkedIn ? '<span class="pill ok"><i></i>' + esc(U.fmtTime(new Date(new Date(x.t.checkedIn).getTime() + 6 * 3600000).toISOString().slice(0, 16))) + "</span>" : '<span class="pill">Not yet</span>') + '</td><td class="r"><button class="btn btn-ghost btn-sm" data-act="toggleIn" data-c="' + esc(x.t.id) + '" data-u="' + (x.t.checkedIn ? 1 : 0) + '">' + (x.t.checkedIn ? "Undo" : "Check in") + "</button></td></tr>";
        }).join("") + "</tbody></table></div>" : '<div class="empty"><h3>' + (rows.length ? "No guests match" : "No guests yet") + "</h3><p>Guests appear here once their order is confirmed.</p></div>");
    }
    function wire(r) {
      var ev = r.event, again = function () { load(); };
      var s = document.getElementById("osearch"); if (s) s.addEventListener("input", GP.debounce(function () { var pos = s.selectionStart; search = s.value.trim().toLowerCase(); draw(r); var n = document.getElementById("osearch"); n.focus(); n.setSelectionRange(pos, pos); }, 160));
      var f = document.getElementById("ofilt"); if (f) f.addEventListener("change", function () { filt = f.value; draw(r); });
      var g = document.getElementById("gfilt"); if (g) g.addEventListener("change", function () { gfilt = g.value; draw(r); });
      GP.acts.copyLink = function (el) { GP.copy(el.getAttribute("data-u"), "Event link copied"); };
      GP.acts.setStatus = function (el) {
        var st = el.getAttribute("data-s"); GP.btnBusy(el, true);
        GP.api("event_status", { id: ev.id, status: st }).then(function (x) { if (x.ok) { GP.toast(st === "published" ? "Your event is live" : "Event unpublished", "ok"); if (st === "published") GP.confetti(); again(); } else { GP.btnBusy(el, false); GP.toast(x.error, "bad"); } });
      };
      GP.acts.toggleIn = function (el) { GP.btnBusy(el, true); GP.api("checkin", { code: el.getAttribute("data-c"), event: ev.id, undo: el.getAttribute("data-u") === "1" }).then(function () { again(); }); };
      GP.acts.exportOrders = function () { GP.csv("orders-" + ev.id + ".csv", [["Order", "Status", "Name", "Email", "Phone", "Tickets", "Total", "Payment method", "Transaction ID", "Promo", "Created"]].concat(r.orders.map(function (o) { return [o.id, o.status, o.name, o.email, o.phone, (o.items || []).map(function (i) { return i.qty + "x " + i.name; }).join("; "), o.total, o.method, o.ref, o.promo, o.created]; }))); };
      GP.acts.exportGuests = function () { var rows = [["Code", "Holder", "Ticket", "Order", "Email", "Phone", "Checked in"]]; r.orders.forEach(function (o) { if (o.status === "confirmed") o.tickets.forEach(function (t) { rows.push([t.id, t.holder, t.tierName, o.id, o.email, o.phone, t.checkedIn]); }); }); GP.csv("guests-" + ev.id + ".csv", rows); };
      GP.acts.openOrder = function (el) {
        var o = r.orders.filter(function (x) { return x.id === el.getAttribute("data-id"); })[0], exp = o.status === "pending" && o.expires <= new Date().toISOString(), link = location.origin + location.pathname + "#/t/" + o.id + "/" + o.key;
        var m = GP.open('<div class="acts" style="justify-content:space-between;margin-bottom:6px"><h2 class="mono" style="font-size:22px">' + esc(o.id) + '</h2><button class="ico" data-act="close" aria-label="Close">' + icon("x") + "</button></div>" + (exp ? '<span class="pill">Expired</span>' : GP.statusPill(o.status)) +
          '<div class="kv"><div><span>Name</span><b>' + esc(o.name) + "</b></div><div><span>Email</span><b>" + esc(o.email || "None") + "</b></div><div><span>Phone</span><b>" + esc(o.phone || "None") + "</b></div><div><span>Total</span><b>" + (o.total ? money(o.total) : "Free") + (o.promo ? " (" + esc(o.promo) + ")" : "") + "</b></div><div><span>Payment</span><b>" + esc(o.method || "None") + "</b></div><div><span>Transaction ID</span><b class=\"mono\">" + esc(o.ref || "Not sent yet") + "</b></div><div><span>Placed</span><b>" + GP.ago(o.created) + "</b></div>" + (o.status === "pending" && !exp ? "<div><span>Seats held for</span><b>" + GP.lft(o.expires) + "</b></div>" : "") + "</div>" +
          '<div class="lbl" style="margin-bottom:8px">Tickets</div><div class="list" style="margin-bottom:18px">' + o.tickets.map(function (t) { return '<div class="li" style="padding:10px 4px"><div><b>' + esc(t.holder) + "</b><small>" + esc(t.tierName) + '</small></div><div class="am mono" style="font-size:12.5px">' + esc(t.id) + (t.checkedIn ? "<small>checked in</small>" : "") + "</div></div>"; }).join("") + "</div>" +
          (o.note ? '<div class="note" style="margin-bottom:14px">' + esc(o.note) + "</div>" : "") +
          '<div class="acts">' + (o.status !== "confirmed" ? '<button class="btn btn-ok" data-act="orderDo" data-id="' + esc(o.id) + '" data-do="confirm">' + icon("check") + (exp || o.status === "cancelled" ? "Confirm anyway" : "Confirm payment") + "</button>" : "") + (o.status !== "cancelled" ? '<button class="btn btn-danger" data-act="orderDo" data-id="' + esc(o.id) + '" data-do="cancel">Cancel order</button>' : "") + (o.email && o.status !== "cancelled" ? '<button class="btn btn-ghost" data-act="orderDo" data-id="' + esc(o.id) + '" data-do="resend">' + icon("mail") + "Resend email</button>" : "") + '<button class="btn btn-ghost" data-act="copyTxt" data-t="' + esc(link) + '">' + icon("copy") + "Ticket link</button></div>", "drawer");
        void m;
      };
      GP.acts.copyTxt = function (el) { GP.copy(el.getAttribute("data-t")); };
      GP.acts.orderDo = function (el) {
        var d = el.getAttribute("data-do"), run = function () { GP.btnBusy(el, true); GP.api("order_action", { id: el.getAttribute("data-id"), do: d }).then(function (x) { if (!x.ok) { GP.btnBusy(el, false); GP.toast(x.error, "bad"); return; } GP.close(); GP.toast(d === "confirm" ? "Payment confirmed. Tickets sent." : d === "cancel" ? "Order cancelled" : "Email sent", "ok"); again(); }); };
        if (d === "cancel") GP.confirm("Cancel this order?", "Its tickets stop working and the seats go back on sale. The buyer is emailed. Refund any money outside Gatepass.", "Cancel order", true).then(function (y) { if (y) run(); }); else run();
      };
      GP.acts.addSale = function () {
        var tiers = ev.tiers.filter(function (t) { return !t.hidden; });
        GP.open('<h2>Add a sale</h2><p class="mute" style="margin:6px 0 18px">For cash at the door, a bank transfer you already received, or a free guest pass. The ticket is issued as paid.</p><form data-form="addSale" style="display:grid;gap:14px"><div class="field"><span>Guest name</span><input type="text" name="name" required autofocus></div><div class="row"><div class="field"><span>Email <small>(to send the ticket)</small></span><input type="email" name="email"></div><div class="field"><span>Phone</span><input type="tel" name="phone"></div></div><div class="row"><div class="field"><span>Ticket</span><select name="tier">' + tiers.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.name) + " · " + (t.price ? money(t.price) : "Free") + "</option>"; }).join("") + '</select></div><div class="field"><span>How many</span><input type="number" name="qty" min="1" max="50" value="1"></div></div><div class="field"><span>Paid by</span><select name="method"><option>Cash</option><option>bKash</option><option>Nagad</option><option>Bank transfer</option><option>Free pass</option></select></div><div id="smsg" class="err"></div><button class="btn btn-primary" type="submit">Issue ticket</button></form>');
      };
      GP.forms.addSale = function (f) {
        var d = GP.formData(f), b = f.querySelector("button[type=submit]"); GP.btnBusy(b, true);
        GP.api("order_add", { event: ev.id, name: d.name, email: d.email, phone: d.phone, method: d.method, items: [{ tier: d.tier, qty: +d.qty }] }).then(function (x) { if (!x.ok) { GP.btnBusy(b, false); document.getElementById("smsg").textContent = x.error; return; } GP.close(); GP.toast("Ticket issued", "ok"); again(); });
      };
    }
    loadingPage();
    return load();
  });

  /* ---------- check-in scanner ---------- */
  function beep(good) {
    try {
      var A = root.AudioContext || root.webkitAudioContext, c = beep.c || (beep.c = new A()), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination);
      o.frequency.value = good ? 880 : 200; o.type = good ? "sine" : "square"; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + (good ? .18 : .4)); o.start(); o.stop(c.currentTime + (good ? .2 : .42));
    } catch (e) { /* no sound */ }
    if (navigator.vibrate) navigator.vibrate(good ? 40 : [90, 60, 90]);
  }
  route(/^\/dash\/e\/([^/]+)\/scan\/?$/, function (id, ok) {
    return GP.api("manage", { id: id }).then(function (r) {
      if (!ok()) return;
      if (!r.ok) { location.replace("#/dash/scan"); return; }
      var ev = r.event, total = r.stats.sold, done = r.stats.checked, recent = [], stream = null, raf = 0, busy = false, last = "", lastAt = 0, det = ("BarcodeDetector" in root) ? new root.BarcodeDetector({ formats: ["qr_code"] }) : null, video, cv, cx;
      dash('<a class="crumb" href="#/dash/e/' + esc(ev.id) + '">' + icon("back") + "Back to event</a>" + head("Check-in", esc(ev.title), '<div class="gauge" id="gauge"></div>') +
        '<div class="scan"><div><div class="cam" id="cam"><div class="off" id="camOff">' + icon("cam").replace("<svg", '<svg style="width:46px;height:46px" ') + '<div>Point the camera at a guest\'s QR code</div><button class="btn btn-primary" data-act="camStart">Start camera</button></div></div><form data-form="manual" style="display:flex;gap:10px;margin-top:14px"><input type="text" id="mcode" placeholder="Or type the code, e.g. GP-AB12CD34" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase"><button class="btn btn-ink" type="submit">Check in</button></form>' + GP.installCard() + '</div>' +
        '<div style="display:grid;gap:16px"><div id="result" class="res" style="opacity:.8"><div class="rb" style="background:var(--card3);color:var(--mute)">' + icon("scan") + '</div><h2>Ready</h2><p>Scan a ticket to see the result here.</p></div><div class="panel"><h3 style="margin-bottom:10px">Recent scans</h3><div class="list" id="recent"><p class="mute" style="font-size:14px">Nothing scanned yet.</p></div></div></div></div>', "Check-in");
      function gauge() { var g = document.getElementById("gauge"); if (g) g.innerHTML = done + "<small>of " + total + " checked in</small>"; }
      gauge();
      function show(res) {
        var cls = res.result === "ok" ? "ok" : res.result === "already" || res.result === "undone" ? "warn" : "bad", ic = cls === "ok" ? "check" : cls === "warn" ? "alert" : "x";
        var title = { ok: "Welcome in", already: "Already scanned", undone: "Check-in undone", invalid: "Invalid ticket", wrong_event: "Wrong event", unpaid: "Not paid yet", "void": "Order cancelled" }[res.result] || "Error", t = res.ticket;
        var when = t && t.checkedIn ? new Date(new Date(t.checkedIn).getTime() + 6 * 3600000).toISOString().slice(0, 16) : "";
        document.getElementById("result").outerHTML = '<div id="result" class="res ' + cls + '"><div class="rb">' + icon(ic) + "</div><h2>" + title + "</h2><p>" + (t ? "<b style=\"color:var(--ink)\">" + esc(t.holder) + "</b> · " + esc(t.tierName) + "<br>" + (res.result === "already" ? "First scanned at " + esc(U.fmtTime(when)) : esc(t.id)) : esc(res.message || "")) + (res.result === "unpaid" || res.result === "wrong_event" || res.result === "void" ? "<br>" + esc(res.message || "") : "") + "</p></div>";
        beep(cls === "ok");
        flash(cls, ic, title, t ? esc(t.holder) : "", t ? esc(t.tierName) + " · " + esc(t.id) : "", res.result === "already" ? "First scanned at " + esc(U.fmtTime(when)) : res.result === "unpaid" || res.result === "wrong_event" || res.result === "void" || !t ? esc(res.message || "") : "");
        if (res.result === "ok") done++; if (res.result === "undone") done = Math.max(0, done - 1); gauge();
        recent.unshift({ cls: cls, title: title, t: t, code: res.code }); recent = recent.slice(0, 8);
        document.getElementById("recent").innerHTML = recent.map(function (x) { return '<div class="li" style="padding:9px 4px"><span class="pill ' + x.cls + '">' + x.title + "</span><div style=\"min-width:0\"><b style=\"font-size:14px\">" + esc(x.t ? x.t.holder : x.code || "") + '</b></div><small class="mono" style="margin-left:auto">' + esc(x.t ? x.t.id : "") + "</small></div>"; }).join("");
      }
      /* a full-screen result the gate staff cannot miss: green = let in, amber = already used, red = stop */
      var ovT = 0;
      function flash(cls, ic, title, who, sub, note) {
        var o = document.getElementById("scanov"), cam = document.getElementById("cam");
        if (!o) { o = document.createElement("div"); o.id = "scanov"; document.body.appendChild(o); o.addEventListener("click", hide); }
        o.className = "scanov " + cls;
        o.innerHTML = '<div class="so-in"><div class="so-ic">' + icon(ic) + "</div><h2>" + title + "</h2>" + (who ? '<div class="so-who">' + who + "</div>" : "") + (sub ? '<div class="so-sub">' + sub + "</div>" : "") + (note ? '<div class="so-note">' + note + '</div>' : "") + '<small>Tap to scan the next one</small></div>';
        o.setAttribute("role", "alert"); o.hidden = false; void o.offsetWidth; o.classList.add("on");
        if (cam) { cam.classList.remove("ok", "warn", "bad"); cam.classList.add(cls); }
        busy = true; clearTimeout(ovT); ovT = setTimeout(hide, cls === "ok" ? 2200 : 3800);
      }
      function hide() {
        clearTimeout(ovT); var o = document.getElementById("scanov"), cam = document.getElementById("cam");
        if (o) { o.classList.remove("on"); o.hidden = true; }
        if (cam) cam.classList.remove("ok", "warn", "bad");
        busy = false;
      }
      function submit(code) {
        code = String(code || "").trim(); if (!code || busy) return; busy = true;
        GP.api("checkin", { code: code, event: ev.id }).then(function (res) {
          if (!res.ok) { flash("bad", "x", "Could not check in", "", "", esc(res.error || "Try again.")); return; }
          res.code = code; show(res);
        }).catch(function () { flash("bad", "x", "No connection", "", "", "Check the internet and scan again."); });
      }
      GP.forms.manual = function () { var i = document.getElementById("mcode"); submit(i.value); i.value = ""; i.focus(); };
      function tick() {
        raf = requestAnimationFrame(function () {
          if (!video || video.readyState < 2) { tick(); return; }
          var go = function (txt) { var now = Date.now(); if (txt && (txt !== last || now - lastAt > 8000)) { last = txt; lastAt = now; submit(txt); } setTimeout(tick, 160); };
          if (det) det.detect(video).then(function (c) { go(c[0] && c[0].rawValue); }).catch(function () { go(""); });
          else if (root.jsQR) { cv.width = video.videoWidth; cv.height = video.videoHeight; cx.drawImage(video, 0, 0); var im = cx.getImageData(0, 0, cv.width, cv.height), q = root.jsQR(im.data, im.width, im.height); go(q && q.data); }
          else tick();
        });
      }
      GP.acts.camStart = function (el) {
        GP.btnBusy(el, true, "Starting");
        var need = det || root.jsQR ? Promise.resolve() : new Promise(function (res, rej) { var s = document.createElement("script"); s.src = "/gatepass/jsqr.js?v=1"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
        need.then(function () { return navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }).then(function (st) {
          stream = st; video = document.createElement("video"); video.setAttribute("playsinline", ""); video.muted = true; video.srcObject = st; cv = document.createElement("canvas"); cx = cv.getContext("2d", { willReadFrequently: true });
          document.getElementById("cam").innerHTML = ""; document.getElementById("cam").appendChild(video); document.getElementById("cam").insertAdjacentHTML("beforeend", '<div class="frame"></div>'); video.play(); tick();
        }).catch(function () { GP.btnBusy(el, false); GP.toast("Camera not available. Allow camera access, or type the code instead.", "bad"); });
      };
      GP.cleanup = function () { clearTimeout(ovT); var o = document.getElementById("scanov"); if (o) o.remove(); cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); };
    });
  });
  route(/^\/dash\/scan\/?$/, function (ok) {
    loadingPage();
    return GP.api("my_events").then(function (r) {
      if (!ok() || !r.ok) return;
      var list = r.events.filter(function (x) { return x.event.status === "published"; });
      dash(head("Check-in", "Choose the event you are working at the gate.") + GP.installCard() + (list.length ? '<div class="list">' + list.map(function (x) { var e = x.event; return '<a class="li panel" style="padding:16px;margin-bottom:10px" href="#/dash/e/' + esc(e.id) + '/scan">' + th(e) + '<div style="min-width:0"><b>' + esc(e.title) + "</b><small>" + esc(GP.shortDate(e.start)) + " · " + x.stats.checked + "/" + x.stats.sold + ' checked in</small></div><div class="am">' + icon("scan").replace("<svg", '<svg style="width:24px;height:24px" ') + "</div></a>"; }).join("") + "</div>" : '<div class="empty"><h3>No published events</h3><p>Publish an event to start checking guests in.</p></div>'), "Check-in");
    });
  });

  /* ---------- account ---------- */
  route(/^\/dash\/account\/?$/, function () {
    var u = GP.user;
    dash(head("Account", "Your organizer profile.") + '<div class="panel" style="max-width:560px"><form data-form="profile" style="display:grid;gap:16px"><div class="field"><span>Your name</span><input type="text" name="name" value="' + esc(u.name) + '" maxlength="80"></div><div class="field"><span>Organization or brand</span><input type="text" name="org" value="' + esc(u.org) + '" maxlength="80"></div><div class="field"><span>Email <small>(cannot be changed)</small></span><input type="email" value="' + esc(u.email) + '" disabled></div><div class="field"><span>New password <small>(leave empty to keep it)</small></span><input type="password" name="password" autocomplete="new-password" minlength="8"></div><div id="pmsg" class="err"></div><div class="acts"><button class="btn btn-primary" type="submit">Save</button><button class="btn btn-ghost" type="button" data-act="logout">' + icon("logout") + "Log out</button></div></form></div>" + (GP.DEMO ? '<div class="note" style="max-width:560px;margin-top:18px">Demo mode: your data lives only in this browser. When the real server is connected, it is saved in your Google Sheet.</div>' : ""), "Account");
    GP.forms.profile = function (f) { var d = GP.formData(f), b = f.querySelector("button[type=submit]"); GP.btnBusy(b, true); GP.api("profile", d).then(function (r) { GP.btnBusy(b, false); if (!r.ok) { document.getElementById("pmsg").textContent = r.error; return; } GP.user = r.user; GP.toast("Saved", "ok"); f.password.value = ""; }); };
  });

  GP.start();
})(self);
