// The dashboard: signing in, the frame around every screen, and the screens.
import { YAML } from "./vendor/libs.js?v=91c1a0dc8b";
import { Repo, Conflict } from "./github.js?v=91c1a0dc8b";
import { Content, copy, same, complete, label } from "./content.js?v=91c1a0dc8b";
import { Media, IMAGE } from "./media.js?v=91c1a0dc8b";
import { Form } from "./forms.js?v=91c1a0dc8b";
import { login, current, leave } from "./login.js?v=91c1a0dc8b";
import { textsScreen } from "./texts.js?v=91c1a0dc8b";
import { h, add, button, iconButton, icon, toast, dialog, ask, menu, slugify, plain, today, ago, size } from "./ui.js?v=91c1a0dc8b";

const root = document.getElementById("app");
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } };

let config, repo, media, main, screens = [], dirty = null, building = null;

// ---------------------------------------------------------------- signing in
async function start() {
  if (top !== self) return root.replaceChildren(h("p.boot", "Open the dashboard in its own tab."));
  config = YAML.parse(await (await fetch("config.yml", { cache: "no-cache" })).text());
  const token = current();
  if (!token) return login(root, config, open);
  try { await open(token); } catch (e) { leave(); login(root, config, open, e.message); }
}

async function open(token) {
  const r = new Repo(config.repo, config.branch, token);
  const files = r.refresh();   // at the same time; a problem with the token is reported by signIn
  files.catch(() => {});
  await r.signIn();
  await files;
  listed = true;
  repo = r;
  media = new Media(repo);
  screens = config.groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g })));
  const known = new Set(screens.map((s) => s.file).filter(Boolean)), folders = screens.map((s) => s.folder);
  const rest = [...repo.files.keys()].filter((p) => /^content\/[^/]+\.ya?ml$/.test(p) && !known.has(p) && p !== "content/page-texts.yml");
  const more = new Set([...repo.files.keys()].filter((p) => /^content\/[^/]+\/[^/]+\.(ya?ml|md)$/.test(p)).map((p) => p.slice(0, p.lastIndexOf("/"))).filter((d) => !folders.includes(d)));
  if (rest.length || more.size) {   // new content shows up without being added to config.yml
    const g = { label: "Other content", icon: "folder", items: [...rest.map((p) => ({ name: slugify(p.split("/").pop().replace(/\.\w+$/, "")), label: label(p.split("/").pop().replace(/\.\w+$/, "").replace(/-/g, " ")), file: p })),
      ...[...more].map((d) => ({ name: slugify(d.split("/").pop()), label: label(d.split("/").pop()), folder: d, extension: [...repo.files.keys()].find((p) => p.startsWith(d + "/")).split(".").pop() }))] };
    config.groups = [...config.groups.filter((x) => x.label !== g.label), g];
    screens.push(...g.items.map((i) => ({ ...i, group: g })));
  }
  frame();
  if (!ready) {
    addEventListener("hashchange", () => main?.isConnected && route());
    addEventListener("beforeunload", (e) => { if (dirty) e.preventDefault(); });
  }
  ready = true;
  where = null;
  route().then(watch);
  return repo.user;
}

function signOut() {
  leave();
  dirty = null;
  location.hash = "";
  location.reload();
}

// ---------------------------------------------------------------- the frame
const go = (...p) => { location.hash = "#/" + p.map(encodeURIComponent).join("/"); };
const to = (...p) => "#/" + p.map(encodeURIComponent).join("/");
let status;

function frame() {
  const link = (text, href, ic, cls) => h("a", { href, icon: ic, class: cls }, h("span", text));
  const nav = h("nav.side", { id: "side", "aria-label": "Dashboard" }, h("ul",
    h("li", { "data-names": "" }, link("Dashboard", "#/", "gauge")),
    config.groups.map((g) => h("li", { "data-names": g.items.map((i) => i.name).join(" ") }, link(g.label, to(g.items[0].name), g.icon),
      (g.items.length > 1 || g.items[0].folder) && h("ul.sub", g.items.flatMap((i) => [h("li", h("a", { href: to(i.name), "data-name": i.name }, i.folder && !i.screen ? `All ${i.label.toLowerCase().replace(/^blog /, "")}` : i.label)),
        i.folder && !i.screen && h("li", h("a", { href: to(i.name, "+new"), "data-name": i.name + "/+new" }, `Add ${i.label_singular === "Blog post" ? "post" : "page"}`))]))))));
  const fold = () => { document.body.classList.toggle("side-open"); };
  const make = (e) => menu(e.currentTarget, [["Post", () => go("blog", "+new"), "push-pin"], ["Page", () => go("landing", "+new"), "file-text"], ["Photo in the gallery", () => go("gallery"), "image"], ["Project", () => go("designs"), "palette"], ["Upload files", () => go("media"), "upload"]]);
  status = h("button.live", { type: "button", hidden: true });
  main = h("main", { id: "main", tabindex: -1 });
  root.replaceChildren(
    h("header.bar", iconButton("list", "Menu", fold, "burger"), h("a.brand", { href: "/", target: "_blank", rel: "noopener", title: "Open the website" }, h("img", { src: "/favicon.svg", alt: "", width: 26, height: 26 }), h("b", new URL(config.site).host)),
      h("a.visit", { href: "/", target: "_blank", rel: "noopener", icon: "house" }, "Visit site"), h("button.new", { type: "button", icon: "plus", onclick: make }, "New"), h("span.gap"), status,
      h("button.me", { type: "button", onclick: (e) => menu(e.currentTarget, [["Settings", () => go("settings"), "gear"], ["Sign out", async () => { if (!dirty || (await ask("Sign out?", "Your unsaved changes would be lost.", "Sign out", true))) signOut(); }, "sign-out"]]) },
        h("span", "Hello, " + repo.user.name.split(" ")[0]), h("img", { src: repo.user.avatar, alt: "", width: 28, height: 28 }))),
    nav, h("div.shade", { onclick: fold }), main);
}

let where = null, ready = false, listed = false;   // listed: the list of files was read just now
async function route() {
  const hash = location.hash.replace(/^#\/?/, "");
  if (hash === where) return;
  if (dirty && !(await ask("Leave this page?", "Your changes here are not saved yet.", "Leave without saving", true))) { history.replaceState(null, "", "#/" + where); return; }
  dirty = null;
  media.saved();
  where = hash;
  document.body.classList.remove("side-open");
  document.querySelectorAll("dialog").forEach((d) => d.close());
  const [path, query] = hash.split("?"), [name = "", entry] = path.split("/").map(decodeURIComponent), params = new URLSearchParams(query);
  document.querySelectorAll(".side > ul > li").forEach((li) => li.classList.toggle("on", li.dataset.names.split(" ").includes(name)));
  document.querySelectorAll(".side .sub a").forEach((a) => (a.dataset.name === (entry === "+new" ? name + "/+new" : name) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  const s = screens.find((x) => x.name === name), here = where;
  main.replaceChildren(h("p.boot", "Loading…"));
  scrollTo(0, 0);
  try {
    if (!listed) await repo.refresh();
    listed = false;
    const view = !name ? dashboard() : !s ? h("p.boot", "This page doesn't exist. ", h("a", { href: "#/" }, "Go to the dashboard")) : s.screen === "media" ? mediaScreen(s) : s.screen === "texts" ? await textsScreen(tools(), params)
      : s.folder && !entry ? await listScreen(s) : await editScreen(s, entry, params);
    if (here !== where) return;
    main.replaceChildren(view);
    document.title = `${s?.label || "Dashboard"} · ${new URL(config.site).host}`;
    main.focus({ preventScroll: true });
  } catch (e) {
    if (here !== where) return;
    main.replaceChildren(h("div.panel.problem", h("h1", "This page couldn't be opened"), h("p", e.message), button("Try again", { onclick: () => { where = "?"; route(); } }, "main")));
    if (e.status === 401) { leave(); login(root, config, open, "GitHub did not accept the token any more. Sign in again."); }
  }
}

const tools = () => ({ repo, config, media, screens, go, to, watch, setDirty: (v) => { dirty = v; }, save });

/** Saves; tells the person when someone else changed the file. */
async function save(message, changes) {
  try {
    await repo.save(message, changes);
    media.saved();
    toast("Saved. The website shows it in a few minutes.");
    building = Date.now();
    watch();
    return true;
  } catch (e) {
    if (e instanceof Conflict) toast(`${e.message.split("/").pop()} was changed somewhere else since you opened it. What you typed is kept on this device: load this page again to see the other version, then choose “Bring them back” or “Discard”.`, "bad");
    else toast("Not saved: " + e.message, "bad");
    return false;
  }
}

// ---------------------------------------------------------------- is the site up to date?
let timer;
function noStatus() {
  dialog("Update status is off", (body, close) => add(body, [
    h("p", "Saving works, and changes still go online in a few minutes. But your GitHub token isn't allowed to see when they do."),
    h("ol", h("li", "Open ", h("a", { href: "https://github.com/settings/personal-access-tokens", target: "_blank", rel: "noopener" }, "your tokens on GitHub"), " and choose the one for this dashboard."),
      h("li", "Edit it. Under Repository permissions, set Actions to “Read-only”, then save."),
      h("li", "Come back and press “Check again”. The token itself stays the same.")),
    h("div.row.end", button("Close", { onclick: close }), button("Check again", { onclick: () => { close(); watch(); } }, "main"))]), "ask");
}

async function watch() {
  clearTimeout(timer);
  const b = await repo.build();
  status.onclick = b?.denied ? noStatus : () => go("");
  if (b?.denied) {   // the token may save but not read the build: say so instead of waiting for an answer that never comes
    building = null;
    status.hidden = false;
    status.className = "live off";
    status.replaceChildren(h("i"), "Update status is off");
    document.querySelectorAll("[data-live]").forEach((el) => { el.textContent = "Saving works, but this token can't show when a change is live."; });
    return;
  }
  const fresh = building && (!b || new Date(b.created_at) < building - 60000);   // the new build isn't listed yet
  const busy = fresh || (b && b.status !== "completed");
  if (b || fresh) {
    const bad = !busy && !["success", "cancelled", "skipped"].includes(b.conclusion);
    status.hidden = false;
    status.className = "live " + (busy ? "busy" : bad ? "bad" : "ok");
    status.replaceChildren(h("i"), busy ? "Updating the site…" : bad ? "Last update failed" : "Site is up to date");
    document.querySelectorAll("[data-live]").forEach((el) => { el.textContent = busy ? "Updating now, usually a few minutes" : bad ? "The last update failed" : `Updated ${ago(b.updated_at)}`; });
    if (!busy && building) { building = null; bad ? toast("The site couldn't be updated. The old version is still online.", "bad") : toast("Your change is live."); }
    if (building && Date.now() - building > 15 * 60000) { building = null; status.hidden = fresh; }   // no answer after 15 minutes: stop claiming it is updating
  }
  if (building || (b && b.status !== "completed")) timer = setTimeout(watch, 15000);
}

// ---------------------------------------------------------------- dashboard
/** Drawn at once; the numbers and lists fill in as they arrive. */
function dashboard() {
  const posts = entries(screens.find((s) => s.name === "blog"));
  const count = (state) => posts.then((all) => all.filter((p) => p.state === state).length);
  const one = async (file, key) => (new Content(await repo.text(file)).data[key] || []).filter((x) => !x?.hidden).length;
  const title = h("input", { type: "text", placeholder: "Title", "aria-label": "Title of the draft" }), text = h("textarea", { rows: 4, placeholder: "What's on your mind?", "aria-label": "Text of the draft" });
  const draft = async () => {
    if (!title.value.trim()) return title.focus();
    const slug = slugify(title.value) || "draft-" + Date.now(), path = `content/blog/${slug}.md`;
    const topic = (await relation({ from: "content/topics.yml", list: "topics", value: "id", show: "name" }))[0]?.value || "";
    if (repo.sha(path)) return toast("A post with this title already exists.", "bad");
    if (await save(`Draft: ${title.value.trim()}`, [{ path, base: null, text: new Content("---\n---\n", true).write({ title: title.value.trim(), date: today(), category: topic, excerpt: "", tags: [], draft: true }, text.value) }])) go("blog", slug);
  };
  const log = h("ul.log", h("li", "Loading…"));
  repo.history("", 12).then((all) => log.replaceChildren(...all.filter((x) => !/\[skip ci\]/.test(x.commit.message)).slice(0, 7).map((x) => h("li", h("span", x.commit.message.split("\n")[0]), h("small", `${x.author?.login || x.commit.author.name} · ${ago(x.commit.author.date)}`))))).catch(() => log.replaceChildren(h("li", "The history can't be read right now.")));
  const fact = (ic, number, what, href) => {
    const n = h("b", "…");
    number.then((x) => { n.textContent = x; }, () => { n.textContent = "–"; });
    return h("a.fact", { href, icon: ic }, n, h("span", what));
  };
  const coming = h("div", h("p", "Loading…"));
  posts.then((all) => {
    const next = all.filter((p) => p.state === "scheduled").sort((a, b) => (a.date > b.date ? 1 : -1)).slice(0, 4);
    coming.replaceChildren(next.length ? h("ul.log", next.map((p) => h("li", h("a", { href: to("blog", p.slug) }, p.title), h("small", p.date)))) : h("p", "No scheduled posts. Give a post a future date and it goes online by itself that day."));
  }).catch(() => coming.replaceChildren(h("p", "The posts can't be read right now.")));
  return h("div.screen", h("h1", "Dashboard"),
    h("section.panel.hello", h("div", h("h2", `Welcome back, ${repo.user.name.split(" ")[0]}`), h("p", "Write, change pictures and edit every page from here. ", h("span", { "data-live": "" }, "")),
      h("div.row", h("a.btn.lime", { href: to("blog", "+new"), icon: "note-pencil" }, "Write a post"), h("a.btn.ghost", { href: to("home"), icon: "house" }, "Edit the home page"), h("a.btn.ghost", { href: to("texts"), icon: "cursor-click" }, "Click any text to edit")))),
    h("div.cols",
      h("section.panel", h("h2", "At a glance"), h("div.facts", fact("push-pin", count("published"), "posts online", to("blog")), fact("clock", count("scheduled"), "scheduled", to("blog") + "?state=scheduled"), fact("note-pencil", count("draft"), "drafts", to("blog") + "?state=draft"),
        fact("image", one("content/gallery.yml", "photos"), "gallery photos", to("gallery")), fact("palette", one("content/designs.yml", "projects"), "projects", to("designs")), fact("device-mobile", one("content/apps.yml", "cards"), "app cards", to("apps")), fact("storefront", one("content/shop.yml", "products"), "products", to("shop")), fact("trophy", one("content/wall-of-fame.yml", "pieces"), "on the Wall of Fame", to("wall_of_fame")))),
      h("section.panel", h("h2", "Quick draft"), title, text, button("Save draft", { onclick: draft }, "main")),
      h("section.panel", h("h2", "Latest changes"), log),
      h("section.panel", h("h2", "Coming up"), coming)));
}

// ---------------------------------------------------------------- lists (posts, pages)
async function entries(s) {
  const list = await repo.folder(s.folder, s.extension);
  return list.map(({ path, text }) => {
    const slug = path.slice(s.folder.length + 1, -s.extension.length - 1);
    let data = {}, broken = false;
    try { data = new Content(text, s.extension === "md").data; } catch (e) { broken = true; }
    const date = String(data.date ?? "").slice(0, 10);
    return { path, slug, data, broken, title: plain(data.title) || slug, date, category: data.category, state: data.draft ? "draft" : date > today() ? "scheduled" : "published" };
  });
}

async function relation(f) {
  if (f.from.endsWith(".yml")) {
    const d = new Content(await repo.text(f.from)).data;
    return (d[f.list] || []).filter((x) => x?.[f.value]).map((x) => ({ value: x[f.value], label: plain(x[f.show]) || x[f.value] }));
  }
  return (await entries({ folder: f.from, extension: "md" })).sort((a, b) => (a.title > b.title ? 1 : -1)).map((p) => ({ value: p.slug, label: p.title + (p.state === "published" ? "" : ` (${p.state})`) }));
}

async function listScreen(s) {
  const posts = s.name === "blog", all = await entries(s), topics = posts ? Object.fromEntries((await relation({ from: "content/topics.yml", list: "topics", value: "id", show: "name" })).map((t) => [t.value, t.label])) : {};
  const what = (s.label_singular || "entry").replace(/^Blog /, "").toLowerCase();
  let state = new URLSearchParams(location.hash.split("?")[1]).get("state") || "", sort = posts ? "date" : "title", down = posts, shown = 30;
  const chosen = new Set(), q = h("input", { type: "search", placeholder: `Search ${s.label.toLowerCase()}`, "aria-label": "Search" });
  const topic = h("select", { "aria-label": "Topic" }, h("option", { value: "" }, "All topics"), Object.entries(topics).map(([v, t]) => h("option", { value: v }, t)));
  const body = h("tbody"), tabs = h("div.tabs"), more = button("Show more", { onclick: () => { shown += 60; draw(); } }), note = h("small");
  const bulk = h("select", { "aria-label": "Do with the chosen ones" }, h("option", { value: "" }, "With selected…"), h("option", { value: "online" }, "Take out of drafts"), h("option", { value: "draft" }, "Make a draft"), h("option", { value: "remove" }, "Delete"));
  const remove = async (list) => {
    if (!(await ask(`Delete ${list.length === 1 ? "“" + list[0].title + "”" : list.length + " " + s.label.toLowerCase()}?`, "It disappears from the website. Older versions stay in the GitHub history.", "Delete", true))) return;
    if (await save(`Delete ${list.length === 1 ? list[0].title : list.length + " " + s.label.toLowerCase()}`, list.map((p) => ({ path: p.path, remove: true, base: repo.sha(p.path) })))) { where = "?"; route(); }
  };
  const apply = async () => {
    const list = all.filter((p) => chosen.has(p.slug) && !p.broken), act = bulk.value;
    bulk.value = "";
    if (!act || !list.length) return;
    if (act === "remove") return remove(list);
    const changes = [];
    for (const p of list) {
      const c = new Content(await repo.text(p.path), s.extension === "md"), d = copy(c.data);
      if (act === "draft") d.draft = true; else delete d.draft;
      if (!same(d, c.data)) changes.push({ path: p.path, base: repo.sha(p.path), text: c.write(d) });
    }
    if (changes.length && (await save(`${act === "draft" ? "Unpublish" : "Publish"} ${changes.length} ${s.label.toLowerCase()}`, changes))) { where = "?"; route(); }
  };
  const col = (key, text) => h("th", h("button", { type: "button", onclick: () => { down = sort === key ? !down : key === "date"; sort = key; draw(); } }, text));
  const draw = () => {
    const word = q.value.trim().toLowerCase();
    const n = (x) => all.filter((p) => !x || p.state === x).length;
    tabs.replaceChildren(...[["", "All"], ["published", "Online"], ["scheduled", "Scheduled"], ["draft", "Drafts"]].filter(([k]) => !k || n(k)).map(([k, t]) => h("button", { type: "button", "aria-pressed": String(state === k), onclick: () => { state = k; draw(); } }, t, h("small", String(n(k))))));
    const hits = all.filter((p) => (!state || p.state === state) && (!topic.value || p.category === topic.value) && (!word || (p.title + " " + p.slug + " " + (p.data.tags || "")).toLowerCase().includes(word)))
      .sort((a, b) => ((a[sort] || "") > (b[sort] || "") ? 1 : -1) * (down ? -1 : 1));
    note.textContent = `${hits.length} of ${all.length}`;
    more.parentNode.hidden = hits.length <= shown;
    body.replaceChildren(...hits.slice(0, shown).map((p) => {
      const url = posts ? `/blog/${p.slug}/` : `/${p.slug}/`;
      return h("tr", h("td.pick", h("input", { type: "checkbox", "aria-label": `Choose ${p.title}`, checked: chosen.has(p.slug), onchange: (e) => (e.target.checked ? chosen.add(p.slug) : chosen.delete(p.slug)) })),
        h("td.name", h("a", { href: to(s.name, p.slug) }, p.title), p.state !== "published" && h("em", { class: p.state }, p.state === "draft" ? "Draft" : "Scheduled"), p.broken && h("em.draft", "Has a mistake"),
          h("div.acts", h("a", { href: to(s.name, p.slug) }, "Edit"), p.state === "published" && h("a", { href: url, target: "_blank", rel: "noopener" }, "View"), h("button", { type: "button", class: "bad", onclick: () => remove([p]) }, "Delete"))),
        posts && h("td", { "data-l": "Topic" }, topics[p.category] || p.category), posts && h("td", { "data-l": "Date" }, p.date), !posts && h("td", { "data-l": "Address" }, url));
    }));
    if (!hits.length) body.append(h("tr", h("td", { colSpan: 5 }, "Nothing found.")));
  };
  q.oninput = topic.onchange = () => { shown = 30; draw(); };
  bulk.onchange = apply;
  const view = h("div.screen", h("div.head", h("h1", s.label), h("a.btn.main", { href: to(s.name, "+new"), icon: "plus" }, `Add ${what}`)), tabs,
    h("div.row.filters", bulk, posts && topic, h("span.gap"), note, q),
    h("table.list", h("thead", h("tr", h("th.pick"), col("title", "Title"), posts ? col("category", "Topic") : h("th", "Address"), posts && col("date", "Date"))), body), h("div.row.center", more));
  draw();
  return view;
}

// ---------------------------------------------------------------- editing one file
async function editScreen(s, entry, params) {
  const isNew = entry === "+new", md = s.extension === "md";
  let path = s.file || `${s.folder}/${entry}.${s.extension}`;
  if (!isNew && !repo.sha(path)) throw new Error("There is no such entry. It may have been deleted.");
  let base = isNew ? null : repo.sha(path), content = new Content(isNew ? (md ? "---\n---\n" : "") : await repo.text(path), md);
  let data = copy(content.data), text = content.body.replace(/^\n+/, ""), first = text;
  const bodyField = (s.fields || []).find((f) => f.widget === "markdown" && f.name === "body");
  if (isNew) for (const f of s.fields) {
    if (f.name === "body") continue;
    if (f.name === "date") data.date = today();
    else if (f.default !== undefined && f.default !== false) data[f.name] = f.default;
    else if (f.required !== false && f.widget !== "boolean") data[f.name] = f.widget === "list" ? [] : f.widget === "object" ? {} : "";
  }
  const draftKey = `draft:${isNew ? s.name + "/+new" : path}`;
  let slug = isNew ? "" : entry, typedSlug = false, keepTimer;
  const go_ = button(isNew ? "Publish" : "Update", { onclick: () => store_() }, "main"), state = h("p.state");
  const address = () => (s.folder ? `${s.name === "blog" ? "/blog/" : "/"}${slug || "…"}/` : s.view);
  const slugBox = h("input", { type: "text", id: "slug", "aria-label": "Address", oninput: () => { typedSlug = true; slug = slugify(slugBox.value); changed(); } });
  const say = () => {
    const d = String(data.date ?? "").slice(0, 10);
    state.replaceChildren(h("b", s.folder ? (data.draft ? "Draft" : d > today() ? `Goes online on ${d}` : isNew ? "Not published yet" : "Online") : "Online"), dirty ? " · not saved" : "");
    go_.textContent = !s.folder ? "Update" : data.draft ? "Save draft" : isNew ? (d > today() ? "Schedule" : "Publish") : "Update";
    go_.disabled = !dirty;
  };
  const changed = () => {
    dirty = !same(data, content.data) || text !== first || isNew;
    if (isNew && !typedSlug) slugBox.value = slug = slugify(data.title || "");
    clearTimeout(keepTimer);
    keepTimer = setTimeout(() => (dirty ? store(draftKey, JSON.stringify({ base, data, text, when: Date.now() })) : store(draftKey, null)), 600);
    say();
  };
  const store_ = async () => {
    if (!dirty) return;
    const need = (s.fields || []).find((f) => f.required !== false && !["body", "date"].includes(f.name) && s.folder && ["string", "text", "relation"].includes(f.widget) && !data[f.name]);
    if (need) return toast(`Fill in “${need.label}” first.`, "bad");
    if (isNew) {
      if (!slug) return toast("Give it a title first.", "bad");
      path = `${s.folder}/${slug}.${s.extension}`;
      if (repo.sha(path) || (s.name === "landing" && [...repo.files.keys()].some((p) => p.startsWith(slug + "/")))) return toast(`The address /${slug}/ is taken. Choose another one.`, "bad");
    }
    if (md && !String(data.date ?? "").trim()) data.date = today();
    let out;
    try { out = content.write(data, md && text !== first ? text : undefined); } catch (e) { return toast(e.message, "bad"); }
    go_.disabled = true; go_.textContent = "Saving…";
    const name = plain(data.title) || s.label;
    const ok = await save(isNew ? `Add ${name}` : `Update ${s.folder ? name : s.label}`, [...media.uploads(out), { path, text: out, base }]);
    if (!ok) return changed();
    clearTimeout(keepTimer);
    store(draftKey, null);
    if (kept) kept.remove();
    dirty = null;
    if (isNew) return go(s.name, slug);
    base = repo.sha(path); content = new Content(out, md); data = Object.assign(data, {}); first = text;
    // keep the inputs: they edit "data", which now equals the saved file
    say();
  };
  const older = async () => {
    const all = await repo.history(path);
    dialog("Earlier versions", (body, close) => add(body, [h("p", "Loading one puts it in the editor. Nothing changes on the site until you update."), h("ul.log", all.map((x, i) => h("li", h("span", x.commit.message.split("\n")[0]), h("small", `${x.author?.login || x.commit.author.name} · ${ago(x.commit.author.date)}`), i ? button("Load", { onclick: async () => {
      try {
        const c = new Content(await repo.textAt(path, x.sha), md);
        close(); put(only(c.data), c.body.replace(/^\n+/, "")); toast("Loaded. Update to put it online.", "info");
      } catch (e) { toast(e.message, "bad"); }
    } }, "small") : h("small", "Now"))))]));
  };
  const only = (d) => (s.only ? { ...copy(data), ...Object.fromEntries(s.only.filter((k) => k in d).map((k) => [k, copy(d[k])])) } : copy(d));   // a screen that shows a part of a file touches that part only
  const remove = async () => {
    if (!(await ask(`Delete “${plain(data.title) || entry}”?`, "It disappears from the website. Older versions stay in the GitHub history.", "Delete", true))) return;
    if (await save(`Delete ${plain(data.title) || entry}`, [{ path, remove: true, base }])) { store(draftKey, null); dirty = null; go(s.name); }
  };

  const forms = h("div.fields"), side = h("div.side-fields");
  const draw = () => {
    const ctx = { media, folder: config.media_folder, pictures: md ? "blog/media" : undefined, options: relation, changed, reveal: params.get("field") };
    const form = new Form(ctx);
    const shown = (s.only ? s.fields.filter((f) => f.name in data || s.only.includes(f.name)) : complete(s.fields, [data])).filter((f) => f !== bodyField);
    const wide = shown.filter((f) => !f.side), narrow = shown.filter((f) => f.side);
    const alone = wide.length === 1 && wide[0].widget === "object";   // a single group is shown open
    forms.replaceChildren();
    side.replaceChildren();
    wide.forEach((f) => {
      const el = alone && data[f.name] ? h("div", form.fields(f.fields, data[f.name], [f.name])) : form.field(f, data, []);
      if (md && f.name === "title") el.classList.add("big");
      forms.append(el);
      if (isNew && f.name === "title") forms.append(h("div.field.slug", h("label", { for: "slug" }, "Address"), h("div.row", h("span", s.name === "blog" ? "/blog/" : "/"), slugBox)));
    });
    if (bodyField) (forms.querySelector(":scope > .listbox") || { before: (el) => forms.append(el) }).before(form.markdown(bodyField, text, (v) => { text = v; changed(); }, { id: "body" }));
    narrow.forEach((f) => side.append(form.field(f, data, [])));
    if (forms.querySelectorAll(":scope > .group").length === 1) forms.querySelector(".group").open = true;
  };
  const put = (d, t) => { Object.keys(data).forEach((k) => delete data[k]); Object.assign(data, d); text = t; draw(); changed(); };

  draw();
  dirty = null;
  say();
  const saved = JSON.parse(store(draftKey) || "null");
  const kept = saved && (!same(saved.data, data) || saved.text !== text) && h("div.notice", { icon: "info" }, h("span", `There are changes from ${ago(saved.when)} that were not saved${saved.base !== base ? ", made on an older version of this page" : ""}.`),
    button("Bring them back", { onclick: () => { put(saved.data, saved.text); kept.remove(); } }, "small"), button("Discard", { onclick: () => { store(draftKey, null); kept.remove(); } }, "small"));
  const view = h("div.screen.edit", h("div.head", h("h1", isNew ? `Add ${(s.label_singular || "entry").replace(/^Blog /, "").toLowerCase()}` : s.folder ? `Edit ${(s.label_singular || "entry").replace(/^Blog /, "").toLowerCase()}` : s.label),
    !isNew && address() && !data.draft && !(String(data.date ?? "").slice(0, 10) > today()) && h("a.btn.line", { href: address(), target: "_blank", rel: "noopener", icon: "arrow-up-right" }, "View")),
    kept,
    h("div.two", h("div", forms), h("aside", h("section.panel.publish", h("h2", "Publish"), state, h("div.row", go_, !isNew && button("Earlier versions", { icon: "arrow-counter-clockwise", onclick: () => older().catch((e) => toast(e.message, "bad")) }, "small")), s.folder && !isNew && button("Delete", { onclick: remove }, "text-bad")), side.childNodes.length > 0 && h("section.panel", side))));
  view.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); store_(); } });
  return view;
}

// ---------------------------------------------------------------- media library
function mediaScreen(s) {
  const upload = async (files, folder = s.folder || b.folder()) => {
    const got = await media.take(files, folder, { original: s.original, keep: !!s.folder });
    if (!got.length) return;
    toast(`Uploading ${got.length === 1 ? "1 file" : got.length + " files"}…`, "info");
    if (await save(got.length === 1 ? `Upload ${got[0].split("/").pop()}` : `Upload ${got.length} files`, got.map((p) => ({ path: p, base64: media.fresh.get(p).base64 })))) b.draw(); else { media.saved(); b.draw(); }
  };
  const b = media.browser({ folder: s.folder, images: !!s.folder, onpick: details, upload });
  b.folder = () => { const v = b.el.querySelector("select").value; return v && v !== "(top)" ? v : config.media_folder; };

  function details(path) {
    const f = repo.files.get(path), url = "/" + path.split("/").map(encodeURIComponent).join("/");
    dialog(path.split("/").pop(), (body, close) => {
      const used = h("p.used", "Looking where it is used…"), kill = button("Delete", { disabled: true }, "danger");
      add(body, [h("div.detail", h("div.big-pic", IMAGE.test(path) ? media.img("/" + path) : { icon: "file-text" }),
        h("div", h("dl", h("dt", "Address"), h("dd", h("code", "/" + path)), h("dt", "Size"), h("dd", f ? size(f.size) : "")), used,
          h("div.row", button("Copy address", { icon: "copy", onclick: () => navigator.clipboard.writeText("/" + path).then(() => toast("Copied.")) }, "small"),
            button("Replace", { icon: "arrows-clockwise", title: "Put another file in its place, everywhere it is used", onclick: async () => {
              const [n] = await media.pickFiles("." + path.split(".").pop());
              if (!n) return;
              if (n.name.split(".").pop().toLowerCase().replace("jpeg", "jpg") !== path.split(".").pop().toLowerCase().replace("jpeg", "jpg")) return toast(`Choose a .${path.split(".").pop()} file, so the address stays the same.`, "bad");
              const [p] = await media.take([n], "_replace", { original: true });
              const fresh = p && media.fresh.get(p).base64;
              media.saved();
              if (fresh && (await save(`Replace ${path.split("/").pop()}`, [{ path, base64: fresh }]))) { close(); b.draw(); }
            } }, "small"), h("a.btn.small", { href: url, target: "_blank", rel: "noopener", icon: "arrow-up-right" }, "Open"), kill)))]);
      usage(path).then((list) => {
        used.replaceChildren(...(list.length ? ["Used in: ", list.map((n, i) => [i ? ", " : "", h("b", n)])].flat(3) : [s.folder ? "" : "Not found in the content. It may still be used by the site's design."]));
        kill.disabled = false;
        kill.onclick = async () => {
          if (!(await ask("Delete this file?", (list.length ? `It is used in ${list.join(", ")}, where it would be missing. ` : "") + "Older versions stay in the GitHub history.", "Delete", true))) return;
          if (await save(`Delete ${path.split("/").pop()}`, [{ path, remove: true, base: repo.sha(path) }])) { close(); b.draw(); }
        };
      }).catch(() => { used.textContent = "It couldn't be checked where this is used."; });
    }, "wide");
  }
  return h("div.screen", h("div.head", h("h1", s.label)), h("p.lead", s.note || "Every picture and file of the website. Drop files here to upload them. “Replace” changes a picture everywhere at once."), h("section.panel", b.el));
}

/** Names of the content files that mention a file. */
async function usage(path) {
  const all = [...await repo.folder("content", "yml"), ...await repo.folder("content/pages", "yml"), ...await repo.folder("content/blog", "md")];
  const forms = ["/" + path, encodeURI("/" + path)];
  return all.filter((f) => forms.some((x) => f.text.includes(x))).map((f) => screens.find((s) => s.file === f.path)?.label || f.path.split("/").pop().replace(/\.\w+$/, ""));
}

start().catch((e) => root.replaceChildren(h("p.boot", "The dashboard couldn't start: " + e.message)));
