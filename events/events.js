/* Events: listing filter, live seat count, registration form, embed page, copy and share buttons.
   The form posts {action:"event_register", ...} to the Apps Script server (tools/apps-script/Code.gs), which saves the
   registration in the sheet "event_registrations" and e-mails the confirmation. */
(function () {
  "use strict";
  var qs = new URLSearchParams(location.search);

  // ---- Listing: Upcoming / Past / All (re-checked in the browser so an event moves to Past on time) ----
  var tabs = document.querySelectorAll(".ev-tabs [role=tab]"), cards = document.querySelectorAll(".ev-card");
  if (tabs.length) {
    var now = Date.now();
    cards.forEach(function (c) {
      var past = new Date(c.getAttribute("data-end")).getTime() < now;
      c.setAttribute("data-state", past ? "past" : "upcoming");
    });
    var none = document.querySelector(".ev-none");
    var show = function (f) {
      var n = 0;
      tabs.forEach(function (o) { o.setAttribute("aria-selected", o.getAttribute("data-filter") === f); });
      cards.forEach(function (c) {
        var on = f === "all" || c.getAttribute("data-state") === f;
        c.hidden = !on;
        if (on) n++;
      });
      if (none) none.hidden = n > 0 || !cards.length;
    };
    tabs.forEach(function (t) { t.addEventListener("click", function () { show(t.getAttribute("data-filter")); }); });
    var anyUp = Array.prototype.some.call(cards, function (c) { return c.getAttribute("data-state") === "upcoming"; });
    show(anyUp || !cards.length ? "upcoming" : "all");
  }

  // ---- Embed page: choose the event from ?event=slug or the picker; ?theme=dark|light ----
  var embed = document.querySelector(".ev-embed-wrap");
  if (embed) {
    var th = qs.get("theme");
    if (th === "dark" || th === "light") document.documentElement.setAttribute("data-theme", th);
    var forms = embed.querySelectorAll(".ev-form"), pick = document.getElementById("evPick");
    var choose = function (slug) {
      var found = false;
      forms.forEach(function (f) {
        var on = f.getAttribute("data-event") === slug, shut = f.getAttribute("data-closed");
        f.hidden = !on || !!shut;
        var card = embed.querySelector('.ev-closed[data-for="' + f.getAttribute("data-event") + '"]');
        if (card) card.hidden = !on;
        if (on) found = true;
      });
      return found;
    };
    var want = qs.get("event");
    if (want && choose(want)) { var pw = embed.querySelector(".ev-pick"); if (pw) pw.hidden = true; }
    else if (forms.length === 1) choose(forms[0].getAttribute("data-event"));
    if (pick) pick.addEventListener("change", function () { choose(pick.value); post(); });
    var post = function () {
      var h = Math.ceil(document.documentElement.scrollHeight);
      try { parent.postMessage({ type: "ev-embed-height", height: h }, "*"); } catch (e) { /* not framed */ }
    };
    if (window.ResizeObserver) new ResizeObserver(post).observe(document.body);
    addEventListener("load", post);
    post();
  }

  // ---- Seats left (live from the sheet) ----
  var spot = document.querySelector("[data-spots]"), anyForm = document.querySelector(".ev-form");
  if (spot && anyForm && anyForm.getAttribute("data-endpoint")) {
    var cap = Number(spot.getAttribute("data-cap")) || 0;
    fetch(anyForm.getAttribute("data-endpoint") + "?event_spots=" + encodeURIComponent(spot.getAttribute("data-spots")))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.ok || !cap) return;
        var left = Math.max(0, cap - (res.taken || 0));
        spot.textContent = left ? left + " of " + cap + " seats left" : "Full, registration closed";
      })
      .catch(function () { /* keep the static text */ });
  }

  // ---- Confirmation popup ----
  function popup(title, text) {
    var old = document.querySelector(".ev-pop");
    if (old) old.remove();
    var o = document.createElement("div");
    o.className = "ev-pop";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", title);
    o.innerHTML = '<div class="ev-pop-box"><div class="ev-pop-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h3></h3><p></p><button type="button" class="btn btn-lime">Done</button></div>';
    o.querySelector("h3").textContent = title;
    o.querySelector("p").textContent = text;
    var close = function () { o.remove(); document.removeEventListener("keydown", esc); };
    var esc = function (e) { if (e.key === "Escape") close(); };
    o.addEventListener("click", function (e) { if (e.target === o) close(); });
    o.querySelector("button").addEventListener("click", close);
    document.addEventListener("keydown", esc);
    document.body.appendChild(o);
    o.querySelector("button").focus();
  }

  // ---- Full events: hide the form and show a "registration closed" card ----
  function closeForm(form) {
    if (form.getAttribute("data-closed")) return;
    var wasHidden = form.hidden;   // on the embed page only the chosen event's form is showing
    form.setAttribute("data-closed", "1");
    form.hidden = true;
    var c = document.createElement("div");
    c.className = "ev-closed";
    c.setAttribute("data-for", form.getAttribute("data-event"));
    c.hidden = wasHidden;
    c.innerHTML = '<h3>Registration closed</h3><p>All seats for this event are taken. See other events on the <a href="/events/" target="_top">events page</a>.</p>';
    form.parentNode.insertBefore(c, form.nextSibling);
    var s = document.querySelector("[data-spots]");
    if (s) s.textContent = "Full, registration closed";
    try { parent.postMessage({ type: "ev-embed-height", height: Math.ceil(document.documentElement.scrollHeight) }, "*"); } catch (e) { /* not framed */ }
  }
  document.querySelectorAll(".ev-form[data-cap]").forEach(function (form) {
    var cap = Number(form.getAttribute("data-cap")) || 0, url = form.getAttribute("data-endpoint");
    if (!cap || !url) return;
    fetch(url + "?event_spots=" + encodeURIComponent(form.getAttribute("data-event")))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.ok) return;
        var left = Math.max(0, cap - (res.taken || 0));
        if (left <= 0) { closeForm(form); return; }
        var sel = form.querySelector("select[name=guests]");   // never offer more seats than are left
        if (sel) Array.prototype.slice.call(sel.options).forEach(function (o) { if (Number(o.value) > left) o.remove(); });
      })
      .catch(function () { /* the server still refuses sign-ups when the event is full */ });
  });

  // ---- Registration forms ----
  document.querySelectorAll(".ev-form").forEach(function (form) {
    var msg = form.querySelector(".ev-msg"), done = form.querySelector(".ev-done"), btn = form.querySelector(".ev-submit"), label = btn.querySelector("span"), idle = form.getAttribute("data-button") || "Register";
    var opened = Date.now();
    function say(t, kind) { msg.textContent = t; msg.className = "ev-msg" + (kind ? " " + kind : ""); }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); say("Please fill in the highlighted fields.", "err"); return; }
      var f = form.elements;
      if (f.company_url.value || Date.now() - opened < 1500) { finish("You are registered. Thank you!"); return; }
      var url = form.getAttribute("data-endpoint");
      if (!url) { say("Registration is not available right now. Please try again later.", "err"); return; }
      var answers = {};
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.name.indexOf("q_") !== 0 || !el.value) return;
        if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
        var k = el.name.slice(2);
        answers[k] = answers[k] ? answers[k] + ", " + el.value : el.value;
      });
      btn.disabled = true; label.textContent = "Sending…"; say("");
      var slug = form.getAttribute("data-event"), mail = f.email.value.trim(), settled = false, polls = 0, timer = null;
      function reset() { btn.disabled = false; label.textContent = idle; }
      function success(res) {
        if (settled) return;
        settled = true; clearInterval(timer);
        var t = res.status === "waitlist"
          ? "The event is full, so you are on the waiting list (ID " + res.id + "). We will email you if a seat opens."
          : res.already ? "You are already registered with this email (ID " + res.id + "). Check your inbox for the confirmation."
          : "You are registered! Your ID is " + res.id + ". A confirmation is on its way to your email.";
        var custom = form.getAttribute("data-success");
        if (custom && res.status !== "waitlist" && !res.already) t += " " + custom;
        finish(t, res.status === "waitlist" ? "You are on the waiting list" : "Registration confirmed");
        reset();
      }
      function fail(text) {
        if (settled) return;
        settled = true; clearInterval(timer);
        say(text || "Could not register you right now. Please try again later.", "err");
        reset();
      }
      // The server answers in a few seconds, but a slow connection can leave the reply hanging although the registration was saved.
      // So after 8 seconds we ask the server whether this email is registered, every 4 seconds, and show the result.
      timer = setInterval(function () {
        if (settled) return;
        if (++polls > 12) { fail("This is taking too long. Please check your email for a confirmation, or try again."); return; }
        fetch(url + "?event_check=" + encodeURIComponent(slug) + "&email=" + encodeURIComponent(mail))
          .then(function (r) { return r.json(); })
          .then(function (res) { if (res && res.registered) success({ id: res.id, status: res.status }); })
          .catch(function () { /* try again on the next tick */ });
      }, 4000);
      var ctl = window.AbortController ? new AbortController() : null;
      fetch(url, {
        method: "POST", signal: ctl ? ctl.signal : undefined,
        body: JSON.stringify({
          action: "event_register", event: slug, name: f.name.value.trim(), email: mail,
          phone: f.phone ? f.phone.value.trim() : "", org: f.org ? f.org.value.trim() : "", guests: Number(f.guests.value) || 1, answers: answers,
          page: location.pathname, company_url: ""
        })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.ok) success(res);
          else { if (res && res.full) closeForm(form); fail(res && res.error ? res.error : ""); }
        })
        .catch(function () { /* the check above decides */ });
    });
    function finish(text, title) {
      Array.prototype.forEach.call(form.children, function (c) { if (c !== done && c.tagName !== "H3") c.hidden = true; });
      done.textContent = text; done.hidden = false;
      popup(title || "Registration confirmed", text);
      try { parent.postMessage({ type: "ev-embed-registered" }, "*"); } catch (e) { /* ignore */ }
    }
  });

  // ---- Copy and share buttons ----
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var el = document.querySelector(b.getAttribute("data-copy")), text = el ? el.textContent : "";
      var ok = function () { var o = b.textContent; b.textContent = "Copied"; setTimeout(function () { b.textContent = o; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
      else { var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); try { document.execCommand("copy"); ok(); } catch (e) { /* ignore */ } }
    });
  });
  document.querySelectorAll("[data-share]").forEach(function (b) {
    b.addEventListener("click", function () {
      var u = b.getAttribute("data-share"), t = b.getAttribute("data-title");
      if (navigator.share) navigator.share({ title: t, url: u }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { var o = b.textContent; b.textContent = "Link copied"; setTimeout(function () { b.textContent = o; }, 1600); });
    });
  });
})();
