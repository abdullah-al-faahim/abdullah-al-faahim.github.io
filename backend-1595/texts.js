// "Edit any text": the real page, where a click on a text changes it. A text that belongs to a content file opens there;
// any other one is kept in content/page-texts.yml and put into the page by tools/apply_texts.py when the site is built.
import { h, add, button, toast, plain } from "./ui.js?v=b9368051cb";
import { Content, copy, same, isMap } from "./content.js?v=b9368051cb";

const FILE = "content/page-texts.yml";
const tidy = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const ATTRS = ["alt", "placeholder", "aria-label", "title"];

export async function textsScreen(t, params) {
  const { repo, screens, to } = t;
  let base = repo.sha(FILE), content = new Content(base ? await repo.text(FILE) : "texts: []\n"), data = copy(content.data);
  if (!Array.isArray(data.texts)) data.texts = [];

  // every text of the content files: words -> where it is
  const known = [];
  const walk = (v, path, s, entry) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i], s, entry));
    else if (isMap(v)) Object.entries(v).forEach(([k, x]) => walk(x, [...path, k], s, entry));
    else if (typeof v === "string" && v.length > 1 && !/^(\/|https?:|#|mailto:)/.test(v)) {
      const parts = path.map(String);
      for (const p of v.split(/\n\s*\n/)) known.push({ text: tidy(plain(p)), path: parts.join("/"), s, entry });
    }
  };
  const files = [...await repo.folder("content", "yml"), ...await repo.folder("content/pages", "yml")];
  for (const { path, text } of files) {
    if (path === FILE) continue;
    const mine = screens.filter((s) => s.file === path), folder = screens.find((s) => s.folder && path.startsWith(s.folder + "/"));
    let d;
    try { d = new Content(text).data; } catch (e) { continue; }
    for (const [k, v] of Object.entries(d)) { const s = mine.find((x) => !x.only || x.only.includes(k)) || folder; if (s) walk(v, [k], s, folder && path.split("/").pop().replace(/\.\w+$/, "")); }
  }
  const PAGE_FILE = { "/": "home", "/about/": "about", "/media-kit/": "media-kit", "/utopia/": "utopia", "/shop/": "shop", "/events/": "events", "/games/": "games", "/apps/": "apps", "/wall-of-fame/": "wall_of_fame", "/web-apps/zakat-calculator/": "zakat_calculator", "/web-apps/map-timeline/": "map_timeline" };
  const home = (text) => {   // where a text of the page comes from
    const w = tidy(text);
    let hits = known.filter((k) => k.text === w);
    if (!hits.length && w.length > 7) hits = known.filter((k) => k.text.includes(w));
    if (!hits.length) return null;
    const near = PAGE_FILE[page.split("/").slice(0, 2).join("/") + "/"] || PAGE_FILE[page];
    return hits.find((k) => k.s.name === near) || hits.find((k) => page === `/${k.entry}/`) || hits.find((k) => k.s.file === "content/site.yml") || (w.length > 11 ? hits[0] : null);   // a short word elsewhere is chance
  };

  let page = params.get("page") || "/", doc = null, marked = null;
  const list = h("datalist", { id: "pages" }), box = h("input", { type: "text", value: page, "aria-label": "Page", list: "pages", spellcheck: false });
  box.setAttribute("list", "pages");
  fetch("/sitemap.xml").then((r) => r.text()).then((x) => { list.append(...[...x.matchAll(/<loc>https?:\/\/[^/]+([^<]*\/)<\/loc>/g)].map((m) => h("option", { value: m[1] }))); }).catch(() => {});
  const view = h("iframe.page-view", { title: "The page", sandbox: "allow-same-origin" });
  const panel = h("div.panel.words-panel"), saveIt = button("Update", { onclick: () => store() }, "main"), done = h("div");
  const pages = [["/", "Home"], ["/about/", "About"], ["/utopia/", "Studio"], ["/apps/", "Apps"], ["/shop/", "Shop"], ["/events/", "Events"], ["/games/", "Games"], ["/blog/", "Blog"], ["/media-kit/", "Media kit"], ["/wall-of-fame/", "Wall of Fame"], ["/web-apps/zakat-calculator/", "Zakat calculator"], ["/web-apps/map-timeline/", "Map timeline"]];

  const isDirty = () => !same(data, content.data);
  const refresh = () => {
    t.setDirty(isDirty() || null);
    saveIt.disabled = !isDirty();
    done.replaceChildren(h("h2", `Changed texts (${data.texts.length})`), data.texts.length ? h("ul.log", data.texts.map((x, i) => h("li", h("span", x.text || "(removed)"), h("small", `${x.page === "*" ? "every page" : x.page} · was “${x.original}”`), button("Undo", { onclick: () => { data.texts.splice(i, 1); refresh(); paint(); } }, "small")))) : h("p", "None yet."));
  };
  const mine = (text) => data.texts.find((x) => (x.page === "*" || x.page === page) && (tidy(x.text) === tidy(text) || tidy(x.original) === tidy(text)));
  const set = (original, text, every) => {
    let e = data.texts.find((x) => tidy(x.original) === original && (x.page === "*" || x.page === page));
    if (tidy(text) === original) data.texts = data.texts.filter((x) => x !== e);
    else {
      if (!e) data.texts.push(e = { page, original, text });
      e.page = every ? "*" : page; e.text = text;
    }
    refresh();
  };
  const nodes = (el) => { const out = [], w = doc.createTreeWalker(el, 4); while (w.nextNode()) if (tidy(w.currentNode.data) && !w.currentNode.parentElement.closest("style,script,svg")) out.push(w.currentNode); return out; };
  const paint = () => {   // shows the changed words on the page
    if (!doc) return;
    for (const n of nodes(doc.body)) {
      n.first ??= n.data;
      const o = tidy(n.first), e = data.texts.find((x) => (x.page === page || x.page === "*") && tidy(x.original) === o);
      const now = e ? n.first.replace(/\S[\s\S]*\S|\S/, () => e.text) : n.first;
      if (n.data !== now) n.data = now;
    }
  };
  const row = (first, now, put, what) => {
    const from = home(first);
    if (from) {
      const q = new URLSearchParams({ field: from.path });
      return h("div.word", h("p.quote", first), h("p.hint", `${what ? what + " · " : ""}Part of ${from.s.group.label === from.s.label ? "" : from.s.group.label + " › "}${from.s.label}`), h("a.btn.small", { href: (from.entry ? to(from.s.name, from.entry) : to(from.s.name)) + "?" + q, icon: "pencil" }, "Edit it there"));
    }
    const e = mine(first), original = e ? tidy(e.original) : first;
    const input = h("textarea", { rows: Math.min(6, Math.ceil(now.length / 38) + 1), "aria-label": "Text" }), every = h("input", { type: "checkbox", checked: e?.page === "*" });
    input.value = e ? e.text : now;
    const push = () => { set(original, input.value.trim(), every.checked); put(input.value.trim()); };
    input.oninput = push; every.onchange = push;
    return h("div.word", what && h("p.hint", what), input, h("label.keep", every, "Change it on every page"));
  };
  const pick = (el) => {
    marked?.classList.remove("dash-on");
    marked = el;
    el.classList.add("dash-on");
    const found = nodes(el).slice(0, 30), rows = found.filter((n) => /[\p{L}\p{N}]/u.test(n.data)).map((n) => row(tidy(n.first ?? n.data), tidy(n.data), () => paint(), ""));
    for (const a of ATTRS) for (const x of [el, ...el.querySelectorAll(`[${a}]`)].slice(0, 12)) if (x.getAttribute?.(a) && tidy(x.getAttribute(a)) !== tidy(x.textContent)) rows.push(row(tidy(x.getAttribute(a)), tidy(x.getAttribute(a)), () => {}, { alt: "Description of the picture", placeholder: "Hint in the box", "aria-label": "Read out by screen readers", title: "Tooltip" }[a]));
    const a = el.closest("a[href]"), inside = a && a.getAttribute("href").match(/^\/(?!\/)[^#?]*/)?.[0];
    const pic = el.closest("img")?.getAttribute("src");
    panel.replaceChildren(h("h2", "Selected"), ...(rows.length ? rows : [h("p", "No text here.")]), ...(pic?.startsWith("/") ? [h("p.hint", "To change the picture, open Media › Library, find it and press Replace, or edit it where it belongs."), h("code", pic.split("?")[0])] : []), ...(inside && inside !== page ? [button("Go to this page", { icon: "caret-right", onclick: () => load(inside) }, "small")] : []));
    if (innerWidth < 900) panel.scrollIntoView({ behavior: "smooth" });
  };
  const load = async (p) => {
    page = p.startsWith("/") ? p : "/" + p;
    box.value = page;
    doc = null; marked = null;
    panel.replaceChildren(h("h2", "Click a text"), h("p", "Click any words on the page to change them here."));
    let html;
    try { const r = await fetch(page, { cache: "no-store" }); if (!r.ok) throw 0; html = await r.text(); } catch (e) { return toast("There is no page at " + page, "bad"); }
    const d = new DOMParser().parseFromString(html, "text/html");
    d.querySelectorAll("script, noscript, meta[http-equiv], base, iframe").forEach((x) => x.remove());
    d.head.prepend(Object.assign(d.createElement("base"), { href: location.origin + page }));
    d.head.append(Object.assign(d.createElement("style"), { textContent: "*{cursor:pointer!important;animation-play-state:paused!important}.rv{opacity:1!important;transform:none!important}.dash-over{outline:2px dashed #6b4aff!important;outline-offset:3px}.dash-on{outline:3px solid #6b4aff!important;outline-offset:3px}" }));
    view.srcdoc = "<!doctype html>" + d.documentElement.outerHTML;
    view.onload = () => {
      doc = view.contentDocument;
      nodes(doc.body).forEach((n) => { n.first = n.data; const e = content.data.texts?.find((x) => (x.page === page || x.page === "*") && tidy(x.text) === tidy(n.data)); if (e) n.first = n.data.replace(tidy(n.data), () => e.original); });   // already online: remember what it was
      paint();
      let over;
      const smallest = (e) => { const x = e.target.nodeType === 1 ? e.target : e.target.parentElement; return x.closest("svg") ? x.closest("svg").parentElement : x; };
      doc.addEventListener("mouseover", (e) => { over?.classList.remove("dash-over"); over = smallest(e); if (over !== doc.body) over.classList.add("dash-over"); });
      doc.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); const el = smallest(e); el.classList.remove("dash-over"); if (nodes(el).length > 30) return toast("Click closer to the words.", "info"); pick(el); }, true);
      doc.addEventListener("submit", (e) => e.preventDefault(), true);
    };
  };
  const find = h("input", { type: "search", placeholder: "Find words on this page", "aria-label": "Find words on this page", onkeydown: (e) => {
    if (e.key !== "Enter" || !doc || !find.value.trim()) return;
    const hit = nodes(doc.body).filter((n) => n.data.toLowerCase().includes(find.value.trim().toLowerCase())), n = hit[(hit.findIndex((x) => x.parentElement === marked) + 1) % hit.length];
    if (!n) return toast("These words aren't on this page.", "info");
    n.parentElement.scrollIntoView({ block: "center" }); pick(n.parentElement);   // also finds words in closed menus and dialogs
  } });
  const store = async () => {
    let out;
    try { out = content.write(data); } catch (e) { return toast(e.message, "bad"); }
    if (await t.save("Update page texts", [{ path: FILE, text: out, base }])) { base = repo.sha(FILE); content = new Content(out); data = copy(content.data); refresh(); }
  };
  box.onchange = () => load(box.value.trim());
  refresh();
  load(page);
  return h("div.screen.texts", h("div.head", h("h1", "Edit any text"), saveIt), h("p.lead", "Pick a page, then click the words you want to change. Words that appear only while a game or the cart is running can't be changed here."),
    h("div.row.filters", h("div.tabs", pages.map(([p, n]) => h("button", { type: "button", onclick: () => load(p) }, n))), h("span.gap"), box, list, find),
    h("div.two", view, h("aside", panel, h("section.panel", done))));
}
