// The team section on the Utopia page: a profile popup for each person, and the "Join the Team" form.
// Markup: team() and join_form() in tools/build_utopia.py. Words: content/utopia.yml (team, join).
(function () {
  var root = document.documentElement;
  function lock(on) { root.classList.toggle("qf-lock", on); }

  // ---------- Profiles ----------
  var pop = document.getElementById("teamPop");
  if (pop && pop.showModal) {
    var cards = [].slice.call(document.querySelectorAll(".tm-card")), people = document.querySelectorAll("template.tm-person");
    var body = pop.querySelector(".tm-body"), count = pop.querySelector(".tm-count"), at = 0, opener = null;
    var show = function (i) {
      at = (i + people.length) % people.length;
      body.replaceChildren(people[at].content.cloneNode(true));
      count.textContent = (at + 1) + " / " + people.length;
      pop.querySelector(".tm-box").scrollTop = 0;
    };
    cards.forEach(function (c, i) {
      c.addEventListener("click", function () { opener = c; show(i); pop.showModal(); lock(true); body.focus({ preventScroll: true }); });
    });
    pop.querySelectorAll("[data-tm]").forEach(function (b) {
      b.addEventListener("click", function () { var step = +b.dataset.tm; if (step) show(at + step); else pop.close(); });
    });
    pop.addEventListener("click", function (e) {
      var a = e.target.closest("a");
      if (e.target === pop) pop.close();                                                         // the dimmed area around it
      else if (a && a.getAttribute("href").charAt(0) === "#") { opener = null; pop.close(); }    // a project on this page opens its case study
    });
    pop.addEventListener("keydown", function (e) {
      if (people.length < 2) return;
      if (e.key === "ArrowLeft") show(at - 1); else if (e.key === "ArrowRight") show(at + 1);
    });
    pop.addEventListener("close", function () { lock(false); if (opener) opener.focus({ preventScroll: true }); });
  }

  // ---------- Join the Team ----------
  var dlg = document.getElementById("joinForm");
  if (!dlg || !dlg.showModal) return;
  var form = dlg.querySelector("form"), status = dlg.querySelector(".qf-status"), send = dlg.querySelector(".qf-send");
  var from = null, opened = 0, inbox = dlg.dataset.email;

  function open(a) {
    from = a || null; opened = Date.now();
    dlg.classList.remove("done"); status.textContent = "";
    dlg.showModal(); lock(true);
    form.elements.role.focus();
  }
  document.querySelectorAll("[data-join]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); open(a); });
  });
  dlg.querySelectorAll("[data-jf-close]").forEach(function (b) { b.addEventListener("click", function () { dlg.close(); }); });
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", function () { lock(false); if (from) from.focus({ preventScroll: true }); });
  if (location.hash === "#join") open();

  function finish() { dlg.classList.add("done"); dlg.querySelector(".qf-done button").focus(); }
  function failed() {
    var a = document.createElement("a");
    a.href = "mailto:" + inbox; a.textContent = inbox;
    status.replaceChildren(dlg.dataset.failed + " ", a);
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    var d = { action: "join", page: location.href };
    ["role", "name", "phone", "email", "city", "link", "message", "company_url"].forEach(function (k) { d[k] = form.elements[k].value.trim(); });
    if (d.company_url || Date.now() - opened < 2500) { finish(); return; }   // bots: hidden field filled, or sent at once
    send.disabled = true; send.classList.add("busy"); status.textContent = dlg.dataset.sending;
    fetch(dlg.dataset.endpoint, { method: "POST", body: JSON.stringify(d) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.ok) { form.reset(); status.textContent = ""; finish(); }
        else if (res && res.error && res.error !== "Unknown action") status.textContent = res.error;   // something to correct in the form
        else failed();
      })
      .catch(failed)
      .then(function () { send.disabled = false; send.classList.remove("busy"); });
  });
})();
