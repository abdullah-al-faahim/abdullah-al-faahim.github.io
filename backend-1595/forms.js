// Turns fields (config.yml) and data into inputs. The data object is changed in place; changed() is called after every edit.
import { h, add, button, iconButton, icon, menu, ask, plain } from "./ui.js?v=b9368051cb";
import { complete, copy, isMap } from "./content.js?v=b9368051cb";
import { editor } from "./markdown.js?v=b9368051cb";

let ids = 0;
const folderOf = (f, fallback) => (f.media_folder || fallback).replace(/^\/|\/$/g, "");

/** The words that stand for a list entry when it is folded. */
function summary(item, f) {
  if (!isMap(item)) return plain(item) || "Empty";
  const byName = ["title", "name", "label", "heading", "q", "term", "event", "group", "number", "value", "text", "original"].map((k) => item[k]).find((v) => v !== undefined && v !== null && v !== "" && typeof v !== "object");
  const any = Object.values(item).find((v) => typeof v === "string" && v);
  return plain(byName ?? any ?? "").slice(0, 110) || `New ${f.label_singular || "entry"}`;
}
const picture = (item) => (isMap(item) ? ["image", "cover", "logo", "photo", "poster", "picture"].map((k) => item[k]).find((v) => typeof v === "string" && v) || (Array.isArray(item.screens) && item.screens[0]) : null);

export class Form {
  /** ctx: {media, folder, options(relation) -> Promise<[{value,label}]>, changed()} */
  constructor(ctx) { this.ctx = ctx; this.target = ctx.reveal || null; }

  changed() { this.ctx.changed(); }

  /** Inputs for all fields of an object. */
  fields(fields, data, path = []) {
    return complete(fields, [data]).map((f) => this.field(f, data, path));
  }

  field(f, data, path) {
    const at = [...path, f.name], id = "f" + ++ids;
    const value = data[f.name];
    const set = (v) => {
      if ((v === "" || v === undefined || v === null || (v === false && !f.default)) && !(f.name in data)) return;   // nothing there, nothing to add
      if (v === undefined) delete data[f.name]; else data[f.name] = v;
      this.changed();
    };
    const w = f.widget || "string";
    const el = this[{ object: "object", list: "list", boolean: "boolean", image: "file", file: "file", select: "select", relation: "relation", number: "number", datetime: "date", markdown: "markdown" }[w] || "string"](f, value, set, { id, data, at });
    el.dataset.path = at.join("/");
    if (this.target && at.join("/") === this.target) setTimeout(() => { el.scrollIntoView({ block: "center" }); el.classList.add("found"); el.querySelector("input,textarea,select")?.focus({ preventScroll: true }); }, 60);
    return el;
  }

  onTheWay(at) { const p = at.join("/"); return this.target && (this.target === p || this.target.startsWith(p + "/")); }

  wrap(f, id, input) {
    return h("div.field", h("label", { for: id }, f.label || f.name, f.required === false && h("i", "optional")), input, f.hint && h("p.hint", f.hint));
  }

  string(f, value, set, { id }) {
    const v = value === undefined || value === null ? "" : String(value), was = typeof value;
    const back = (s) => (was === "number" && s !== "" && String(Number(s)) === s ? Number(s) : s);
    const long = f.widget === "text" || v.includes("\n") || v.length > 90;
    const input = long ? h("textarea", { id, rows: Math.min(12, Math.max(2, Math.ceil(v.length / 85) + v.split("\n").length - 1)) }) : h("input", { id, type: "text" });
    input.value = v;
    input.addEventListener("input", () => { set(back(input.value)); if (long) { input.style.height = "auto"; input.style.height = Math.min(480, input.scrollHeight + 4) + "px"; } });
    return this.wrap(f, id, input);
  }

  number(f, value, set, { id }) {
    const input = h("input", { id, type: "number", step: f.value_type === "int" ? "1" : "any", min: f.min });
    input.value = value ?? "";
    input.oninput = () => set(input.value === "" ? undefined : Number(input.value));
    return this.wrap(f, id, input);
  }

  date(f, value, set, { id }) {
    const v = String(value ?? ""), day = /^\d{4}-\d\d-\d\d/.test(v);
    if (v && !day) return this.string({ ...f, widget: "string" }, value, set, { id });
    const input = h("input", { id, type: "date" });
    input.value = v.slice(0, 10);
    input.oninput = () => set(input.value);
    return this.wrap(f, id, input);
  }

  boolean(f, value, set, { id }) {
    const input = h("input", { id, type: "checkbox", checked: value === undefined || value === null ? !!f.default : !!value });
    input.onchange = () => set(input.checked);
    return h("div.field.check", h("label.switch", { for: id }, input, h("b"), h("span", f.label || f.name)), f.hint && h("p.hint", f.hint));
  }

  options(select, rows, value, f) {
    const v = value ?? f.default ?? "";
    select.replaceChildren(...(f.required === false || v === "" ? [h("option", { value: "" }, "—")] : []), ...rows.map((o) => (isMap(o) ? h("option", { value: String(o.value) }, o.label) : h("option", { value: String(o) }, String(o)))));
    if (v !== "" && ![...select.options].some((o) => o.value === String(v))) select.append(h("option", { value: String(v) }, String(v)));
    select.value = String(v);
  }

  select(f, value, set, { id, data }) {
    const input = h("select", { id });
    this.options(input, f.options || [], value, f);
    const real = (s) => { const o = (f.options || []).find((x) => String(isMap(x) ? x.value : x) === s); return o === undefined ? s : isMap(o) ? o.value : o; };
    input.onchange = () => { data[f.name] = real(input.value); this.changed(); };
    return this.wrap(f, id, input);
  }

  relation(f, value, set, { id, data }) {
    if (!f.multiple) {
      const input = h("select", { id });
      this.options(input, [], value, f);
      this.ctx.options(f).then((rows) => this.options(input, rows, data[f.name], f));
      input.onchange = () => { data[f.name] = input.value; this.changed(); };
      return this.wrap(f, id, input);
    }
    const chosen = h("ol.picks"), add_ = h("select", { id }), names = new Map();
    const list = () => (Array.isArray(data[f.name]) ? data[f.name] : []);
    const put = (v) => { data[f.name] = v; draw(); this.changed(); };
    const draw = () => {
      chosen.replaceChildren(...list().map((v, i) => h("li", h("span", names.get(String(v)) || String(v)),
        iconButton("caret-up", "Move up", () => { const l = [...list()]; if (i) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; put(l); } }),
        iconButton("x", "Remove", () => put(list().filter((_, n) => n !== i))))));
      add_.replaceChildren(h("option", { value: "" }, "Add…"), ...[...names].filter(([v]) => !list().map(String).includes(v)).map(([v, t]) => h("option", { value: v }, t)));
    };
    add_.onchange = () => { if (add_.value) put([...list(), add_.value]); };
    draw();
    this.ctx.options(f).then((rows) => { rows.forEach((o) => names.set(String(o.value), o.label)); draw(); });
    return this.wrap(f, id, h("div", chosen, add_));
  }

  file(f, value, set, { id }) {
    const images = f.widget !== "file", { media } = this.ctx;
    const view = h("div.pic-view"), input = h("input", { id, type: "text", placeholder: "No " + (images ? "picture" : "file") });
    const draw = () => {
      view.replaceChildren(input.value ? (images ? media.img(input.value) : h("span.doc", { icon: "file-text" }, input.value.split("/").pop())) : h("span.none", { icon: images ? "image" : "file-text" }));
      drop.hidden = !input.value;
    };
    const put = (v) => { input.value = v; set(v); draw(); };
    const folder = folderOf(f, this.ctx.folder);
    const drop = button("Remove", { onclick: () => put("") }, "small");
    input.value = value ?? "";
    input.onchange = () => put(input.value.trim());
    view.onclick = () => media.choose({ folder, images }).then((v) => v && put(v));
    const box = h("div.pic", view, h("div.pic-side", h("div.row", button(images ? "Choose or upload" : "Choose or upload a file", { icon: "upload", onclick: view.onclick }, "small"), drop), input));
    box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("drop"); });
    box.addEventListener("dragleave", () => box.classList.remove("drop"));
    box.addEventListener("drop", async (e) => {
      e.preventDefault(); e.stopPropagation(); box.classList.remove("drop");
      const got = await media.take([...e.dataTransfer.files].slice(0, 1), folder);
      if (got.length) put("/" + got[0]);
    });
    draw();
    return this.wrap(f, id, box);
  }

  markdown(f, value, set, { id }) {
    return this.wrap(f, id, editor(value ?? "", set, this.ctx, id));
  }

  object(f, value, set, { data, at }) {
    const inner = h("div.group-body");
    const box = h("details.group", { open: !!(this.onTheWay(at) || (!f.collapsed && at.length > 1)) }, h("summary", h("b", f.label || f.name), h("span", { icon: "caret-down" })), inner);
    const fill = () => {
      if (inner.childNodes.length) return;
      let target = data[f.name], form = this;
      if (!isMap(target)) {   // added to the content only when something is filled in
        target = {};
        form = Object.create(this);
        form.changed = () => { if (Object.keys(target).length) data[f.name] = target; this.changed(); };
      }
      add(inner, [f.hint && h("p.hint", f.hint), form.fields(f.fields, target, at)]);
    };
    if (box.open) fill();
    box.addEventListener("toggle", () => box.open && fill());
    return box;
  }

  list(f, value, set, ctx) {
    const { data, at, id } = ctx;
    const objects = f.fields || f.types;
    const items = () => (Array.isArray(data[f.name]) ? data[f.name] : []);
    if (!objects && !f.field) {   // short words: one per line
      const input = h("textarea.lines", { id, rows: Math.min(14, Math.max(3, items().length + 1)) });
      const numbers = items().length && items().every((x) => typeof x === "number");
      input.value = items().join("\n");
      input.oninput = () => { const v = input.value.split("\n").map((s) => s.trim()).filter(Boolean); if (v.length || f.name in data) { data[f.name] = numbers ? v.map((s) => (isNaN(s) ? s : Number(s))) : v; this.changed(); } };
      return this.wrap({ ...f, hint: [f.hint, "One per line."].filter(Boolean).join(" ") }, id, input);
    }
    const rows = h("div.rows"), count = h("small");
    const one = (f.label_singular || (f.label || f.name).replace(/ies$/, "y").replace(/s$/, "")).toLowerCase();
    let open = -1;
    const put = (list, openAt = -1) => { data[f.name] = list; open = openAt; draw(); this.changed(); };
    const move = (from, to) => { const l = [...items()]; if (to < 0 || to >= l.length) return; l.splice(to, 0, l.splice(from, 1)[0]); put(l); rows.children[to]?.querySelector(".row-open")?.focus(); };
    const typeOf = (item) => f.types?.find((t) => t.name === item?.[f.typeKey || "type"]);
    const blank = (type) => {
      if (!objects) return "";
      const o = type ? { [f.typeKey || "type"]: type.name } : {};
      for (const x of type ? type.fields : f.fields) if (x.default !== undefined && x.default !== "" && x.widget !== "boolean") o[x.name] = copy(x.default);
      return o;
    };
    const insert = (top, type) => { const l = [...items()]; top ? l.unshift(blank(type)) : l.push(blank(type)); put(l, top ? 0 : l.length - 1); rows.children[top ? 0 : rows.children.length - 1]?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
    const adder = (top) => button(top ? "Add at the top" : `Add ${one}`, { icon: "plus", onclick: (e) => (f.types ? menu(e.currentTarget, f.types.map((t) => [t.label, () => insert(top, t)])) : insert(top)) }, top ? "small" : "main");
    const row = (item, i) => {
      const body = h("div.row-body"), title = h("b"), type = typeOf(item), pic = picture(item);
      const name = () => { title.textContent = summary(items()[i], { ...f, label_singular: one }); };
      const fill = () => {
        if (body.childNodes.length) return;
        if (isMap(item)) add(body, this.fields((type ? type.fields : f.fields) || [], item, [...at, i]));
        else body.append(this.field({ ...f.field, name: i, label: f.field?.label || "Text" }, items(), at));
      };
      const el = h("div.row-item", { class: item?.hidden || item?.status === "draft" ? "off" : "" });
      const toggle = (on = !el.classList.contains("open")) => { el.classList.toggle("open", on); head.setAttribute("aria-expanded", on); if (on) fill(); };
      const head = h("button.row-open", { type: "button", "aria-expanded": "false", onclick: () => toggle() }, pic && h("span.row-pic", this.ctx.media.img(pic)), title, type && h("em", type.label), item?.hidden && h("em", "Hidden"));
      const grip = h("span.grip", { icon: "dots-six-vertical", title: "Drag to move" });
      add(el, [h("div.row-head", grip, head,
        iconButton("caret-up", "Move up", () => move(i, i - 1)), iconButton("caret-down", "Move down", () => move(i, i + 1)),
        iconButton("dots-three-vertical", "More", (e) => menu(e.currentTarget, [
          ["Duplicate", () => { const l = [...items()]; l.splice(i + 1, 0, copy(l[i])); put(l, i + 1); }, "copy"],
          ["Move to the top", () => move(i, 0), "caret-up"],
          ["Remove", async () => { if (!isMap(item) || !Object.keys(item).length || (await ask("Remove it?", `“${summary(item, f)}” is taken off the list. Nothing changes on the site until you save.`, "Remove", true))) put(items().filter((_, n) => n !== i)); }, "trash", "bad"]]))), body]);
      el.addEventListener("input", name); el.addEventListener("change", name);
      grip.addEventListener("pointerdown", () => { el.draggable = true; });
      el.addEventListener("dragstart", (e) => { if (e.target !== el) return; e.dataTransfer.setData("text/row", i); e.dataTransfer.effectAllowed = "move"; rows.dataset.from = i; el.classList.add("moving"); });
      el.addEventListener("dragend", () => { el.draggable = false; delete rows.dataset.from; el.classList.remove("moving"); rows.querySelectorAll(".over").forEach((x) => x.classList.remove("over")); });
      el.addEventListener("dragover", (e) => { if (rows.dataset.from === undefined) return; e.preventDefault(); e.stopPropagation(); el.classList.add("over"); });
      el.addEventListener("dragleave", () => el.classList.remove("over"));
      el.addEventListener("drop", (e) => { if (rows.dataset.from === undefined) return; e.preventDefault(); e.stopPropagation(); move(+rows.dataset.from, i); });
      name();
      if (i === open || this.onTheWay([...at, i])) toggle(true);
      return el;
    };
    const draw = () => { const l = items(); rows.replaceChildren(...l.map(row)); count.textContent = l.length; top.hidden = l.length < 4; };
    const top = adder(true);
    const box = h("div.field.listbox", h("div.list-head", h("b", f.label || f.name), count, top), f.hint && h("p.hint", f.hint), rows, adder(false));
    if (objects && f.fields) f = { ...f, fields: complete(f.fields, items()) };
    draw();
    return box;
  }
}
export { icon };
