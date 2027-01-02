// The Designs gallery on pages other than the home page (built by tools/site_designs.py):
// category filters and "show all". Same behaviour as the home page's gallery. The popup is in case-study.js.
(function () {
  var grid = document.getElementById("grid");
  if (!grid) return;
  var FIRST = window.matchMedia("(max-width: 720px)").matches ? 6 : 12, expanded = false, current = "all";
  var cards = Array.prototype.slice.call(grid.querySelectorAll(".card"));
  var filters = document.querySelectorAll("#filters button"), more = document.getElementById("more");

  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var match = current === "all" || c.dataset.c === current;
      var visible = match && (expanded || current !== "all" || shown < FIRST);
      c.hidden = !visible;
      if (visible) shown++;
    });
    if (more) more.hidden = expanded || current !== "all";
  }
  filters.forEach(function (b) {
    b.addEventListener("click", function () {
      current = b.dataset.c;
      filters.forEach(function (o) { o.setAttribute("aria-pressed", o === b); });
      apply();
    });
  });
  if (more) more.addEventListener("click", function () {
    expanded = true; apply();
    if (cards[FIRST]) cards[FIRST].focus();
  });
  apply();
})();
