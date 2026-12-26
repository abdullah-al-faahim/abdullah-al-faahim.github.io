// Small building blocks: elements, messages, dialogs.
import { icon } from "./icons.js?v=91c1a0dc8b";
export { icon };

/** h("a.btn", {href, onclick}, "text", child…). Text is always inserted as text. */
export function h(spec, props, ...children) {
  const [tag, ...cls] = spec.split(".");
  const el = document.createElement(tag || "div");
  if (cls.length) el.className = cls.join(" ");
  if (props && (props.nodeType || typeof props !== "object" || Array.isArray(props))) { children.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "icon") el.insertAdjacentHTML("afterbegin", icon(v));
    else if (k === "class") el.className += " " + v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list" && typeof v !== "string") el[k] = v;
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  add(el, children);
  return el;
}
export function add(el, children) {
  for (const c of [children].flat(5)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
export const button = (text, props = {}, kind = "line") => h(`button.btn.${kind}`, { type: "button", ...props }, text);
export const iconButton = (name, title, onclick, cls = "") => h("button.ib", { type: "button", icon: name, title, "aria-label": title, onclick, class: cls });

let shelf;
/** A message at the bottom. kind: ok, bad or info. */
export function toast(text, kind = "ok", action) {
  shelf ||= document.body.appendChild(h("div.toasts", { role: "status", "aria-live": "polite" }));
  const t = h(`div.toast.${kind}`, { icon: kind === "bad" ? "warning" : kind === "info" ? "info" : "check-circle" }, h("span", text), action && button(action[0], { onclick: () => { t.remove(); action[1](); } }, "small"));
  shelf.append(t);
  setTimeout(() => t.remove(), kind === "bad" ? 12000 : 6000);
}

/** A dialog; returns {close}. build(body, close) fills it. */
export function dialog(title, build, cls = "") {
  const box = h("dialog.dlg", { class: cls, "aria-label": title });
  const close = () => { box.close(); };
  const body = h("div.dlg-body");
  box.append(h("header", h("h2", title), iconButton("x", "Close", close)), body);
  box.addEventListener("close", () => box.remove());
  box.addEventListener("click", (e) => { if (e.target === box) close(); });
  document.body.append(box);
  build(body, close);
  box.showModal();
  return { close, box };
}

/** A yes-or-no question. */
export function ask(title, text, yes = "Yes", danger = false) {
  return new Promise((done) => {
    let answer = false;
    const d = dialog(title, (body, close) => {
      add(body, [h("p", text), h("div.row.end", button("Cancel", { onclick: close }), button(yes, { onclick: () => { answer = true; close(); } }, danger ? "danger" : "main"))]);
    }, "ask");
    d.box.addEventListener("close", () => done(answer));
  });
}

/** A small menu under a button. rows: [label, action, icon] */
export function menu(anchor, rows) {
  document.querySelector(".pop")?.remove();
  const pop = h("div.pop", { role: "menu" }, rows.map(([text, act, ic, cls]) => h("button", { type: "button", role: "menuitem", icon: ic, class: cls, onclick: () => { off(); act(); } }, text)));
  const off = () => { pop.remove(); document.removeEventListener("pointerdown", out, true); document.removeEventListener("keydown", esc, true); };
  const out = (e) => { if (!pop.contains(e.target)) off(); };
  const esc = (e) => { if (e.key === "Escape") { off(); anchor.focus(); } };
  (anchor.closest("dialog") || document.body).append(pop);
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, tall = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  pop.style.top = (r.bottom + tall + 8 > innerHeight && r.top > tall ? r.top - tall - 6 : r.bottom + 6) + "px";
  setTimeout(() => { document.addEventListener("pointerdown", out, true); document.addEventListener("keydown", esc, true); });
  pop.querySelector("button")?.focus();
}

export const slugify = (s) => String(s).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
export const plain = (s) => String(s ?? "").replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1").replace(/\*+/g, "").replace(/\s+/g, " ").trim();
export const today = () => new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10);   // Dhaka
export function ago(date) {
  const m = Math.round((Date.now() - new Date(date)) / 6e4);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 43200 ? `${Math.round(m / 1440)} d ago` : new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
export const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
