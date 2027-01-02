/* The form and the result of /web-apps/zakat-calculator/. All sums are in engine.js. Nothing typed here is stored or sent. */
(function () {
  "use strict";
  var Z = window.Zakat, root = document.getElementById("zk"), form = document.getElementById("zkForm");
  if (!Z || !form) return;
  var D = Z.D, data = JSON.parse(document.getElementById("zkData").textContent), T = data.text;
  var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };

  // ---- Numbers: Bangla digits, and lakh and crore commas ----
  var BN = "০১২৩৪৫৬৭৮৯";
  function bn(s) { return String(s).replace(/\d/g, function (c) { return BN[c]; }); }
  function commas(s) { var end = s.slice(-3), head = s.slice(0, -3); return (head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," : "") + end; }
  function taka(d) { return "৳" + bn(commas(D.toString(D.round(d)))); }
  function percent(rate) { return bn(D.toString(D.mul(rate, D.of(100)), 3)) + "%"; }
  function day(iso) { var p = iso.split("-"); return bn(Number(p[2])) + " " + data.months[p[1] - 1] + " " + bn(p[0]); }
  function fill(s, o) { return String(s || "").replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }
  function words(d) {
    var n = Number(D.toString(D.round(d))), unit = n >= 1e7 ? [1e7, T.crore] : n >= 1e5 ? [1e5, T.lakh] : n >= 1e3 ? [1e3, T.thousand] : null;
    return unit ? fill(T.about, { amount: bn(String(Math.round(n / unit[0] * 10) / 10)) + " " + unit[1] }) : "";
  }
  /** What was typed as a plain number, "" when empty, null when it isn't a number. */
  function parse(raw) {
    var s = String(raw).replace(/[০-৯]/g, function (c) { return BN.indexOf(c); }).replace(/[,\s৳]/g, "");
    return s === "" ? "" : s.length <= 16 && /^(\d+(\.\d{0,4})?|\.\d{1,4})$/.test(s) ? s : null;
  }
  function read(input) {
    var v = parse(input.value);
    input.setAttribute("aria-invalid", String(v === null));
    return v || "";
  }

  // ---- Prices: the newest of the saved ones and prices.json; what the visitor types wins ----
  var base = data.prices, unit = "vori", edited = false;
  function showPrices() {
    $$("[data-rate]").forEach(function (i) { var k = i.dataset.rate.split(" "); i.value = bn(base[k[0]][k[1]]); i.removeAttribute("aria-invalid"); });
    edited = false;
  }
  function usable(p) {   // the same limits as the Android app; odd or old prices are left out
    if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(p.date) || !p.GOLD || !p.SILVER || p.date <= base.date || Date.parse(p.date) > Date.now() + 2 * 864e5) return false;
    return Z.KARATS.every(function (k, i) {
      var g = Number(p.GOLD[k]), s = Number(p.SILVER[k]), up = Z.KARATS[i - 1];
      return g >= 1000 && g <= 200000 && s >= 10 && s <= 5000 && (!up || (g <= Number(p.GOLD[up]) && s <= Number(p.SILVER[up])));
    });
  }

  // ---- Weights ----
  function box(metal, karat, part) { return $('[data-weight="' + metal + " " + karat + " " + part + '"]'); }
  function grams(metal, k) {
    return unit === "gram" ? D.of(read(box(metal, k, "gram"))) : Z.toGrams(read(box(metal, k, "vori")), read(box(metal, k, "ana")), read(box(metal, k, "roti")));
  }
  function setUnit(to) {   // the weight stays the same
    if (to === unit) return;
    var vori = Z.RULES.gramsPerVori, ana = D.div(vori, D.of(16)), roti = D.div(ana, D.of(6));
    var whole = function (a, b) { return D.of(D.toString(D.div(a, b)).split(".")[0]); };
    var put = function (i, d, places) { var s = D.toString(d, places); i.value = s === "0" ? "" : bn(s); i.removeAttribute("aria-invalid"); };
    Z.METALS.forEach(function (m) {
      Z.KARATS.forEach(function (k) {
        var g = grams(m, k);
        if (to === "gram") return put(box(m, k, "gram"), g, 4);
        g = D.div(D.round(D.mul(g, D.of(10000))), D.of(10000));
        var r = D.round(D.mul(D.div(g, roti), D.of(100))), all = D.div(r, D.of(100));   // in roti, two decimals
        var v = whole(all, D.of(96)); all -= D.mul(v, D.of(96));
        var a = whole(all, D.of(6)); all -= D.mul(a, D.of(6));
        put(box(m, k, "vori"), v); put(box(m, k, "ana"), a); put(box(m, k, "roti"), all, 2);
      });
    });
    unit = to;
    $$("[data-unit]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.unit === unit)); });
    $$("[data-part]").forEach(function (l) { l.hidden = (l.dataset.part === "gram") !== (unit === "gram"); });
    update();
  }

  // ---- The result ----
  var card = $("[data-card]"), rows = $("[data-rows]"), mini = $("[data-mini]"), copied = "", has = false;
  function row(label, value, cls) {
    [["dt", label], ["dd", value]].forEach(function (x) { var e = document.createElement(x[0]); e.textContent = x[1]; if (cls) e.className = cls; rows.appendChild(e); });
    copied += label + ": " + value + "\n";
  }
  function text(s, v) { var e = $(s); if (e.textContent !== v) e.textContent = v; }   // unchanged words aren't read out again

  function update() {
    var amounts = {}, prices = { GOLD: {}, SILVER: {} }, gold = {}, silver = {}, set = {};
    $$("[data-field]").forEach(function (i) { amounts[i.dataset.field] = read(i); });
    $$("[data-rate]").forEach(function (i) { var k = i.dataset.rate.split(" "); prices[k[0]][k[1]] = read(i); });
    $$("[data-setting]").forEach(function (i) { set[i.dataset.setting] = i.tagName === "SELECT" ? i.value : read(i); });
    Z.KARATS.forEach(function (k) { gold[k] = grams("GOLD", k); silver[k] = grams("SILVER", k); });
    var worn = {};
    $$("[data-worn]").forEach(function (i) { worn[i.dataset.worn] = read(i); });
    var r = Z.calculate({ amounts: amounts, gold: gold, silver: silver, wornGold: worn.GOLD, wornSilver: worn.SILVER }, prices, set);
    var c = r.byCategory, nisab = taka(r.nisabValue);
    has = Object.keys(amounts).some(function (f) { return D.pos(D.of(amounts[f])); }) || Z.KARATS.some(function (k) { return D.pos(gold[k]) || D.pos(silver[k]); });

    $("[data-worn-box]").hidden = Z.RULES.methods[set.method].jewelleryZakatable;
    text("[data-method-note]", data.methods[set.method].note);
    var sums = { cash: c.CASH, metals: c.GOLD + c.SILVER, business: c.BUSINESS + c.INVESTMENT, debts: r.liabilities };
    Object.keys(sums).forEach(function (k) { text('[data-sum="' + k + '"]', D.pos(sums[k]) ? (k === "debts" ? "−" : "") + taka(sums[k]) : ""); });
    text('[data-sum="settings"]', data.methods[set.method].name);
    $$("[data-price]").forEach(function (e) { var k = e.dataset.price.split(" "); e.textContent = taka(D.of(prices[k[0]][k[1]])) + "/" + data.names.gram; });

    card.className = "zk-card " + (!has ? "" : r.isDue ? "due" : "not-due");
    text("[data-state]", !has ? T.empty : r.isDue ? T.due : T.not_due);
    text("[data-amount]", r.isDue ? taka(r.zakat) : "");
    text("[data-sub]", !has ? fill(T.empty_text, { nisab: taka(Z.silverNisabValue(prices)) })
      : r.isDue ? [words(r.zakat), fill(T.due_text, { rate: percent(r.rate) })].filter(Boolean).join(" · ")
        : fill(T.not_due_text, { short: taka(r.shortOfNisab) }));

    $("[data-break]").hidden = !has;
    rows.textContent = ""; copied = "";
    if (has) {
      [["CASH", T.cash], ["GOLD", data.names.gold], ["SILVER", data.names.silver], ["BUSINESS", T.business], ["INVESTMENT", T.investment]].forEach(function (x) { if (D.pos(c[x[0]])) row(x[1], taka(c[x[0]])); });
      r.lines.forEach(function (l) {
        var metal = l.metal && data.names[l.metal.toLowerCase()];
        if (l.type === "resaleCut") row(fill(T.cut, { metal: metal, percent: bn(D.toString(l.percent, 2)) }), "−" + taka(l.amount), "quiet");
        if (l.type === "wornExempt") row(fill(T.worn, { metal: metal, grams: bn(D.toString(l.grams, 3)) }), "−" + taka(l.amount), "quiet");
      });
      row(T.total, taka(r.totalAssets), "strong");
      if (D.pos(r.liabilities)) row(r.debtsDeducted ? T.debts : T.debts_kept, (r.debtsDeducted ? "−" : "") + taka(r.liabilities), r.debtsDeducted ? "" : "quiet");
      row(T.net, taka(r.netWealth), "strong");
      row(T.nisab, nisab);
      row(T.rate, percent(r.rate));
      row(T.pay, taka(r.zakat), "total");
      text("[data-why]", fill(T["why_" + { GOLD_ONLY: "gold_only", SILVER_ONLY: "silver_only", MIXED_SILVER: "mixed", SILVER: "silver", GOLD: "gold" }[r.nisabRule]], { nisab: nisab }));
      var when = $("[data-when]");
      when.hidden = edited; when.textContent = fill(T.price_date, { date: day(base.date) });
    }
    mini.firstElementChild.textContent = r.isDue ? T.mini_due : T.mini_not_due;
    mini.lastElementChild.textContent = r.isDue ? taka(r.zakat) : "";
    showMini();
  }

  // The bar at the bottom of a phone while the result is out of view
  var seen = false, near = false;
  function showMini() { mini.hidden = !(has && near && !seen); }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; showMini(); }, { threshold: .2 }).observe(card);
    new IntersectionObserver(function (e) { near = e[e.length - 1].isIntersecting; showMini(); }).observe(form);
  }

  // ---- Events ----
  form.addEventListener("submit", function (e) { e.preventDefault(); });
  form.addEventListener("input", function (e) { if (e.target.dataset.rate) edited = true; update(); });
  form.addEventListener("focusout", function (e) {   // 500000 -> ৫,০০,০০০
    var v = e.target.dataset.field && parse(e.target.value);
    if (v) { var p = v.split("."); e.target.value = bn(commas(p[0].replace(/^0+(?=\d)/, "") || "0") + (p[1] ? "." + p[1] : "")); }
  });
  $$("[data-unit]").forEach(function (b) { b.addEventListener("click", function () { setUnit(b.dataset.unit); }); });
  $("[data-reset-prices]").addEventListener("click", function () { showPrices(); update(); });
  $("[data-reset]").addEventListener("click", function () {
    $$("[data-field], [data-weight], [data-worn], input[data-setting]").forEach(function (i) { i.value = ""; });
    update();
    form.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  });
  $("[data-copy]").addEventListener("click", function () {
    var label = this.querySelector("span");
    navigator.clipboard.writeText(copied + location.origin + location.pathname).then(function () {
      label.textContent = T.copied;
      setTimeout(function () { label.textContent = T.copy; }, 2000);
    }).catch(function () {});
  });

  function useBase() {
    if (!edited) showPrices();
    $$("[data-price-date]").forEach(function (e) { e.textContent = day(base.date); });
    text('[data-nisab="silver"]', taka(Z.silverNisabValue(base)));
    text('[data-nisab="gold"]', taka(Z.goldNisabValue(base)));
    update();
  }
  useBase();
  fetch("/zakat-calculator-app/prices.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; })
    .then(function (p) { if (usable(p)) { base = p; useBase(); } }).catch(function () {});
})();
