// Content files (YAML, and Markdown with YAML on top) <-> plain data. Comments and untouched entries stay as they are.
import { YAML } from "./vendor/libs.js?v=91c1a0dc8b";

const OPTIONS = { version: "1.1", customTags: (tags) => tags.filter((t) => t !== "timestamp" && !/timestamp$/.test(t?.tag || "")), merge: false };   // the site is built with a YAML 1.1 reader
const DATE = /^\d{4}-\d\d?-\d\d?([Tt ].*)?$/;

export const isMap = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isMap(a) || !isMap(b)) return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => x in b && same(a[x], b[x]));
}
export const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function create(doc, value) {
  const node = doc.createNode(value);
  YAML.visit(node, { Scalar(_, n) {
    if (typeof n.value !== "string") return;
    if (DATE.test(n.value)) n.type = "QUOTE_DOUBLE";   // stays text
    else if (n.value.includes("\n")) n.type = "BLOCK_LITERAL";
  } });
  return node;
}

function patch(doc, node, before, after) {
  if (same(before, after)) return node;
  if (YAML.isMap(node) && isMap(after) && isMap(before)) {
    for (const k of Object.keys(before)) if (!(k in after)) node.delete(k);
    for (const k of Object.keys(after)) {
      if (k in before && same(before[k], after[k])) continue;
      const old = k in before ? node.get(k, true) : null;
      node.set(k, old ? patch(doc, old, before[k], after[k]) : create(doc, after[k]));
    }
    return node;
  }
  if (YAML.isSeq(node) && Array.isArray(after) && Array.isArray(before)) {
    const from = new Array(after.length).fill(-1), used = new Set();
    after.forEach((v, i) => { if (i < before.length && same(before[i], v)) { from[i] = i; used.add(i); } });
    after.forEach((v, i) => { if (from[i] < 0) { const j = before.findIndex((b, n) => !used.has(n) && same(b, v)); if (j >= 0) { from[i] = j; used.add(j); } } });
    const nodes = after.map((v, i) => {
      if (from[i] >= 0) return node.items[from[i]];
      if (i < before.length && !used.has(i)) { used.add(i); return patch(doc, node.items[i], before[i], v); }
      return create(doc, v);
    });
    if (!before.length) node.flow = false;
    node.items = nodes;
    return node;
  }
  if (YAML.isScalar(node) && !isMap(after) && !Array.isArray(after)) {
    const plainDate = node.type === "PLAIN" && DATE.test(String(node.value));
    const made = create(doc, after);
    if (plainDate && DATE.test(String(after))) made.type = "PLAIN";
    else if (typeof after === "string" && !after.includes("\n") && !DATE.test(after) && /^QUOTE/.test(node.type || "")) made.type = node.type;
    made.comment = node.comment;
    made.commentBefore = node.commentBefore;
    return made;
  }
  return create(doc, after);
}

export class Content {
  /** text: the file; markdown: YAML between --- lines, then the body. */
  constructor(text, markdown = false) {
    this.crlf = text.includes("\r\n");
    text = text.replace(/\r\n/g, "\n");
    this.markdown = markdown;
    let head = text;
    this.body = "";
    if (markdown) {
      const m = text.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n?([\s\S]*)$/);
      head = m ? m[1] + "\n" : "";
      this.body = m ? m[2] : text;
    }
    this.source = head;
    this.data = this.read(head);
  }

  read(source) {
    const doc = YAML.parseDocument(source, OPTIONS);
    if (doc.errors.length) throw new Error("This file has a mistake in it: " + doc.errors[0].message.split("\n")[0]);
    return doc.toJS() ?? {};
  }

  /** The file with this data (and body) in it. */
  write(data, body = this.body) {
    let head = this.source;
    if (!same(this.data, data)) {
      const doc = YAML.parseDocument(this.source, OPTIONS);
      doc.contents = doc.contents ? patch(doc, doc.contents, this.data, data) : create(doc, data);
      head = doc.toString({ lineWidth: 0, flowCollectionPadding: true, indentSeq: !/^\s*[\w-]+:[ \t]*\n(?:#.*\n)*- /m.test(this.source) });
      const loose = (l) => l.replace(/([[{])\s+/g, "$1").replace(/\s+([\]}])/g, "$1").trimEnd();   // lines that differ in spacing only stay as they were
      const old = new Map(this.source.split("\n").map((l) => [loose(l), l])), tidy = head.split("\n").map((l) => old.get(loose(l)) ?? l).join("\n");
      if (same(this.read(tidy), data)) head = tidy;
      if (!same(this.read(head), data)) throw new Error("This couldn't be saved safely. Nothing was changed.");
    }
    const words = body === this.body && body ? body : (/^\n/.test(body) ? "" : "\n") + body.replace(/\s*$/, "\n");
    const out = this.markdown ? `---\n${head.replace(/\n*$/, "\n")}---\n${words}` : head;
    return this.crlf ? out.replace(/\n/g, "\r\n") : out;
  }
}

// ---- Fields for content that has none in config.yml: made from its keys and values
const IMAGE = /\.(png|jpe?g|webp|svg|gif|avif)$/i;
export const label = (key) => (key[0].toUpperCase() + key.slice(1)).replace(/_/g, " ");

function guess(key, values) {
  const v = values.filter((x) => x !== null && x !== undefined);
  const f = { name: key, label: label(key), required: false };
  if (v.length && v.every((x) => typeof x === "boolean")) return { ...f, widget: "boolean" };
  if (v.length && v.every((x) => typeof x === "number")) return { ...f, widget: "number" };
  if (v.some(isMap)) return { ...f, widget: "object", fields: guessAll(v.filter(isMap)) };
  if (v.some(Array.isArray)) {
    const items = v.filter(Array.isArray).flat();
    return { ...f, widget: "list", ...(items.some(isMap) ? { fields: guessAll(items.filter(isMap)) } : items.some((x) => String(x).length > 60) ? { field: { name: "item", label: "Text", widget: "text" } } : {}) };
  }
  if (v.some((x) => String(x).startsWith("/") && IMAGE.test(x))) return { ...f, widget: "image" };
  return { ...f, widget: v.some((x) => String(x).length > 75 || String(x).includes("\n")) ? "text" : "string" };
}
function guessAll(maps) {
  const keys = [...new Set(maps.flatMap(Object.keys))];
  return keys.map((k) => guess(k, maps.filter((m) => k in m).map((m) => m[k])));
}
/** The fields of config.yml plus one for every key of the content that has no field there. */
export function complete(fields, maps) {
  const known = new Set((fields || []).map((f) => f.name));
  return [...(fields || []), ...guessAll(maps.filter(isMap)).filter((f) => !known.has(f.name))];
}
