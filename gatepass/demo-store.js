/* Gatepass demo mode: the same engine (core.js) running in the browser on top of localStorage, with no server.
   Used while no Apps Script endpoint is set. Data stays on this device. The "server" side of e-mail is a Demo inbox. */
(function (root) {
  "use strict";
  var P = "gp-demo-", G = root.Gatepass, QR = root.QR, tables = Object.keys(G.SCHEMA);

  function read(t) { try { return JSON.parse(localStorage.getItem(P + t)) || {}; } catch (e) { return {}; } }
  function write(t, m) { localStorage.setItem(P + t, JSON.stringify(m)); }
  var store = {
    all: function (t) { var m = read(t); return Object.keys(m).map(function (k) { return m[k]; }); },
    get: function (t, id) { return read(t)[id] || null; },
    put: function (t, o) { var m = read(t); m[o.id] = JSON.parse(JSON.stringify(o)); write(t, m); },
    del: function (t, id) { var m = read(t); delete m[id]; write(t, m); }
  };
  var A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  function rand(n) { var b = new Uint8Array(n), s = ""; crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += A.charAt(b[i] % 32); return s; }
  function h53(str, seed) {   // cyrb53: fine for a demo, NOT a password hash. The real server hashes with SHA-256.
    var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
  }
  var secret = localStorage.getItem(P + "secret"); if (!secret) { secret = rand(24); localStorage.setItem(P + "secret", secret); }

  function inbox() { try { return JSON.parse(localStorage.getItem(P + "mails")) || []; } catch (e) { return []; } }
  var env = {
    store: store, base: location.origin + location.pathname, demo: true, admin: "admin@gatepass.app",
    now: function () { return Date.now(); },
    rand: rand, hash: function (s) { return h53(s, 1) + h53(s, 7); }, sign: function (s) { return h53(s + secret, 3) + h53(s + secret, 9); },
    lock: function (fn) { return fn(); },
    mail: function (to, subject, html) {
      var m = inbox(); m.unshift({ to: to, subject: subject, html: html, at: new Date().toISOString() });
      localStorage.setItem(P + "mails", JSON.stringify(m.slice(0, 25)));
      root.dispatchEvent(new CustomEvent("gp-mail"));
    },
    qr: function (code, grey) { return QR.table(code, { cell: 3, margin: 1, fg: grey ? "#8b8b95" : "#000000" }); }
  };
  var engine = G.make(env);

  /* sample organizer and events, relative to today, so the demo is never empty */
  function seed() {
    if (store.all("users").length || localStorage.getItem(P + "seeded")) return;
    localStorage.setItem(P + "seeded", "1");
    var r = engine.handle({ action: "signup", name: "Demo Organizer", org: "Nightfall Collective", email: "demo@gatepass.app", password: "Gate#Pass2026" });
    if (!r.ok) return;
    var du = store.all("users")[0]; du.verified = "1"; du.status = "approved"; du.otp = ""; store.put("users", du);   // the demo organizer is already verified
    localStorage.removeItem(P + "mails");
    r = engine.handle({ action: "login", email: "demo@gatepass.app", password: "Gate#Pass2026" });
    if (!r.ok) return;
    var d = new Date(Date.now() + 6 * 3600000);
    function day(n, h, m) { var x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n, h, m || 0)); return x.toISOString().slice(0, 16); }
    var pay = { methods: [{ label: "bKash", detail: "01700-000000 (Personal)\nUse your order ID as reference" }, { label: "Nagad", detail: "01800-000000 (Personal)" }, { label: "Bank transfer", detail: "A/C 1234567890, Example Bank, Gulshan branch" }], note: "Seats are held for 24 hours. Your tickets turn active once we confirm the payment.", holdHours: 24 };
    var events = [
      { title: "Winter Wave Live", category: "Concert", start: day(9, 18), end: day(9, 23), venue: "Hatirjheel Amphitheater", city: "Dhaka", palette: 0, summary: "Eight bands, one open-air night by the lake.", description: "Eight bands, three stages, one night by the lake.\n\nGates open at 5 PM. Food stalls, a merch corner and a chill-out zone are inside. Bring a jacket, it gets cold after sunset.\n\nNo outside food. Re-entry is allowed with your wristband.", tiers: [{ name: "General", price: 800, qty: 400, max: 6, desc: "Standing, all stages" }, { name: "VIP", price: 2500, qty: 80, max: 4, desc: "Front zone, lounge and a free drink" }, { name: "Student", price: 500, qty: 100, max: 2, desc: "Show a valid student ID at the gate" }], promos: [{ code: "WAVE10", type: "pct", value: 10, limit: 0 }] },
      { title: "Build in Public: Product Meetup", category: "Meetup", start: day(4, 17, 30), end: day(4, 20), venue: "Dhaka Startup Hub, Level 5", city: "Dhaka", palette: 1, summary: "Founders show what they shipped this month. Free entry.", description: "Five-minute demos from local founders, then open networking.\n\nSeats are free but limited, so register to get your ticket.", tiers: [{ name: "Free entry", price: 0, qty: 120, max: 2, desc: "Pizza and tea included" }], promos: [] },
      { title: "Stand-up Night: The Dhaka Roast", category: "Stand-up", start: day(14, 20), end: day(14, 22), venue: "Rooftop Theatre, Banani", city: "Dhaka", palette: 4, summary: "Six comics, one rooftop, zero mercy.", description: "An evening of observational comedy from Dhaka's sharpest comics.\n\n16+ only. Doors open at 7:30 PM.", tiers: [{ name: "Standard", price: 600, qty: 150, max: 6, desc: "Open seating" }, { name: "Front row", price: 1200, qty: 24, max: 4, desc: "First three rows" }], promos: [] },
      { title: "Design Systems Workshop", category: "Workshop", start: day(21, 10), end: day(21, 16), venue: "Co-working Space, Dhanmondi", city: "Dhaka", palette: 3, summary: "A hands-on full-day workshop. Laptop required.", description: "Build a small design system from scratch: tokens, components, documentation and handoff.\n\nLunch and a certificate are included.", tiers: [{ name: "Early bird", price: 1500, qty: 20, max: 2, desc: "First 20 seats" }, { name: "Regular", price: 2500, qty: 30, max: 3, desc: "" }], promos: [] },
      { title: "Hatirjheel Half Marathon", category: "Sports", start: day(30, 5, 30), end: day(30, 10), venue: "Hatirjheel Lakeside", city: "Dhaka", palette: 5, summary: "21 km, 10 km and a 5 km fun run around the lake.", description: "Chip timing, medals for all finishers and a finisher's T-shirt.\n\nPick up your bib the day before.", tiers: [{ name: "5 km fun run", price: 400, qty: 500, max: 5, desc: "" }, { name: "10 km", price: 700, qty: 400, max: 4, desc: "" }, { name: "21 km half marathon", price: 1000, qty: 250, max: 2, desc: "" }], promos: [] }
    ];
    events.forEach(function (e, i) {
      e.pay = pay; e.contact = "demo@gatepass.app"; e.venue = e.venue;
      var s = engine.handle({ action: "event_save", token: r.token, event: e });
      if (s.ok && i !== 3) engine.handle({ action: "event_status", token: r.token, id: s.id, status: "published" });
      if (s.ok && i === 3) engine.handle({ action: "event_status", token: r.token, id: s.id, status: "published" });
    });
    // a few orders so the dashboard has something to show
    var list = engine.handle({ action: "events" }).events, names = ["Nadia Karim", "Tanvir Hasan", "Sadia Rahman", "Imran Hossain", "Farhana Akter", "Mehedi Hasan", "Lamia Islam"];
    list.forEach(function (ev, k) {
      for (var n = 0; n < 4 + k; n++) {
        var t = ev.tiers[n % ev.tiers.length], nm = names[(n + k) % names.length];
        var o = engine.handle({ action: "order", event: ev.id, name: nm, email: nm.split(" ")[0].toLowerCase() + n + "@example.com", phone: "0171100" + (1000 + n * 7 + k), items: [{ tier: t.id, qty: 1 + (n % 2) }], method: t.price ? "bKash" : "" });
        if (o.ok && o.order.status === "pending" && n % 3 !== 0) engine.handle({ action: "order_action", token: r.token, id: o.order.id, do: "confirm" });
      }
    });
    store.all("orders").forEach(function (o, i) {   // spread the orders over the last two weeks, so the charts have a shape
      var at = new Date(Date.now() - ((i * 5) % 13) * 86400000 - (i % 7) * 3600000).toISOString();
      o.created = at; if (o.paidAt) o.paidAt = at; store.put("orders", o);
    });
  }
  seed();

  root.GatepassDemo = {
    call: function (d) { return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(engine.handle(d)))); }, 120); }); },
    inbox: inbox,
    clearInbox: function () { localStorage.removeItem(P + "mails"); root.dispatchEvent(new CustomEvent("gp-mail")); },
    reset: function () { tables.forEach(function (t) { localStorage.removeItem(P + t); }); localStorage.removeItem(P + "seeded"); localStorage.removeItem(P + "mails"); sessionStorage.clear(); localStorage.removeItem("gp-token"); }
  };
})(self);
