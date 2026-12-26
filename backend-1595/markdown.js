// The post editor: Markdown with buttons, pictures and a preview.
import { h, add, button, iconButton } from "./ui.js?v=91c1a0dc8b";
import { marked } from "./vendor/libs.js?v=91c1a0dc8b";

export function editor(value, set, ctx, id) {
  const area = h("textarea.md", { id, spellcheck: true });
  area.value = value;
  const put = (text, from, to, selA, selB) => {   // through the browser, so Ctrl+Z works
    area.focus();
    area.setSelectionRange(from, to);
    if (!document.execCommand("insertText", false, text)) { area.setRangeText(text, from, to, "end"); set(area.value); }
    area.setSelectionRange(selA, selB);
  };
  const around = (a, b, sample) => {
    const { selectionStart: s, selectionEnd: e } = area, t = area.value.slice(s, e) || sample;
    put(a + t + b, s, e, s + a.length, s + a.length + t.length);
  };
  const lines = (mark) => {
    const s = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1, n = area.value.indexOf("\n", area.selectionEnd), e = n < 0 ? area.value.length : n;
    const t = area.value.slice(s, e).split("\n").map((l, i) => (typeof mark === "function" ? mark(i) : mark) + l.replace(/^(#{1,6}\s|[-*]\s|\d+\.\s|>\s)/, "")).join("\n");
    put(t, s, e, s, s + t.length);
  };
  const link = () => {
    const to = prompt("Address of the link, for example /shop/ or https://…");
    if (to) around("[", `](${to.trim().replace(/[()\s]/g, encodeURIComponent)})`, "words");
  };
  const image = async () => {
    const at = area.selectionEnd, src = await ctx.media.choose({ folder: ctx.pictures || ctx.folder });
    if (src) { const t = `\n![Describe the picture](${encodeURI(src)} "Caption")\n`; put(t, at, at, at + 3, at + 23); }
  };
  const view = h("iframe.md-view", { title: "Preview", sandbox: "allow-same-origin", hidden: true });
  const show = async () => {
    const on = view.hidden;
    view.hidden = !on; area.hidden = on;
    toggle.textContent = on ? "Write" : "Preview";
    if (!on) return;
    view.srcdoc = `<!doctype html><base href="${location.origin}/" target="_blank"><link rel="stylesheet" href="/showcase/showcase.css"><link rel="stylesheet" href="/blog/blog.css"><body style="background:#fff"><article class="prose" style="max-width:760px;margin:0 auto;padding:24px 20px">${marked.parse(area.value)}</article>`;
    view.onload = () => view.contentDocument.querySelectorAll("img").forEach((i) => i.replaceWith(ctx.media.img(i.getAttribute("src"), { style: "max-width:100%;height:auto;border-radius:16px" })));
  };
  const toggle = button("Preview", { onclick: show }, "small");
  const count = h("small.words"), tally = () => { count.textContent = `${(area.value.match(/\S+/g) || []).length} words`; };
  area.addEventListener("input", () => { set(area.value); tally(); });
  area.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const act = { b: () => around("**", "**", "bold"), i: () => around("*", "*", "italic"), k: link }[e.key.toLowerCase()];
    if (act) { e.preventDefault(); act(); }
  });
  const upload = async (files) => { for (const p of await ctx.media.take(files, ctx.pictures || ctx.folder)) { const at = area.selectionEnd, t = `\n![Describe the picture](/${encodeURI(p)} "Caption")\n`; put(t, at, at, at + t.length, at + t.length); } };
  area.addEventListener("drop", (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); upload([...e.dataTransfer.files]); } });
  area.addEventListener("paste", (e) => { if (e.clipboardData.files.length) { e.preventDefault(); upload([...e.clipboardData.files]); } });
  tally();
  return add(h("div.md-box"), [h("div.md-bar",
    iconButton("text-h", "Heading", () => lines("## ")), iconButton("text-b", "Bold (Ctrl+B)", () => around("**", "**", "bold")), iconButton("text-italic", "Italic (Ctrl+I)", () => around("*", "*", "italic")),
    iconButton("link", "Link (Ctrl+K)", link), iconButton("list-bullets", "List", () => lines("- ")), iconButton("list-numbers", "Numbered list", () => lines((i) => `${i + 1}. `)),
    iconButton("quotes", "Quote", () => lines("> ")), iconButton("code", "Code", () => around("`", "`", "code")), iconButton("image", "Picture", image), h("span.gap"), count, toggle), area, view]);
}
