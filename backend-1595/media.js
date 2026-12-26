// Pictures and files: showing them, choosing one, uploading.
import { h, add, button, iconButton, icon, dialog, ask, toast, size, slugify } from "./ui.js?v=91c1a0dc8b";
import { toBase64 } from "./github.js?v=91c1a0dc8b";

const IMAGE = /\.(png|jpe?g|webp|svg|gif|avif)$/i;
const FILE = /\.(pdf|zip|docx?|xlsx?|pptx?|mp4|webm|mp3|ics|txt|csv)$/i;
const MADE = /(^|\/)(_web|og|social|badges|node_modules)\//;   // made by the build, or not for choosing
const LIMIT = 20 * 1048576, EDGE = 2600;

export class Media {
  constructor(repo) { this.repo = repo; this.fresh = new Map(); }   // fresh: path -> {base64, url}, uploaded but not saved yet

  list(images = true) {
    return [...this.repo.files.keys()].filter((p) => (images ? IMAGE : /./).test(p) && (images || FILE.test(p) || IMAGE.test(p))
      && !MADE.test(p) && !/^(tools|content|\.github|schedule|backend-1595|quotes|quote-requests)\//.test(p))
      .sort((a, b) => IMAGE.test(b) - IMAGE.test(a));
  }

  /** An <img> for an address as written in the content ("/photos/a.jpg" or https://…). */
  img(address, props = {}) {
    const el = h("img", { loading: "lazy", decoding: "async", alt: "", ...props });
    if (/^https?:/.test(address)) { el.src = address; return el; }
    let path = String(address).replace(/^\//, "").split("?")[0];
    try { if (!this.repo.files.has(path) && !this.fresh.has(path)) path = decodeURIComponent(path); } catch (e) { /* a stray % */ }
    if (this.fresh.has(path)) { el.src = this.fresh.get(path).url; return el; }
    let tried = false;
    el.addEventListener("error", async () => {   // not on the public site (originals stay private): read it from GitHub
      if (tried) return el.classList.add("broken");
      tried = true;
      try { el.src = (await this.repo.blobUrl(path)) || "data:,"; } catch (e) { el.classList.add("broken"); }
    });
    el.src = "/" + path.split("/").map(encodeURIComponent).join("/") + "?s=" + (this.repo.sha(path) || "").slice(0, 8);
    return el;
  }

  /** Makes a photo ready for the web: very large ones are scaled down, everything else stays as it is. */
  async prepare(file, original) {
    let bytes = new Uint8Array(await file.arrayBuffer()), name = file.name;
    const ext = (name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
    if (/\.hei[cf]$/.test(ext)) throw new Error(`${name}: browsers can't show HEIC photos. Save it as JPG first.`);
    if (!IMAGE.test(name) && !FILE.test(name)) throw new Error(`${name}: this kind of file can't be uploaded.`);
    if (!original && /\.(png|jpe?g|webp)$/.test(ext)) {
      const bmp = await createImageBitmap(file).catch(() => { throw new Error(`${name} can't be read as a picture.`); });
      const scale = EDGE / Math.max(bmp.width, bmp.height);
      if (scale < 1 || file.size > 6 * 1048576) {
        const c = h("canvas"), k = Math.min(1, scale);
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        const type = /jpe?g/.test(ext) ? "image/jpeg" : "image/webp";
        const out = await new Promise((r) => c.toBlob(r, type, 0.9));
        if (out && out.size < file.size) {
          bytes = new Uint8Array(await out.arrayBuffer());
          if (out.type === "image/webp") name = name.replace(/\.[^.]+$/, ".webp");
        }
      }
      bmp.close();
    }
    if (bytes.length > LIMIT) throw new Error(`${file.name} is too large (${size(bytes.length)}). The limit is ${size(LIMIT)}.`);
    return { name, bytes };
  }

  free(folder, name, keep) {
    const dot = name.lastIndexOf("."), ext = name.slice(dot).toLowerCase();
    const stem = keep ? name.slice(0, dot).replace(/[\\/:*?"<>|#%]+/g, " ").trim() : slugify(name.slice(0, dot));
    for (let n = 1; ; n++) {
      const path = `${folder}/${stem || "file"}${n > 1 ? "-" + n : ""}${ext}`;
      if (!this.repo.files.has(path) && !this.fresh.has(path)) return path;
    }
  }

  /** Takes in files; returns their paths. They are saved with the next change. */
  async take(files, folder, { original = false, keep = false } = {}) {
    const out = [];
    for (const f of files) {
      try {
        const { name, bytes } = await this.prepare(f, original);
        const path = this.free(folder, name, keep);
        this.fresh.set(path, { base64: toBase64(bytes), url: URL.createObjectURL(new Blob([bytes], { type: /\.svg$/i.test(name) ? "image/svg+xml" : f.type })), size: bytes.length });
        out.push(path);
      } catch (e) { toast(e.message, "bad"); }
    }
    return out;
  }

  pickFiles(accept, multiple) {
    return new Promise((done) => {
      const i = h("input", { type: "file", accept, multiple, onchange: () => done([...i.files]), oncancel: () => done([]) });
      i.click();
    });
  }

  /** A grid of files with search, folders and upload. onpick(path) */
  browser({ folder, images = true, onpick, upload }) {
    const grid = h("div.mgrid"), more = button("Show more"), q = h("input", { type: "search", placeholder: "Search by name", "aria-label": "Search files" });
    const dirs = h("select", { "aria-label": "Folder" });
    let shown = 60;
    const draw = () => {
      const all = [...this.fresh.keys()].filter((p) => !images || IMAGE.test(p)).concat(this.list(images)).filter((p, i, a) => a.indexOf(p) === i);
      const count = {};
      all.forEach((p) => { const d = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "(top)"; count[d] = (count[d] || 0) + 1; });
      const now = dirs.value || (folder && count[folder] ? folder : "");
      dirs.replaceChildren(h("option", { value: "" }, `All folders (${all.length})`), ...Object.keys(count).sort().map((d) => h("option", { value: d }, `${d} (${count[d]})`)));
      dirs.value = now in count ? now : "";
      const word = q.value.trim().toLowerCase();
      const hits = all.filter((p) => (!dirs.value || p.slice(0, Math.max(0, p.lastIndexOf("/"))) === dirs.value || (dirs.value === "(top)" && !p.includes("/"))) && (!word || p.toLowerCase().includes(word)));
      grid.replaceChildren(...hits.slice(0, shown).map((p) => h("button.mcell", { type: "button", title: p, onclick: () => onpick(p) },
        h("span.mthumb", IMAGE.test(p) ? this.img("/" + p) : { icon: "file-text" }), h("small", p.split("/").pop()))));
      if (!hits.length) grid.append(h("p.empty", "Nothing here yet."));
      more.hidden = hits.length <= shown;
    };
    more.onclick = () => { shown += 120; draw(); };
    q.oninput = () => { shown = 60; draw(); };
    dirs.onchange = () => { shown = 60; draw(); };
    draw();
    const box = h("div.mbrowser", h("div.row.mbar", upload && button("Upload", { icon: "upload", onclick: () => this.pickFiles(images ? "image/*" : "", true).then(upload) }, "main"), dirs, q), grid, h("div.row.center", more));
    if (upload) {
      box.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); box.classList.add("drop"); } });
      box.addEventListener("dragleave", (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("drop"); });
      box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("drop"); if (e.dataTransfer.files.length) upload([...e.dataTransfer.files]); });
    }
    return { el: box, draw, open: (d) => { dirs.value = ""; folder = d; dirs.replaceChildren(); draw(); } };
  }

  /** Lets the person choose or upload a file; gives its address. */
  choose({ folder, images = true, original }) {
    return new Promise((done) => {
      let picked = null;
      const d = dialog(images ? "Choose a picture" : "Choose a file", (body, close) => {
        const pick = (p) => { picked = "/" + p; close(); };
        const b = this.browser({ folder, images, onpick: pick, upload: async (files) => {
          const got = await this.take(files.slice(0, 1), folder, { original });
          if (got.length) pick(got[0]);
        } });
        body.append(b.el);
      }, "wide");
      d.box.addEventListener("close", () => done(picked));
    });
  }

  /** Changes for the uploads that text mentions; the others are dropped. */
  uploads(text) {
    const out = [];
    for (const [path, f] of this.fresh) if (text.includes("/" + path) || text.includes(encodeURI("/" + path))) out.push({ path, base64: f.base64 });
    return out;
  }
  saved() { this.fresh.clear(); }
}
export { IMAGE, icon, iconButton, add, ask };
