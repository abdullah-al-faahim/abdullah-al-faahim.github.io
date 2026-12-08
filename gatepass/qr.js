/* Gatepass QR encoder: byte mode, error correction M, versions 1 to 10 (up to 213 bytes). Written for Gatepass, no dependencies.
   Runs in the browser (tickets, check-in) and in Google Apps Script (the e-mail tickets), so it has no DOM calls.
   QR.matrix(text) -> {size, get(x, y)}   QR.svg(text, opts)   QR.table(text, opts)  (an HTML table, for e-mail) */
(function (root) {
  "use strict";
  var ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];   // error correction codewords per block, level M
  var BLK = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];             // number of blocks, level M

  function raw(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; }
  function dataCw(v) { return Math.floor(raw(v) / 8) - ECC[v] * BLK[v]; }
  function utf8(s) { var u = unescape(encodeURIComponent(s)), b = []; for (var i = 0; i < u.length; i++) b.push(u.charCodeAt(i)); return b; }
  function gmul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
  function divisor(deg) {
    var r = [], i, j, root = 1;
    for (i = 0; i < deg - 1; i++) r.push(0);
    r.push(1);
    for (i = 0; i < deg; i++) { for (j = 0; j < r.length; j++) { r[j] = gmul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = gmul(root, 2); }
    return r;
  }
  function remainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= gmul(c, f); }); });
    return r;
  }
  function align(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, size = v * 4 + 17, step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, res = [6];
    for (var p = size - 7; res.length < n; p -= step) res.splice(1, 0, p);
    return res;
  }

  function matrix(text) {
    var bytes = utf8(String(text)), v, i, j;
    for (v = 1; v <= 10; v++) if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataCw(v) * 8) break;
    if (v > 10) throw new Error("QR: text too long");
    // data bits
    var bits = [];
    function put(val, len) { for (var k = len - 1; k >= 0; k--) bits.push((val >>> k) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCw(v) * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = [];
    for (i = 0; i < bits.length; i += 8) { var by = 0; for (j = 0; j < 8; j++) by = (by << 1) | bits[i + j]; data.push(by); }
    // error correction, interleaved
    var nb = BLK[v], el = ECC[v], rawCw = Math.floor(raw(v) / 8), nShort = nb - rawCw % nb, shortLen = Math.floor(rawCw / nb), div = divisor(el), blocks = [], k = 0;
    for (i = 0; i < nb; i++) {
      var dl = shortLen - el + (i < nShort ? 0 : 1), dat = data.slice(k, k + dl); k += dl;
      var ec = remainder(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ec));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++) for (j = 0; j < nb; j++) if (i !== shortLen - el || j >= nShort) all.push(blocks[j][i]);
    // module grid
    var size = v * 4 + 17, mod = [], fn = [];
    for (i = 0; i < size; i++) { mod.push([]); fn.push([]); for (j = 0; j < size; j++) { mod[i].push(false); fn[i].push(false); } }
    function set(x, y, dark) { mod[y][x] = dark; fn[y][x] = true; }
    for (i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
        if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(xx, yy, d !== 2 && d !== 4);
      }
    });
    var ap = align(v), na = ap.length;
    for (i = 0; i < na; i++) for (j = 0; j < na; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
      for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) set(ap[i] + ax, ap[j] + ay, Math.max(Math.abs(ax), Math.abs(ay)) !== 1);
    }
    function format(mask) {
      var rem = mask; for (var q = 0; q < 10; q++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var f = ((mask << 10) | rem) ^ 0x5412;
      function bit(n) { return ((f >>> n) & 1) !== 0; }
      for (var a = 0; a <= 5; a++) set(8, a, bit(a));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (a = 9; a < 15; a++) set(14 - a, 8, bit(a));
      for (a = 0; a < 8; a++) set(size - 1 - a, 8, bit(a));
      for (a = 8; a < 15; a++) set(8, size - 15 + a, bit(a));
      set(8, size - 8, true);
    }
    format(0);
    if (v >= 7) {
      var r = v; for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      var vb = (v << 12) | r;
      for (i = 0; i < 18; i++) { var bt = ((vb >>> i) & 1) !== 0, a1 = size - 11 + i % 3, b1 = Math.floor(i / 3); set(a1, b1, bt); set(b1, a1, bt); }
    }
    // place codewords
    var n = 0, total = all.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && n < total) { mod[y][x] = ((all[n >>> 3] >>> (7 - (n & 7))) & 1) !== 0; n++; }
      }
    }
    function mask(m) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        if (fn[y][x]) continue;
        var inv;
        switch (m) {
          case 0: inv = (x + y) % 2 === 0; break;
          case 1: inv = y % 2 === 0; break;
          case 2: inv = x % 3 === 0; break;
          case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: inv = x * y % 2 + x * y % 3 === 0; break;
          case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
          default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
        }
        if (inv) mod[y][x] = !mod[y][x];
      }
    }
    function penalty() {
      var p = 0, y, x, run, dark = 0;
      for (var pass = 0; pass < 2; pass++) for (y = 0; y < size; y++) {
        run = 1;
        for (x = 1; x < size; x++) {
          var a = pass ? mod[x][y] : mod[y][x], b = pass ? mod[x - 1][y] : mod[y][x - 1];
          if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
      for (y = 0; y < size; y++) for (x = 0; x < size; x++) {
        if (mod[y][x]) dark++;
        if (x < size - 1 && y < size - 1 && mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) p += 3;
      }
      return p + (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
    }
    var best = 0, bestP = 1e9;
    for (var m = 0; m < 8; m++) { mask(m); format(m); var pn = penalty(); if (pn < bestP) { bestP = pn; best = m; } mask(m); }
    mask(best); format(best);
    return { size: size, get: function (x, y) { return x >= 0 && y >= 0 && x < size && y < size && mod[y][x]; } };
  }

  /* SVG string; margin = quiet zone in modules (4 is the standard) */
  function svg(text, o) {
    o = o || {};
    var q = matrix(text), m = o.margin == null ? 2 : o.margin, s = q.size + m * 2, d = "";
    for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.get(x, y)) d += "M" + (x + m) + " " + (y + m) + "h1v1h-1z";
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + " " + s + '" shape-rendering="crispEdges"' + (o.label ? ' role="img" aria-label="' + o.label + '"' : ' aria-hidden="true"') + '><rect width="' + s + '" height="' + s + '" fill="' + (o.bg || "#fff") + '"/><path d="' + d + '" fill="' + (o.fg || "#000") + '"/></svg>';
  }

  /* An HTML table of coloured cells: shows in every e-mail app, with no images and no scripts. cell = pixels per module */
  function table(text, o) {
    o = o || {};
    var q = matrix(text), m = o.margin == null ? 2 : o.margin, c = o.cell || 4, fg = o.fg || "#000000", bg = o.bg || "#ffffff", s = q.size + m * 2, html = "", x, y;
    /* neighbouring cells of one colour are merged into a single wider cell (colspan): the same picture in about a third of the HTML, so Gmail does not clip the e-mail (it cuts after about 100 KB) */
    var td = function (col, n) { return '<td colspan="' + n + '" width="' + c * n + '" height="' + c + '" bgcolor="' + col + '" style="width:' + c * n + "px;height:" + c + "px;font-size:0;line-height:0;padding:0;background:" + col + ";background-image:linear-gradient(" + col + "," + col + ');">&nbsp;</td>'; };
    for (y = 0; y < s; y++) {
      html += "<tr>";
      for (x = 0; x < s;) {
        var col = q.get(x - m, y - m) ? fg : bg, n = 1;
        while (x + n < s && (q.get(x + n - m, y - m) ? fg : bg) === col) n++;
        html += td(col, n); x += n;
      }
      html += "</tr>";
    }
    return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-spacing:0;margin:0 auto;">' + html + "</table>";
  }

  var QR = { matrix: matrix, svg: svg, table: table };
  if (typeof module !== "undefined" && module.exports) module.exports = QR; else root.QR = QR;
})(typeof self !== "undefined" ? self : this);
