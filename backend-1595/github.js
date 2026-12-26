// Reads and saves the site's files through the GitHub API. The token stays in this browser and only goes to api.github.com.
const API = "https://api.github.com";
const IMAGE_TYPES = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif", pdf: "application/pdf" };

export class Conflict extends Error {}

const bytesOf = (b64) => Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0));
const textOf = (b64) => new TextDecoder().decode(bytesOf(b64));
export function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(s);
}

export class Repo {
  constructor(repo, branch, token) {
    Object.assign(this, { repo, branch, token, files: new Map(), texts: new Map(), urls: new Map(), asked: new Map(), head: "" });
  }

  async call(path, options = {}) {
    let r;
    try {
      r = await fetch(API + path, {
        ...options, cache: "no-store",
        headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${this.token}`, "X-GitHub-Api-Version": "2022-11-28" },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch (e) {
      throw new Error("GitHub can't be reached. Check the internet connection and try again.");
    }
    if (r.ok) return r.status === 204 ? null : r.json();
    const info = await r.json().catch(() => ({}));
    const e = new Error(r.status === 401 ? "GitHub didn't accept the token. It may have expired: sign in again with a new one."
      : r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0" ? "GitHub's hourly limit is reached. Try again in a while."
      : r.status === 403 ? "This token isn't allowed to do that. It needs Contents: Read and write on the source repository."
      : info.message || `GitHub answered ${r.status}`);
    e.status = r.status;
    e.denied = r.status === 403 && r.headers.get("x-ratelimit-remaining") !== "0" && !r.headers.get("retry-after");   // the token lacks a permission
    throw e;
  }

  at(path, options) { return this.call(`/repos/${this.repo}${path}`, options); }

  /** Runs ask() once for everyone who wants the same thing at the same time. */
  once(what, ask) {
    if (!this.asked.has(what)) this.asked.set(what, ask().finally(() => this.asked.delete(what)));
    return this.asked.get(what);
  }

  async signIn() {
    const [user, repo] = await Promise.all([this.call("/user"), this.at("").catch((e) => {
      if (e.status === 404) throw new Error(`This token can't see ${this.repo}. Give it access to that repository.`);
      throw e;
    })]);
    if (repo.permissions && !repo.permissions.push) throw new Error("This account can read the site but not change it.");
    this.user = { login: user.login, name: user.name || user.login, avatar: user.avatar_url };
    return this.user;
  }

  /** The list of files at the newest version. True when it changed. */
  async refresh() {
    const ref = await this.at(`/git/ref/heads/${this.branch}`);
    if (ref.object.sha === this.head) return false;
    const [commit, tree] = await Promise.all([this.at(`/git/commits/${ref.object.sha}`), this.at(`/git/trees/${ref.object.sha}?recursive=1`)]);
    this.files = new Map(tree.tree.filter((f) => f.type === "blob").map((f) => [f.path, { sha: f.sha, size: f.size }]));
    this.head = ref.object.sha;
    this.tree = commit.tree.sha;
    return true;
  }

  sha(path) { return this.files.get(path)?.sha || null; }

  async text(path) {
    const sha = this.sha(path);
    if (!sha) return "";
    if (!this.texts.has(sha)) this.texts.set(sha, textOf((await this.once(sha, () => this.at(`/git/blobs/${sha}`))).content));
    return this.texts.get(sha);
  }

  /** Every text file directly in a folder: [{path, text}]. One request for the whole folder. */
  folder(dir, ext) { return this.once(`${this.head}:${dir}/*.${ext}`, () => this.readFolder(dir, ext)); }

  async readFolder(dir, ext) {
    const list = [...this.files.keys()].filter((p) => p.startsWith(dir + "/") && !p.slice(dir.length + 1).includes("/") && p.endsWith("." + ext));
    if (list.filter((p) => !this.texts.has(this.sha(p))).length > 3) {
      const [owner, name] = this.repo.split("/");
      try {
        const r = await this.call("/graphql", { method: "POST", body: {
          query: "query($o:String!,$n:String!,$e:String!){repository(owner:$o,name:$n){object(expression:$e){... on Tree{entries{oid object{... on Blob{text isTruncated}}}}}}}",
          variables: { o: owner, n: name, e: `${this.head}:${dir}` } } });
        for (const f of r.data?.repository?.object?.entries || []) if (typeof f.object?.text === "string" && !f.object.isTruncated) this.texts.set(f.oid, f.object.text);
      } catch (e) { if (e.status === 401) throw e; }   // otherwise one by one below
    }
    const out = [];
    for (let i = 0; i < list.length; i += 8) out.push(...await Promise.all(list.slice(i, i + 8).map(async (path) => ({ path, text: await this.text(path) }))));
    return out;
  }

  /** An address for a file that isn't on the public site. */
  async blobUrl(path) {
    const sha = this.sha(path);
    if (!sha) return "";
    if (!this.urls.has(sha)) {
      const b = await this.at(`/git/blobs/${sha}`);
      this.urls.set(sha, URL.createObjectURL(new Blob([bytesOf(b.content)], { type: IMAGE_TYPES[path.split(".").pop().toLowerCase()] || "application/octet-stream" })));
    }
    return this.urls.get(sha);
  }

  /**
   * Saves everything as one change. changes: [{path, text | base64 | remove, base}], base being the version that was
   * opened (null for a new file): if someone changed the file since, nothing is saved and Conflict is thrown.
   */
  async save(message, changes) {
    const blobs = [];
    for (const c of changes) {
      if (c.remove) { blobs.push(null); continue; }
      const b = await this.at("/git/blobs", { method: "POST", body: c.base64 != null ? { content: c.base64, encoding: "base64" } : { content: c.text, encoding: "utf-8" } });
      blobs.push(b.sha);
    }
    for (let attempt = 0; ; attempt++) {
      await this.refresh();
      for (const c of changes) if (c.base !== undefined && this.sha(c.path) !== c.base) throw new Conflict(c.path);
      const entries = changes.map((c, i) => ({ path: c.path, mode: "100644", type: "blob", sha: blobs[i] })).filter((e) => e.sha || this.sha(e.path));
      const tree = await this.at("/git/trees", { method: "POST", body: { base_tree: this.tree, tree: entries } });
      const commit = await this.at("/git/commits", { method: "POST", body: { message, tree: tree.sha, parents: [this.head] } });
      try {
        await this.at(`/git/refs/heads/${this.branch}`, { method: "PATCH", body: { sha: commit.sha, force: false } });
      } catch (e) {
        if (e.status === 422 && attempt < 3) continue;   // something else was saved in between: try on top of it
        throw e;
      }
      this.head = commit.sha;
      this.tree = tree.sha;
      changes.forEach((c, i) => {
        if (c.remove) return this.files.delete(c.path);
        this.files.set(c.path, { sha: blobs[i], size: c.base64 != null ? Math.round(c.base64.length * 0.75) : c.text.length });
        if (c.text != null) this.texts.set(blobs[i], c.text);
      });
      return commit.sha;
    }
  }

  history(path, count = 20) { return this.at(`/commits?sha=${this.branch}&per_page=${count}${path ? "&path=" + encodeURIComponent(path) : ""}`); }

  async textAt(path, commit) { return textOf((await this.at(`/contents/${path.split("/").map(encodeURIComponent).join("/")}?ref=${commit}`)).content); }

  /** The newest site build, or null when the token may not read it. */
  async build() {
    try {
      const run = (await this.at("/actions/workflows/deploy.yml/runs?per_page=1")).workflow_runs[0];
      if (!run || run.status !== "in_progress") return run || null;
      const { jobs } = await this.at(`/actions/runs/${run.id}/jobs`);   // the last step only tells search engines: the site is out before it
      const out = jobs[0]?.steps?.find((s) => /^Publish/.test(s.name) && s.status === "completed" && s.conclusion === "success");
      return out ? { ...run, status: "completed", conclusion: "success", updated_at: out.completed_at || run.updated_at } : run;
    } catch (e) { return e.denied ? { denied: true } : null; }
  }
}
