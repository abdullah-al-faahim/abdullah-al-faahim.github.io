/* Gatepass core: every rule of the ticketing system (accounts, events, orders, tickets, check-in, e-mails) in one file.
   The SAME file runs in two places, so the demo and the real thing behave alike:
     - in the browser, on top of localStorage (demo mode, no server), and
     - in Google Apps Script, on top of a Google Sheet (the real system, see tools/apps-script/Gatepass.gs).
   Gatepass.make(env).handle(request) -> response. `env` supplies the storage and the few things only a host can do. */
(function (root) {
  "use strict";

  var CATS = ["Concert", "Music", "Festival", "Conference", "Workshop", "Seminar", "Sports", "Stand-up", "Theatre & Film", "Exhibition", "Party", "Fundraiser", "Competition", "Meetup", "Other"];
  var SCHEMA = {
    users: { cols: ["id", "email", "name", "org", "salt", "hash", "created", "verified", "otp", "otpExp", "otpTries", "status", "reviewed"], json: [] },
    events: { cols: ["id", "owner", "status", "title", "category", "start", "end", "venue", "city", "mapUrl", "cover", "palette", "summary", "description", "contact", "tiers", "promos", "pay", "created", "updated"], json: ["tiers", "promos", "pay"], num: ["palette"] },
    orders: { cols: ["id", "key", "event", "name", "email", "phone", "items", "holders", "subtotal", "discount", "total", "promo", "method", "ref", "status", "source", "note", "created", "paidAt", "expires"], json: ["items", "holders"], num: ["subtotal", "discount", "total"] },
    tickets: { cols: ["id", "order", "event", "tier", "tierName", "holder", "checkedIn"], json: [] }
  };
  var DT = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/, EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var PAL = [["#ff5c39", "#ff2e93"], ["#7c5cff", "#2ee6d6"], ["#ffb800", "#ff5c39"], ["#00c2a8", "#3b82f6"], ["#ff2e93", "#7c5cff"], ["#22c55e", "#facc15"], ["#06b6d4", "#8b5cf6"], ["#f43f5e", "#fb923c"]];

  /* ---------- small helpers (also used by the pages) ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function money(n) { n = Math.round(Number(n) || 0); return "৳" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function parts(s) { var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s || ""); return m ? { y: +m[1], mo: +m[2], d: +m[3], h: +m[4], mi: +m[5] } : null; }
  function time12(p) { var h = p.h % 12 || 12; return h + ":" + (p.mi < 10 ? "0" : "") + p.mi + " " + (p.h < 12 ? "AM" : "PM"); }
  function dow(p) { return DAY[new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay()]; }
  function fmtDate(s) { var p = parts(s); return p ? dow(p) + ", " + p.d + " " + MON[p.mo - 1] + " " + p.y : ""; }
  function fmtTime(s) { var p = parts(s); return p ? time12(p) : ""; }
  function addH(s, h) { var p = parts(s); if (!p) return s; var d = new Date(Date.UTC(p.y, p.mo - 1, p.d, p.h + h, p.mi)); return d.toISOString().slice(0, 16); }
  function evEnd(ev) { return ev.end || addH(ev.start, 4); }
  function range(ev) {
    var a = parts(ev.start), b = parts(ev.end);
    if (!a) return "";
    if (!b || (a.y === b.y && a.mo === b.mo && a.d === b.d)) return fmtDate(ev.start) + " · " + time12(a) + (b ? " to " + time12(b) : "");
    return fmtDate(ev.start) + " " + time12(a) + " to " + fmtDate(ev.end) + " " + time12(b);
  }
  function gcal(ev) {
    var f = function (s) { return s.replace(/[-:]/g, "") + "00"; };
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(ev.title) + "&dates=" + f(ev.start) + "/" + f(evEnd(ev)) +
      "&ctz=Asia%2FDhaka&location=" + encodeURIComponent([ev.venue, ev.city].filter(Boolean).join(", ")) + "&details=" + encodeURIComponent(ev.summary || "");
  }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "event"; }

  /* ---------- the ticket e-mail: laid out like a printed ticket ---------- */
  var INK = "#111118", PAPER = "#1b1147", BG = "#e9e6df", CMUT = "#b9b2d9";   // the ticket itself is dark with light text, so mail apps in dark mode leave it alone
  function ticketMail(o) {
    // o: {mode:'pending'|'confirmed'|'cancelled', order, event, tickets, base, ticketUrl, qr(text)->html}
    var ev = o.event, od = o.order, pal = PAL[(ev.palette || 0) % PAL.length], pending = o.mode === "pending", dead = o.mode === "cancelled";
    var where = [ev.venue, ev.city].filter(Boolean).join(", ");
    var c1 = pal[0];
    var out = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.gp-bg{background:#0b0524!important}.gp-tx{color:#e9e6f7!important}.gp-ink{color:#ffffff!important}.gp-nt{background:#0b0524!important}.gp-btn{background:#8f7eff!important;color:#0b0524!important}.gp-ghost{color:#ffffff!important;border-color:#8f7eff!important}}</style></head><body class="gp-bg" style="margin:0;padding:0;background:' + BG + ';">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="gp-bg" bgcolor="' + BG + '" style="background:' + BG + ';"><tr><td align="center" class="gp-tx" style="padding:26px 12px;font-family:Helvetica,Arial,sans-serif;color:' + INK + ';">' +
      '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">' +
      '<tr><td style="padding:0 6px 14px;font-size:13px;color:#6b6a66;letter-spacing:.02em;"><b class="gp-ink" style="color:' + INK + ';font-size:15px;letter-spacing:-.01em;">Gatepass</b> &nbsp;·&nbsp; ' +
      (dead ? "Your order was cancelled" : pending ? "Your tickets are reserved" : "You are in. Here are your tickets") + "</td></tr>";

    if (dead) {
      out += '<tr><td style="background:' + PAPER + ';border-radius:16px;padding:26px 24px;font-size:15px;line-height:1.6;color:#ffffff;">Order <b>' + esc(od.id) + '</b> for <b>' + esc(ev.title) + '</b> was cancelled, so its tickets no longer work. If you think this is a mistake, reply to the organizer' + (ev.contact ? " at <b>" + esc(ev.contact) + "</b>" : "") + ".</td></tr>";
    } else {
      out += '<tr><td style="padding:0 0 18px;font-size:15px;line-height:1.6;color:#2b2a27;" class="gp-tx">Hi ' + esc(od.name.split(" ")[0]) + ", " + (pending
        ? "your seats for <b>" + esc(ev.title) + "</b> are held for you. They become valid as soon as your payment is confirmed. Follow the steps under the ticket."
        : "your " + (o.tickets.length > 1 ? o.tickets.length + " tickets" : "ticket") + " for <b>" + esc(ev.title) + "</b> " + (o.tickets.length > 1 ? "are" : "is") + " ready. Show the code at the gate, on your phone or printed.") + "</td></tr>";

      o.tickets.forEach(function (t) {
        out += ticketCard(o, t, pal, pending, where);
        out += '<tr><td height="16" style="font-size:0;line-height:0;">&nbsp;</td></tr>';
      });

      if (pending) out += payGuide(o);
      out += '<tr><td align="center" style="padding:6px 0 4px;">' +
        '<a class="gp-btn" href="' + esc(o.ticketUrl) + '" style="display:inline-block;background:' + INK + ';color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:999px;">' + (pending ? "Open my order and add payment details" : "Open my tickets online") + "</a>" +
        '&nbsp;&nbsp;<a class="gp-ghost" href="' + esc(gcal(ev)) + '" style="display:inline-block;color:' + INK + ';text-decoration:none;font-weight:700;font-size:14px;padding:13px 20px;border-radius:999px;border:2px solid ' + INK + ';">Add to calendar</a></td></tr>';
    }
    out += '<tr><td style="padding:22px 6px 0;font-size:12px;line-height:1.6;color:#8a8984;text-align:center;">Order ' + esc(od.id) + " · " + esc(od.email) + (ev.contact && !dead ? "<br>Questions about the event? Write to the organizer: " + esc(ev.contact) : "") +
      "<br>Sent by Gatepass, the ticket desk for events.</td></tr></table></td></tr></table></body></html>";
    return out;
  }

  function ticketCard(o, t, pal, pending, where) {
    var ev = o.event, c1 = pal[0], c2 = pal[1], p = parts(ev.start);
    var notch = function (side) {
      return '<td class="gp-nt" width="14" height="22" style="width:14px;height:22px;font-size:0;line-height:0;background:' + BG + ";border-radius:" + (side === "l" ? "0 14px 14px 0" : "14px 0 0 14px") + ';">&nbsp;</td>';
    };
    var s = '<tr><td style="border-radius:18px;overflow:hidden;background:' + PAPER + ';color:#ffffff;box-shadow:0 2px 0 rgba(0,0,0,.06);">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">' +
      // colour band
      '<tr><td height="8" bgcolor="' + c1 + '" style="height:8px;font-size:0;line-height:0;background:' + c1 + ";background-image:linear-gradient(90deg," + c1 + "," + c2 + ');">&nbsp;</td></tr>' +
      // main part
      '<tr><td style="padding:22px 24px 8px;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
      '<td valign="top" style="font-size:11px;font-weight:700;letter-spacing:.16em;color:#c9bdff;text-transform:uppercase;">' + esc(ev.category || "Event") + (pending ? " · reserved" : " · admit one") + "</td>" +
      '<td align="right" valign="top" style="font-size:11px;font-weight:700;letter-spacing:.12em;color:' + CMUT + ';">' + esc(t.id) + "</td></tr></table>" +
      '<div style="font-size:27px;line-height:1.12;font-weight:800;letter-spacing:-.025em;margin:10px 0 14px;color:#ffffff;">' + esc(ev.title) + "</div>" +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size:14px;line-height:1.5;color:#ffffff;">' +
      '<tr><td style="padding:0 14px 8px 0;color:#b9b2d9;font-size:11px;letter-spacing:.12em;text-transform:uppercase;" valign="top">Date</td><td style="padding:0 0 8px;font-weight:700;">' + esc(range(ev)) + "</td></tr>" +
      '<tr><td style="padding:0 14px 8px 0;color:#b9b2d9;font-size:11px;letter-spacing:.12em;text-transform:uppercase;" valign="top">Venue</td><td style="padding:0 0 8px;font-weight:700;">' + esc(where) + "</td></tr>" +
      '<tr><td style="padding:0 14px 8px 0;color:#b9b2d9;font-size:11px;letter-spacing:.12em;text-transform:uppercase;" valign="top">Ticket</td><td style="padding:0 0 8px;font-weight:700;">' + esc(t.tierName) + (t.price ? " · " + money(t.price) : " · Free") + "</td></tr>" +
      '<tr><td style="padding:0 14px 8px 0;color:#b9b2d9;font-size:11px;letter-spacing:.12em;text-transform:uppercase;" valign="top">Holder</td><td style="padding:0 0 8px;font-weight:700;">' + esc(t.holder) + "</td></tr></table></td></tr>" +
      // perforation with notches
      '<tr><td style="padding:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' + notch("l") +
      '<td height="22" style="height:22px;font-size:0;line-height:0;background:' + PAPER + ';"><div style="border-top:2px dashed #3f3380;height:0;font-size:0;line-height:0;">&nbsp;</div></td>' + notch("r") + "</tr></table></td></tr>" +
      // stub with the code
      '<tr><td style="padding:12px 24px 22px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
      '<td valign="middle" style="padding-right:14px;">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:.14em;color:#b9b2d9;text-transform:uppercase;">' + (pending ? "Status" : "Entry code") + "</div>" +
      (pending
        ? '<div style="font-size:18px;font-weight:800;color:#fbbf24;margin:4px 0 6px;">Awaiting payment</div><div style="font-size:12px;line-height:1.5;color:#b9b2d9;">This code does not open the gate until the organizer confirms your payment.</div>'
        : '<div style="font-size:22px;font-weight:800;letter-spacing:.06em;font-family:Courier New,monospace;margin:4px 0 6px;color:#ffffff;">' + esc(t.id) + '</div><div style="font-size:12px;line-height:1.5;color:#b9b2d9;">Doors open for scanning at ' + esc(fmtTime(ev.start)) + ". One scan per ticket.</div>") +
      '</td><td width="140" align="center" valign="middle" style="width:140px;"><div style="background:#ffffff;background-image:linear-gradient(#ffffff,#ffffff);padding:6px;border-radius:10px;border:1px solid #e4e0d6;display:inline-block;' + (pending ? "opacity:.45;" : "") + '">' + o.qr(t.id, pending) + "</div></td>" +
      "</tr></table></td></tr>" +
      '<tr><td height="8" bgcolor="' + c2 + '" style="height:8px;font-size:0;line-height:0;background:' + c2 + ";background-image:linear-gradient(90deg," + c1 + "," + c2 + ');">&nbsp;</td></tr></table></td></tr>';
    return s;
  }

  function payGuide(o) {
    var ev = o.event, od = o.order, pay = ev.pay || {}, m = (pay.methods || []).filter(function (x) { return !od.method || x.label === od.method; });
    if (!m.length) m = pay.methods || [];
    var steps = [
      "Send <b>" + money(od.total) + "</b> using one of the methods below.",
      "Write <b>" + esc(od.id) + "</b> as the reference or note, so the organizer can match your payment.",
      "Open your order (the button below) and paste the <b>transaction ID</b>. This speeds up approval.",
      "The organizer confirms the payment, and you get a second e-mail with your active tickets."
    ];
    var h = '<tr><td style="background:' + PAPER + ';border-radius:16px;padding:22px 24px;">' +
      '<div style="font-size:11px;font-weight:700;letter-spacing:.16em;color:#fbbf24;text-transform:uppercase;">How to pay</div>' +
      '<div style="font-size:30px;font-weight:800;letter-spacing:-.03em;margin:6px 0 2px;color:#ffffff;">' + money(od.total) + '</div>' +
      '<div style="font-size:13px;color:#b9b2d9;margin-bottom:14px;">Your seats are held until <b>' + esc(o.holdUntil || "") + "</b>. After that they are released to other people.</div>";
    steps.forEach(function (s, i) {
      h += '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 9px;"><tr><td width="26" valign="top"><div style="width:22px;height:22px;line-height:22px;border-radius:50%;background:#6b4aff;color:#ffffff;text-align:center;font-size:12px;font-weight:700;">' + (i + 1) + '</div></td><td style="font-size:14px;line-height:1.5;color:#ffffff;padding-top:1px;">' + s + "</td></tr></table>";
    });
    h += '<div style="margin-top:12px;">';
    m.forEach(function (x) {
      h += '<div style="border:1px solid #3f3380;border-radius:12px;padding:12px 14px;margin:0 0 8px;background:#2a1f66;"><div style="font-size:13px;font-weight:700;color:#b9b2d9;">' + esc(x.label) + '</div><div style="font-size:15px;font-weight:700;margin-top:3px;white-space:pre-line;color:#ffffff;">' + esc(x.detail) + "</div></div>";
    });
    h += "</div>" + (pay.note ? '<div style="font-size:13px;line-height:1.55;color:#b9b2d9;margin-top:6px;">' + esc(pay.note) + "</div>" : "") + "</td></tr>";
    return '<tr><td height="4" style="font-size:0;line-height:0;">&nbsp;</td></tr>' + h + '<tr><td height="18" style="font-size:0;line-height:0;">&nbsp;</td></tr>';
  }

  /* ---------- the engine ---------- */
  function make(env) {
    var S = env.store, BASE = env.base || "https://abdullahalfahim.bd/gatepass/";

    function fail(msg, code) { return { ok: false, error: msg, code: code || "error" }; }
    function str(v, max) { return String(v == null ? "" : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max); }
    function int(v, lo, hi, dflt) { var n = Math.floor(Number(v)); if (!isFinite(n)) return dflt; return Math.max(lo, Math.min(hi, n)); }
    function url(v, max) { v = str(v, max || 500); return /^https:\/\/[^\s]+$/.test(v) ? v : ""; }
    function isoNow() { return new Date(env.now()).toISOString(); }
    function localNow() { return new Date(env.now() + 6 * 3600000).toISOString().slice(0, 16); }   // Dhaka time (UTC+6)
    function ticketUrl(od) { return BASE + "#/t/" + od.id + "/" + od.key; }
    function safeMail(to, subject, html, text) { try { if (env.mail) env.mail(to, subject, html, text || ""); return true; } catch (e) { return false; } }

    /* --- state of an event --- */
    function phase(ev) { var n = localNow(); return n >= evEnd(ev) ? "ended" : n >= ev.start ? "live" : "upcoming"; }
    function isActive(od) { return od.status === "confirmed" || (od.status === "pending" && od.expires > isoNow()); }
    function ordersOf(eid) { return S.all("orders").filter(function (o) { return o.event === eid; }); }
    function soldMap(eid, orders) {
      var m = {};
      (orders || ordersOf(eid)).forEach(function (o) { if (isActive(o)) (o.items || []).forEach(function (it) { m[it.tier] = (m[it.tier] || 0) + it.qty; }); });
      return m;
    }
    function tierState(t, left) {
      var n = localNow();
      if (t.hidden) return "hidden";
      if (t.salesStart && n < t.salesStart) return "soon";
      if (t.salesEnd && n > t.salesEnd) return "closed";
      return left <= 0 ? "soldout" : "ok";
    }
    function publicTiers(ev, sold) {
      return (ev.tiers || []).filter(function (t) { return !t.hidden; }).map(function (t) {
        var left = Math.max(0, t.qty - (sold[t.id] || 0));
        return { id: t.id, name: t.name, price: t.price, desc: t.desc, max: Math.min(t.max, left || t.max), left: left, low: left > 0 && left <= Math.max(3, Math.ceil(t.qty * 0.1)), state: tierState(t, left), salesStart: t.salesStart || "", salesEnd: t.salesEnd || "" };
      });
    }
    function publicEvent(ev, sold) {
      sold = sold || soldMap(ev.id);
      var tiers = publicTiers(ev, sold), prices = tiers.filter(function (t) { return t.state !== "closed"; }).map(function (t) { return t.price; });
      var left = tiers.reduce(function (a, t) { return a + t.left; }, 0);
      return {
        id: ev.id, title: ev.title, category: ev.category, start: ev.start, end: ev.end, venue: ev.venue, city: ev.city, mapUrl: ev.mapUrl, cover: ev.cover, palette: ev.palette,
        summary: ev.summary, description: ev.description, contact: ev.contact, organizer: ownerName(ev.owner), tiers: tiers, phase: phase(ev), status: ev.status,
        from: prices.length ? Math.min.apply(null, prices) : 0, left: left, soldOut: tiers.length > 0 && left <= 0, methods: ((ev.pay || {}).methods || []).map(function (m) { return m.label; }), hasPromo: !!(ev.promos || []).length, holdHours: (ev.pay || {}).holdHours || 24
      };
    }
    function ownerName(uid) { var u = S.get("users", uid); return u ? (u.org || u.name) : "Organizer"; }

    /* --- accounts --- */
    function token(u) { var exp = env.now() + 14 * 86400000; return u.id + "." + exp + "." + env.sign(u.id + "." + exp); }
    function auth(d) {
      var p = String(d.token || "").split(".");
      if (p.length !== 3 || Number(p[1]) < env.now() || env.sign(p[0] + "." + p[1]) !== p[2]) return null;
      var u = S.get("users", p[0]) || null;
      return u && isVerified(u) ? u : null;
    }
    /* Accounts made before verification existed (field missing, only possible in old demo data) count as verified and approved. */
    function isVerified(u) { return u.verified === undefined || u.verified === "1"; }
    function isApproved(u) { return u.status === undefined || u.status === "approved"; }
    function userOut(u) { return { id: u.id, name: u.name, org: u.org, email: u.email, verified: isVerified(u), status: u.status === undefined ? "approved" : (u.status || "pending"), approved: isApproved(u) }; }
    var PENDING_MSG = "Your organizer account is waiting for verification by the Gatepass team. You can launch events as soon as it is approved.";
    function pwdProblem(pass, email) {
      if (pass.length < 10) return "Use a password of at least 10 characters.";
      if (!/[a-z]/.test(pass) || !/[A-Z]/.test(pass)) return "Mix upper and lower case letters in your password.";
      if (!/\d/.test(pass)) return "Add at least one number to your password.";
      if (!/[^A-Za-z0-9]/.test(pass)) return "Add at least one symbol to your password, like ! or #.";
      var local = String(email || "").split("@")[0].toLowerCase();
      if (local.length >= 4 && pass.toLowerCase().indexOf(local) >= 0) return "Your password should not contain your email name.";
      if (/^(.)\1+$/.test(pass) || /password|12345678|qwerty/i.test(pass)) return "That password is too easy to guess. Pick another one.";
      return "";
    }
    function mailBox(title, inner) {
      return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.gp-bg{background:#0b0524!important}.gp-card{background:#1b1147!important;border-color:#3f3380!important}.gp-tx{color:#f1eeff!important}.gp-mut{color:#b9b2d9!important}}</style></head><body class="gp-bg gp-tx" style="margin:0;background:#e7effd;font-family:Segoe UI,Arial,sans-serif;color:#160a45"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="gp-bg" style="background:#e7effd;padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="gp-card gp-tx" style="max-width:520px;background:#ffffff;border:1px solid #cbd9f3;border-radius:18px;overflow:hidden"><tr><td style="background:#0b0524;padding:20px 28px;color:#ffffff;font-size:18px;letter-spacing:-.02em">gatepass</td></tr><tr><td style="padding:30px 28px 28px"><h1 style="margin:0 0 14px;font-size:22px;font-weight:500;letter-spacing:-.02em">' + esc(title) + '</h1>' + inner + '</td></tr></table><p class="gp-mut" style="color:#5d5878;font-size:12px;margin:16px 0 0">Gatepass, event tickets for Bangladesh.</p></td></tr></table></body></html>';
    }
    function btnLink(href, label, ghost) { return '<a href="' + esc(href) + '" style="display:inline-block;margin:6px 8px 0 0;padding:13px 24px;border-radius:999px;background:' + (ghost ? "#ffffff" : "#6b4aff") + ';color:' + (ghost ? "#160a45" : "#ffffff") + ';border:1px solid ' + (ghost ? "#cbd9f3" : "#6b4aff") + ';text-decoration:none;font-size:15px">' + esc(label) + '</a>'; }
    function otpCode() { var r = env.rand(6), o = ""; for (var i = 0; i < 6; i++) o += String(r.charCodeAt(i) % 10); return o; }
    function sendOtp(u) {
      var code = otpCode();
      u.otp = env.hash("otp:" + u.id + ":" + code); u.otpExp = String(env.now() + 10 * 60000); u.otpTries = "0";
      S.put("users", u);
      safeMail(u.email, "Your Gatepass code: " + code,
        mailBox("Verify your email", '<p style="margin:0 0 18px;line-height:1.6;color:#5d5878">Hi ' + esc(u.name.split(" ")[0]) + ', enter this code in Gatepass to confirm your email address.</p><p style="margin:0 0 18px;padding:18px;text-align:center;background:#f3f2ff;border-radius:14px;font:500 34px/1 Consolas,monospace;letter-spacing:.35em;color:#4d13ee">' + code + '</p><p style="margin:0;font-size:13px;line-height:1.6;color:#5d5878">The code works for 10 minutes. If you did not create a Gatepass account, you can ignore this email.</p>'),
        "Your Gatepass code is " + code + ". It works for 10 minutes.");
    }
    function reviewLink(u, decision) { return BASE + "#/review/" + u.id + "/" + env.sign("review:" + u.id) + "/" + decision; }
    function notifyAdmin(u) {
      if (!env.admin) return;
      safeMail(env.admin, "Gatepass: new organizer to verify, " + u.org,
        mailBox("New organizer to verify", '<p style="margin:0 0 14px;line-height:1.6;color:#5d5878">This person confirmed their email and wants to host events on Gatepass.</p><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 18px;font-size:14.5px;line-height:1.7"><tr><td style="color:#5d5878;width:110px">Name</td><td>' + esc(u.name) + '</td></tr><tr><td style="color:#5d5878">Organization</td><td>' + esc(u.org) + '</td></tr><tr><td style="color:#5d5878">Email</td><td>' + esc(u.email) + '</td></tr><tr><td style="color:#5d5878">Signed up</td><td>' + esc(String(u.created).slice(0, 16).replace("T", " ")) + ' UTC</td></tr></table>' + btnLink(reviewLink(u, "approve"), "Review and approve") + btnLink(reviewLink(u, "reject"), "Reject", true)),
        "New organizer to verify: " + u.name + " (" + u.org + ", " + u.email + "). Approve: " + reviewLink(u, "approve"));
    }
    function verifyEmail(d) {
      var email = str(d.email, 160).toLowerCase(), code = String(d.code || "").replace(/\D/g, "");
      if (limited("verify:" + email, 30)) return fail("Too many attempts. Please wait a while and try again.");
      return env.lock(function () {
        var u = S.all("users").filter(function (x) { return x.email === email; })[0];
        if (!u) return fail("That code is not right.", "otp");
        if (isVerified(u)) return fail("This email is already verified. Please log in.", "verified");
        if (!u.otp || Number(u.otpExp) < env.now()) return fail("That code has expired. Ask for a new one.", "otp");
        if (Number(u.otpTries) >= 5) return fail("Too many wrong codes. Ask for a new one.", "otp");
        if (env.hash("otp:" + u.id + ":" + code) !== u.otp) { u.otpTries = String(Number(u.otpTries || 0) + 1); S.put("users", u); return fail("That code is not right.", "otp"); }
        u.verified = "1"; u.otp = ""; u.otpExp = ""; u.otpTries = "0"; S.put("users", u);
        if (u.status === "pending") notifyAdmin(u);
        return { ok: true, token: token(u), user: userOut(u) };
      });
    }
    function resendOtp(d) {
      var email = str(d.email, 160).toLowerCase();
      if (limited("otp:" + email, 6)) return fail("Too many codes requested. Please wait a while and try again.");
      return env.lock(function () {
        var u = S.all("users").filter(function (x) { return x.email === email; })[0];
        if (u && !isVerified(u)) sendOtp(u);
        return { ok: true };
      });
    }
    function review(d) {   // the link in the admin's email: view, approve or reject an organizer
      var u = S.get("users", str(d.uid, 60));
      if (!u || env.sign("review:" + u.id) !== String(d.sig || "")) return fail("This review link is not valid.", "auth");
      var info = { name: u.name, org: u.org, email: u.email, verified: isVerified(u), status: u.status === undefined ? "approved" : (u.status || "pending") };
      if (d.decision === "approve" || d.decision === "reject") {
        if (!isVerified(u)) return fail("This organizer has not confirmed their email yet.");
        u.status = d.decision === "approve" ? "approved" : "rejected"; u.reviewed = isoNow(); S.put("users", u); info.status = u.status;
        if (u.status === "approved") safeMail(u.email, "Your Gatepass account is verified", mailBox("You are verified", '<p style="margin:0 0 18px;line-height:1.6;color:#5d5878">Good news, ' + esc(u.name.split(" ")[0]) + '. The Gatepass team verified your organizer account. You can launch your first event now.</p>' + btnLink(BASE + "#/dash/new", "Create your event")), "Your Gatepass account is verified. Create your first event: " + BASE + "#/dash/new");
        else safeMail(u.email, "About your Gatepass account", mailBox("We could not verify your account", '<p style="margin:0;line-height:1.6;color:#5d5878">Hi ' + esc(u.name.split(" ")[0]) + ', we were not able to verify your organizer account this time. Reply to this email if you think this is a mistake and tell us about your event.</p>'), "We could not verify your Gatepass organizer account. Reply to this email to tell us about your event.");
      }
      return { ok: true, info: info };
    }
    function limited(key, n) { return env.limit && !env.limit(key, n); }

    function signup(d) {
      if (d.hp) return { ok: true };
      var email = str(d.email, 160).toLowerCase(), name = str(d.name, 80), org = str(d.org, 80), pass = String(d.password || "");
      if (!name) return fail("Please enter your name.");
      if (!EMAIL.test(email)) return fail("Please enter a valid email.");
      var pw = pwdProblem(pass, email); if (pw) return fail(pw, "weak");
      if (limited("signup", 20)) return fail("Too many sign-ups right now. Please try again in an hour.");
      return env.lock(function () {
        var old = S.all("users").filter(function (u) { return u.email === email; })[0];
        if (old && isVerified(old)) return fail("An account with this email already exists. Log in instead.", "exists");
        var salt = env.rand(16), u = old || { id: "u_" + env.rand(10), email: email, created: isoNow() };   // an unverified sign-up can be redone
        u.name = name; u.org = org || name; u.salt = salt; u.hash = env.hash(salt + pass); u.verified = ""; u.status = "pending"; u.otp = ""; u.otpExp = ""; u.otpTries = "0"; u.reviewed = "";
        sendOtp(u);
        return { ok: true, verify: true, email: email };
      });
    }
    function login(d) {
      var email = str(d.email, 160).toLowerCase();
      if (limited("login:" + email, 12)) return fail("Too many attempts. Please wait a while and try again.");
      var u = S.all("users").filter(function (x) { return x.email === email; })[0];
      if (!u || env.hash(u.salt + String(d.password || "")) !== u.hash) return fail("Email or password is not right.", "login");
      if (!isVerified(u)) { if (!limited("otp:" + email, 6)) env.lock(function () { sendOtp(u); }); return { ok: false, code: "verify", verify: true, email: email, error: "Please verify your email first. We sent you a new code." }; }
      return { ok: true, token: token(u), user: userOut(u) };
    }
    function profile(u, d) {
      u.name = str(d.name, 80) || u.name; u.org = str(d.org, 80) || u.org;
      if (d.password) { var pw = pwdProblem(String(d.password), u.email); if (pw) return fail(pw, "weak"); u.salt = env.rand(16); u.hash = env.hash(u.salt + String(d.password)); }
      S.put("users", u); return { ok: true, user: userOut(u) };
    }

    /* --- public reads --- */
    function listEvents() {
      var orders = S.all("orders"), by = {};
      orders.forEach(function (o) { (by[o.event] = by[o.event] || []).push(o); });
      var list = S.all("events").filter(function (e) { return e.status === "published"; }).map(function (e) { return publicEvent(e, soldMap(e.id, by[e.id] || [])); });
      list.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
      return { ok: true, events: list, cats: CATS };
    }
    function getEvent(d) {
      var ev = S.get("events", str(d.id, 80));
      if (!ev || (ev.status === "draft" && !(d.preview && (auth(d) || {}).id === ev.owner))) return fail("We could not find this event.", "missing");
      return { ok: true, event: publicEvent(ev) };
    }

    /* --- orders --- */
    function orderOut(od, ev, withTickets) {
      var tickets = S.all("tickets").filter(function (t) { return t.order === od.id; });
      var out = { id: od.id, key: od.key, status: od.status, name: od.name, email: od.email, phone: od.phone, total: od.total, subtotal: od.subtotal, discount: od.discount, promo: od.promo, method: od.method, ref: od.ref, created: od.created, expires: od.expires, paidAt: od.paidAt,
        expired: od.status === "pending" && od.expires <= isoNow(), items: od.items, event: publicEvent(ev), pay: ev.pay || {}, tickets: [] };
      if (withTickets !== false) out.tickets = tickets.map(function (t) { return { id: t.id, tier: t.tier, tierName: t.tierName, holder: t.holder, checkedIn: t.checkedIn || "" }; });
      return out;
    }
    function uniqueCode(prefix, n, table) {
      for (var i = 0; i < 20; i++) { var c = prefix + env.rand(n); if (!S.get(table, c)) return c; }
      return prefix + env.rand(n + 2);
    }
    function sweep(eid) {
      var now = isoNow();
      ordersOf(eid).forEach(function (o) { if (o.status === "pending" && o.expires <= now) { o.status = "cancelled"; o.note = (o.note ? o.note + " " : "") + "Released: payment window ended."; S.put("orders", o); } });
    }
    function buildOrder(ev, d, manual) {
      var tiers = {}; (ev.tiers || []).forEach(function (t) { tiers[t.id] = t; });
      var items = [], want = Array.isArray(d.items) ? d.items : [];
      want.forEach(function (it) {
        var t = tiers[it.tier], q = int(it.qty, 0, 50, 0);
        if (!t || !q) return;
        if (!manual && t.hidden) return;
        items.push({ tier: t.id, name: t.name, price: t.price, qty: q });
      });
      if (!items.length) return fail("Choose at least one ticket.");
      var count = items.reduce(function (a, i) { return a + i.qty; }, 0);
      if (count > 50) return fail("Please order at most 50 tickets at a time.");
      sweep(ev.id);
      var sold = soldMap(ev.id);
      for (var i = 0; i < items.length; i++) {
        var t = tiers[items[i].tier], left = t.qty - (sold[t.id] || 0);
        if (!manual) {
          var st = tierState(t, left);
          if (st === "soon") return fail(t.name + " is not on sale yet.");
          if (st === "closed") return fail("Sales for " + t.name + " have closed.");
          if (items[i].qty > t.max) return fail("You can buy up to " + t.max + " of " + t.name + " in one order.");
        }
        if (items[i].qty > left) return fail(left <= 0 ? t.name + " just sold out." : "Only " + left + " left of " + t.name + ". Please lower the number.", "soldout");
      }
      var subtotal = items.reduce(function (a, i) { return a + i.price * i.qty; }, 0), discount = 0, promo = "";
      var pc = str(d.promo, 20).toUpperCase();
      if (pc && !manual) {
        var pr = (ev.promos || []).filter(function (p) { return p.code === pc; })[0];
        if (!pr) return fail("That promo code is not valid.", "promo");
        var used = ordersOf(ev.id).filter(function (o) { return o.promo === pc && isActive(o); }).length;
        if (pr.limit && used >= pr.limit) return fail("That promo code has been fully used.", "promo");
        discount = pr.type === "pct" ? Math.round(subtotal * pr.value / 100) : Math.min(subtotal, pr.value);
        promo = pc;
      }
      return { items: items, subtotal: subtotal, discount: discount, total: Math.max(0, subtotal - discount), promo: promo, count: count };
    }
    function createOrder(ev, d, o) {
      o = o || {};
      var b = buildOrder(ev, d, o.manual);
      if (b.ok === false) return b;
      var methods = (ev.pay || {}).methods || [], method = str(d.method, 40);
      if (b.total > 0 && !o.manual) {
        if (!methods.length) return fail("This organizer has not set up payment yet. Please contact them.");
        if (!methods.some(function (m) { return m.label === method; })) return fail("Choose how you will pay.");
      }
      var hold = int((ev.pay || {}).holdHours, 1, 168, 24), free = b.total === 0 || o.paid;
      var od = { id: uniqueCode("GP", 6, "orders"), key: env.rand(12), event: ev.id, name: o.name, email: o.email, phone: o.phone, items: b.items, holders: o.holders || [], subtotal: b.subtotal, discount: b.discount, total: b.total, promo: b.promo,
        method: free ? (b.total === 0 ? "Free" : (str(d.method, 40) || "Cash")) : method, ref: "", status: free ? "confirmed" : "pending", source: o.manual ? "organizer" : "web", note: str(d.note, 300), created: isoNow(), paidAt: free ? isoNow() : "", expires: free ? "" : new Date(env.now() + hold * 3600000).toISOString() };
      S.put("orders", od);
      var n = 0;
      b.items.forEach(function (it) {
        for (var k = 0; k < it.qty; k++, n++) {
          S.put("tickets", { id: uniqueCode("GP-", 8, "tickets"), order: od.id, event: ev.id, tier: it.tier, tierName: it.name, holder: (od.holders[n] || "").trim() || od.name, checkedIn: "" });
        }
      });
      return od;
    }
    function sendTicketMail(od, ev, mode) {
      var tickets = S.all("tickets").filter(function (t) { return t.order === od.id; }).map(function (t) {
        var it = (od.items || []).filter(function (i) { return i.tier === t.tier; })[0] || {};
        return { id: t.id, tierName: t.tierName, holder: t.holder, price: it.price || 0 };
      });
      var hold = od.expires ? fmtDate(od.expires.slice(0, 16)) : "";
      var holdAt = od.expires ? new Date(new Date(od.expires).getTime() + 6 * 3600000).toISOString().slice(0, 16) : "";
      var html = ticketMail({ mode: mode, order: od, event: ev, tickets: tickets, ticketUrl: ticketUrl(od), holdUntil: holdAt ? fmtDate(holdAt) + ", " + fmtTime(holdAt) + " (Dhaka time)" : hold, qr: function (code, grey) {
        return env.qr ? env.qr(code, grey) : "";
      } });
      var subject = mode === "pending" ? "Reserved: your tickets for " + ev.title + " (pay " + money(od.total) + " to confirm)" : mode === "cancelled" ? "Cancelled: your order for " + ev.title : "Your tickets for " + ev.title;
      var text = "Hi " + od.name.split(" ")[0] + ",\n\n" + (mode === "cancelled" ? "Your order " + od.id + " for " + ev.title + " was cancelled, so its tickets no longer work." : (mode === "pending" ? "Your seats for " + ev.title + " are reserved. Pay " + money(od.total) + " and add the transaction ID here:\n" : "Your tickets for " + ev.title + " (" + range(ev) + ", " + [ev.venue, ev.city].filter(Boolean).join(", ") + ") are ready:\n") + ticketUrl(od) + "\n\nOrder " + od.id + ". Ticket codes: " + tickets.map(function (t) { return t.id; }).join(", ")) + "\n\nGatepass, event tickets for Bangladesh.";
      return safeMail(od.email, subject, html, text);   // true when the mail went out
    }

    function order(d) {
      if (d.hp) return { ok: true, fake: true };
      var ev = S.get("events", str(d.event, 80));
      if (!ev || ev.status !== "published") return fail("This event is not on sale.", "missing");
      if (phase(ev) === "ended") return fail("This event has ended.");
      var name = str(d.name, 80), email = str(d.email, 160).toLowerCase(), phone = str(d.phone, 30);
      if (name.length < 2) return fail("Please enter your name.");
      if (!EMAIL.test(email)) return fail("Please enter a valid email. Your tickets are sent there.");
      if (phone.replace(/\D/g, "").length < 7) return fail("Please enter a phone number the organizer can reach.");
      if (limited("order:" + email, 15)) return fail("Too many orders from this email. Please try again later.");
      var holders = (Array.isArray(d.holders) ? d.holders : []).map(function (h) { return str(h, 80); });
      return env.lock(function () {
        var od = createOrder(ev, d, { name: name, email: email, phone: phone, holders: holders });
        if (od.ok === false) return od;
        var mailed = sendTicketMail(od, ev, od.status === "confirmed" ? "confirmed" : "pending");
        return { ok: true, mailed: mailed, order: orderOut(od, ev) };
      });
    }
    function orderGet(d) {
      var od = S.get("orders", str(d.id, 20).toUpperCase());
      if (!od || od.key !== str(d.key, 20)) return fail("We could not find this order. Check the link in your email.", "missing");
      var ev = S.get("events", od.event);
      return ev ? { ok: true, order: orderOut(od, ev) } : fail("This event no longer exists.", "missing");
    }
    function orderPay(d) {
      var g = orderGet(d); if (!g.ok) return g;
      var od = S.get("orders", g.order.id), ev = S.get("events", od.event), ref = str(d.ref, 60), method = str(d.method, 40);
      if (od.status !== "pending") return fail("This order is not waiting for payment.");
      if (od.expires <= isoNow()) return fail("The payment window for this order has ended. Please book again.");
      if (ref.length < 4) return fail("Enter the transaction ID from your payment.");
      od.ref = ref; if (method && ((ev.pay || {}).methods || []).some(function (m) { return m.label === method; })) od.method = method;
      S.put("orders", od);
      if (ev.contact) safeMail(ev.contact, "Payment to verify: " + od.id + " (" + money(od.total) + ")", "<p>" + esc(od.name) + " says they paid " + esc(money(od.total)) + " by " + esc(od.method) + ".</p><p>Transaction ID: <b>" + esc(ref) + "</b><br>Order: " + esc(od.id) + "<br>Event: " + esc(ev.title) + "</p><p>Open your Gatepass dashboard, find the order and press Confirm payment.</p>", "");
      return { ok: true, order: orderOut(od, ev) };
    }
    function find(d) {
      var email = str(d.email, 160).toLowerCase();
      if (!EMAIL.test(email)) return fail("Please enter a valid email.");
      if (limited("find:" + email, 6)) return fail("Please wait a little before asking again.");
      var list = S.all("orders").filter(function (o) { return o.email === email && o.status !== "cancelled"; }).sort(function (a, b) { return a.created < b.created ? 1 : -1; }).slice(0, 12);
      var rows = list.map(function (o) { var ev = S.get("events", o.event); return ev ? { id: o.id, key: o.key, title: ev.title, start: ev.start, status: o.status, total: o.total } : null; }).filter(Boolean);
      if (rows.length) {
        var body = '<div style="font-family:Helvetica,Arial,sans-serif;max-width:520px;margin:auto;color:#111118;"><h2 style="margin:0 0 6px;">Your Gatepass tickets</h2><p style="color:#555;">Open an order to see its tickets and QR codes.</p>' +
          rows.map(function (r) { return '<p style="margin:0 0 10px;padding:12px 14px;border:1px solid #e4e0d6;border-radius:12px;"><b>' + esc(r.title) + "</b><br>" + esc(fmtDate(r.start)) + " · " + (r.status === "pending" ? "awaiting payment" : "confirmed") + '<br><a href="' + esc(BASE + "#/t/" + r.id + "/" + r.key) + '">Open order ' + esc(r.id) + "</a></p>"; }).join("") + "</div>";
        safeMail(email, "Your Gatepass tickets", body, rows.map(function (r) { return r.title + ": " + BASE + "#/t/" + r.id + "/" + r.key; }).join("\n"));
      }
      return env.demo ? { ok: true, demo: true, orders: rows } : { ok: true };   // never reveals whether the email has orders
    }

    /* --- organizer: events --- */
    function stats(ev, orders, tickets) {
      var sold = 0, revenue = 0, pending = 0, pendingAmt = 0, byDay = {}, tiers = {};
      (ev.tiers || []).forEach(function (t) { tiers[t.id] = { id: t.id, name: t.name, price: t.price, qty: t.qty, sold: 0, revenue: 0, hidden: !!t.hidden }; });
      orders.forEach(function (o) {
        if (o.status === "confirmed") {
          revenue += o.total;
          var day = new Date(new Date(o.created).getTime() + 6 * 3600000).toISOString().slice(0, 10);
          (o.items || []).forEach(function (i) { sold += i.qty; if (tiers[i.tier]) { tiers[i.tier].sold += i.qty; tiers[i.tier].revenue += i.qty * i.price; } byDay[day] = (byDay[day] || 0) + i.qty; });
        } else if (o.status === "pending" && o.expires > isoNow()) {
          pending++; pendingAmt += o.total;
          (o.items || []).forEach(function (i) { if (tiers[i.tier]) tiers[i.tier].held = (tiers[i.tier].held || 0) + i.qty; });
        }
      });
      var okIds = {}; orders.forEach(function (o) { if (o.status === "confirmed") okIds[o.id] = 1; });
      var checked = tickets.filter(function (t) { return okIds[t.order] && t.checkedIn; }).length;
      var series = [], now = env.now() + 6 * 3600000;
      for (var i = 13; i >= 0; i--) { var k = new Date(now - i * 86400000).toISOString().slice(0, 10); series.push({ day: k, n: byDay[k] || 0 }); }
      var cap = (ev.tiers || []).reduce(function (a, t) { return a + (t.hidden ? 0 : t.qty); }, 0);
      return { sold: sold, revenue: revenue, pending: pending, pendingAmt: pendingAmt, checked: checked, capacity: cap, tiers: Object.keys(tiers).map(function (k) { return tiers[k]; }), series: series };
    }
    function myEvents(u) {
      var evs = S.all("events").filter(function (e) { return e.owner === u.id; }), orders = S.all("orders"), tickets = S.all("tickets");
      var rows = evs.map(function (e) {
        var os = orders.filter(function (o) { return o.event === e.id; }), ts = tickets.filter(function (t) { return t.event === e.id; });
        return { event: Object.assign(publicEvent(e), { status: e.status, owner: e.owner }), stats: stats(e, os, ts), pendingOrders: os.filter(function (o) { return o.status === "pending" && o.expires > isoNow(); }).length };
      });
      rows.sort(function (a, b) { return a.event.start < b.event.start ? 1 : -1; });
      var recent = orders.filter(function (o) { return evs.some(function (e) { return e.id === o.event; }); }).sort(function (a, b) { return a.created < b.created ? 1 : -1; }).slice(0, 8).map(function (o) {
        var e = evs.filter(function (x) { return x.id === o.event; })[0]; return { id: o.id, name: o.name, total: o.total, status: o.status, created: o.created, event: e.title, eventId: e.id, qty: (o.items || []).reduce(function (a, i) { return a + i.qty; }, 0) };
      });
      var tot = rows.reduce(function (a, r) { a.revenue += r.stats.revenue; a.sold += r.stats.sold; a.checked += r.stats.checked; a.pending += r.pendingOrders; return a; }, { revenue: 0, sold: 0, checked: 0, pending: 0 });
      var series = []; for (var i = 0; i < 14; i++) series.push({ day: rows.length ? rows[0].stats.series[i].day : "", n: rows.reduce(function (a, r) { return a + r.stats.series[i].n; }, 0) });
      tot.series = series;
      return { ok: true, events: rows, totals: tot, recent: recent };
    }
    function manage(u, d) {
      var ev = S.get("events", str(d.id, 80));
      if (!ev || ev.owner !== u.id) return fail("We could not find this event.", "missing");
      sweep(ev.id);
      var orders = ordersOf(ev.id).sort(function (a, b) { return a.created < b.created ? 1 : -1; }), tickets = S.all("tickets").filter(function (t) { return t.event === ev.id; });
      var byOrder = {}; tickets.forEach(function (t) { (byOrder[t.order] = byOrder[t.order] || []).push(t); });
      return { ok: true, event: ev, pub: publicEvent(ev), stats: stats(ev, orders, tickets), orders: orders.map(function (o) { return Object.assign({}, o, { tickets: (byOrder[o.id] || []).map(function (t) { return { id: t.id, tierName: t.tierName, holder: t.holder, checkedIn: t.checkedIn }; }) }); }) };
    }
    function cleanEvent(d, old, u) {
      var title = str(d.title, 120), start = str(d.start, 16), end = str(d.end, 16), venue = str(d.venue, 160);
      if (title.length < 3) return fail("Give the event a title (at least 3 letters).");
      if (!DT.test(start)) return fail("Choose when the event starts.");
      if (end && (!DT.test(end) || end < start)) return fail("The end time must be after the start.");
      if (venue.length < 2) return fail("Add the venue or the link where it takes place.");
      var cat = CATS.indexOf(d.category) >= 0 ? d.category : "Other";
      var sold = old ? soldMap(old.id) : {}, oldTiers = old ? old.tiers || [] : [], tiers = [], seen = {};
      (Array.isArray(d.tiers) ? d.tiers : []).slice(0, 12).forEach(function (t) {
        var id = /^t_[a-z0-9]{6,12}$/.test(t.id || "") && !seen[t.id] ? t.id : "t_" + env.rand(8).toLowerCase(); seen[id] = 1;
        var name = str(t.name, 60); if (!name) return;
        tiers.push({ id: id, name: name, price: int(t.price, 0, 1000000, 0), qty: int(t.qty, 1, 100000, 50), max: int(t.max, 1, 20, 10), desc: str(t.desc, 140), salesStart: DT.test(t.salesStart || "") ? t.salesStart : "", salesEnd: DT.test(t.salesEnd || "") ? t.salesEnd : "" });
      });
      if (!tiers.length) return fail("Add at least one ticket type.");
      for (var i = 0; i < tiers.length; i++) { var s = sold[tiers[i].id] || 0; if (tiers[i].qty < s) return fail("“" + tiers[i].name + "” already has " + s + " tickets sold or held, so its quantity cannot go below that."); }
      oldTiers.forEach(function (t) { if (!seen[t.id] && (sold[t.id] || 0) > 0) tiers.push(Object.assign({}, t, { hidden: true })); });   // keep sold tiers, hidden from sale
      var promos = [], pseen = {};
      (Array.isArray(d.promos) ? d.promos : []).slice(0, 10).forEach(function (p) {
        var code = str(p.code, 16).toUpperCase().replace(/[^A-Z0-9]/g, ""); if (code.length < 3 || pseen[code]) return; pseen[code] = 1;
        var type = p.type === "flat" ? "flat" : "pct"; promos.push({ code: code, type: type, value: int(p.value, 1, type === "pct" ? 100 : 1000000, 10), limit: int(p.limit, 0, 100000, 0) });
      });
      var methods = [];
      ((d.pay || {}).methods || []).slice(0, 6).forEach(function (m) { var label = str(m.label, 40), detail = str(m.detail, 200); if (label && detail) methods.push({ label: label, detail: detail }); });
      var pay = { methods: methods, note: str((d.pay || {}).note, 400), holdHours: int((d.pay || {}).holdHours, 1, 168, 24) };
      var contact = str(d.contact, 160).toLowerCase(); if (contact && !EMAIL.test(contact)) return fail("The contact email does not look right.");
      var ev = {
        id: old ? old.id : slug(title) + "-" + env.rand(4).toLowerCase(), owner: u.id, status: old ? old.status : "draft", title: title, category: cat, start: start, end: end, venue: venue, city: str(d.city, 60), mapUrl: url(d.mapUrl),
        cover: url(d.cover), palette: int(d.palette, 0, PAL.length - 1, 0), summary: str(d.summary, 160), description: str(d.description, 6000), contact: contact || u.email, tiers: tiers, promos: promos, pay: pay,
        created: old ? old.created : isoNow(), updated: isoNow()
      };
      return ev;
    }
    function eventSave(u, d) {
      if (!isApproved(u)) return fail(PENDING_MSG, "pending");
      return env.lock(function () {
        var old = d.id ? S.get("events", str(d.id, 80)) : null;
        if (d.id && (!old || old.owner !== u.id)) return fail("We could not find this event.", "missing");
        var ev = cleanEvent(d.event || {}, old, u);
        if (ev.ok === false) return ev;
        if (ev.status === "published" && ev.tiers.some(function (t) { return t.price > 0 && !t.hidden; }) && !ev.pay.methods.length) return fail("Add at least one payment method, because this event has paid tickets.");
        S.put("events", ev);
        return { ok: true, id: ev.id };
      });
    }
    function eventStatus(u, d) {
      if (!isApproved(u) && d.status === "published") return fail(PENDING_MSG, "pending");
      var ev = S.get("events", str(d.id, 80));
      if (!ev || ev.owner !== u.id) return fail("We could not find this event.", "missing");
      var st = d.status;
      if (["draft", "published", "cancelled"].indexOf(st) < 0) return fail("Unknown status.");
      if (st === "published") {
        if (!(ev.tiers || []).some(function (t) { return !t.hidden; })) return fail("Add a ticket type first.");
        if (ev.tiers.some(function (t) { return t.price > 0 && !t.hidden; }) && !((ev.pay || {}).methods || []).length) return fail("Add a payment method first, because this event has paid tickets.");
      }
      if (st === "draft" && ordersOf(ev.id).some(isActive)) return fail("This event already has orders, so it cannot go back to draft. Cancel it instead.");
      ev.status = st; ev.updated = isoNow(); S.put("events", ev);
      return { ok: true, status: st };
    }
    function eventDelete(u, d) {
      var ev = S.get("events", str(d.id, 80));
      if (!ev || ev.owner !== u.id) return fail("We could not find this event.", "missing");
      if (ordersOf(ev.id).length) return fail("This event has orders, so it cannot be deleted. Cancel it instead.");
      S.del("events", ev.id); return { ok: true };
    }

    /* --- organizer: orders and the gate --- */
    function orderAction(u, d) {
      return env.lock(function () {
        var od = S.get("orders", str(d.id, 20).toUpperCase()), ev = od && S.get("events", od.event);
        if (!od || !ev || ev.owner !== u.id) return fail("We could not find this order.", "missing");
        var act = d.do;
        if (act === "confirm") {
          if (od.status === "confirmed") return fail("This order is already confirmed.");
          if (od.status === "cancelled") {   // allow reviving only if seats are still free
            var sold = soldMap(ev.id), bad = (od.items || []).filter(function (i) { var t = (ev.tiers || []).filter(function (x) { return x.id === i.tier; })[0]; return !t || t.qty - (sold[i.tier] || 0) < i.qty; })[0];
            if (bad) return fail("Those seats were released and are no longer free.");
          }
          od.status = "confirmed"; od.paidAt = isoNow(); od.expires = ""; S.put("orders", od); sendTicketMail(od, ev, "confirmed");
        } else if (act === "cancel") {
          if (od.status === "cancelled") return fail("This order is already cancelled.");
          od.status = "cancelled"; od.note = str(d.note, 300) || od.note; S.put("orders", od); sendTicketMail(od, ev, "cancelled");
        } else if (act === "resend") {
          if (od.status === "cancelled") return fail("A cancelled order has no tickets to send.");
          sendTicketMail(od, ev, od.status === "confirmed" ? "confirmed" : "pending");
        } else if (act === "note") {
          od.note = str(d.note, 300); S.put("orders", od);
        } else return fail("Unknown action.");
        return { ok: true, status: od.status };
      });
    }
    function orderAdd(u, d) {   // a sale made outside the web: cash at the door, a bank transfer, a free guest pass
      return env.lock(function () {
        var ev = S.get("events", str(d.event, 80));
        if (!ev || ev.owner !== u.id) return fail("We could not find this event.", "missing");
        var name = str(d.name, 80), email = str(d.email, 160).toLowerCase();
        if (name.length < 2) return fail("Please enter the guest's name.");
        if (email && !EMAIL.test(email)) return fail("That email does not look right.");
        var od = createOrder(ev, d, { manual: true, paid: true, name: name, email: email, phone: str(d.phone, 30), holders: [] });
        if (od.ok === false) return od;
        if (email) sendTicketMail(od, ev, "confirmed");
        return { ok: true, id: od.id };
      });
    }
    function checkin(u, d) {
      var code = str(d.code, 40).toUpperCase().replace(/^GP:/, "").replace(/\s+/g, ""), t = S.get("tickets", code);
      if (!t) return { ok: true, result: "invalid", message: "No ticket with this code." };
      var ev = S.get("events", t.event);
      if (!ev || ev.owner !== u.id) return { ok: true, result: "invalid", message: "This ticket is not for one of your events." };
      if (d.event && d.event !== ev.id) return { ok: true, result: "wrong_event", message: "This ticket is for “" + ev.title + "”.", ticket: { id: t.id, tierName: t.tierName, holder: t.holder } };
      var od = S.get("orders", t.order), tk = { id: t.id, tierName: t.tierName, holder: t.holder, checkedIn: t.checkedIn || "", order: t.order };
      if (!od || od.status === "cancelled") return { ok: true, result: "void", message: "This order was cancelled.", ticket: tk };
      if (od.status === "pending") return { ok: true, result: "unpaid", message: "Payment not confirmed yet (" + money(od.total) + " due).", ticket: tk };
      if (d.undo) { t.checkedIn = ""; S.put("tickets", t); tk.checkedIn = ""; return { ok: true, result: "undone", ticket: tk }; }
      return env.lock(function () {
        t = S.get("tickets", code);
        if (t.checkedIn) return { ok: true, result: "already", message: "Already scanned.", ticket: { id: t.id, tierName: t.tierName, holder: t.holder, checkedIn: t.checkedIn, order: t.order } };
        t.checkedIn = isoNow(); S.put("tickets", t);
        return { ok: true, result: "ok", ticket: { id: t.id, tierName: t.tierName, holder: t.holder, checkedIn: t.checkedIn, order: t.order } };
      });
    }

    function promoCheck(d) {   // price preview for a promo code, before the order is placed
      var ev = S.get("events", str(d.event, 80));
      if (!ev || ev.status !== "published") return fail("This event is not on sale.", "missing");
      var b = buildOrder(ev, { items: d.items, promo: d.code }, false);
      return b.ok === false ? b : { ok: true, subtotal: b.subtotal, discount: b.discount, total: b.total, promo: b.promo };
    }
    var PUBLIC = { promo: promoCheck, events: listEvents, event: getEvent, order: order, order_get: orderGet, order_pay: orderPay, find: find, signup: signup, login: login, verify_email: verifyEmail, resend_otp: resendOtp, review: review };
    var PRIVATE = {
      me: function (u) { return { ok: true, user: userOut(u) }; }, profile: profile, my_events: function (u) { return myEvents(u); }, manage: manage,
      event_save: eventSave, event_status: eventStatus, event_delete: eventDelete, order_action: orderAction, order_add: orderAdd, checkin: checkin
    };
    function handle(d) {
      d = d || {};
      try {
        if (PUBLIC[d.action]) return PUBLIC[d.action](d);
        if (PRIVATE[d.action]) { var u = auth(d); if (!u) return fail("Please log in again.", "auth"); return PRIVATE[d.action](u, d); }
        return fail("Unknown request.");
      } catch (e) { return fail("Something went wrong on our side. Please try again. (" + (e && e.message ? e.message : e) + ")", "server"); }
    }
    return { handle: handle };
  }

  var Gatepass = { make: make, SCHEMA: SCHEMA, CATS: CATS, PAL: PAL, util: { esc: esc, money: money, fmtDate: fmtDate, fmtTime: fmtTime, range: range, gcal: gcal, parts: parts, addH: addH, evEnd: evEnd, ticketMail: ticketMail } };
  if (typeof module !== "undefined" && module.exports) module.exports = Gatepass; else root.Gatepass = Gatepass;
})(typeof self !== "undefined" ? self : this);
