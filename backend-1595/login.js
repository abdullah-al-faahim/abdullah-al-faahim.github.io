// The sign-in screen. The first time: a GitHub token and a password of your choice. After that the password is enough:
// the token is kept on this device, locked with that password (PBKDF2 + AES-GCM), and never leaves it except to GitHub.
import { h, add } from "./ui.js?v=91c1a0dc8b";

const VAULT = "backend-vault", SESSION = "backend-token", ROUNDS = 600000, SHORTEST = 8;
const text = new TextEncoder(), words = new TextDecoder();
const pack = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const quiet = (f) => { try { return f(); } catch (e) { return null; } };   // storage can be switched off

const vault = () => quiet(() => JSON.parse(localStorage.getItem(VAULT)));
export const forget = () => quiet(() => localStorage.removeItem(VAULT));
export const current = () => quiet(() => sessionStorage.getItem(SESSION));
export const leave = () => quiet(() => sessionStorage.removeItem(SESSION));

async function key(password, salt) {
  const base = await crypto.subtle.importKey("raw", text.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function lock(token, password, user) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(password, salt), text.encode(token));
  localStorage.setItem(VAULT, JSON.stringify({ salt: pack(salt), iv: pack(iv), data: pack(data), ...user }));
}
async function unlock(v, password) {
  try { return words.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unpack(v.iv) }, await key(password, unpack(v.salt)), unpack(v.data))); }
  catch (e) { throw new Error("That password isn't right. Try again."); }
}

function secret(id, label, props, hint) {
  const input = h("input", { type: "password", id, required: true, spellcheck: false, ...props });
  const eye = h("button.eye", { type: "button", "aria-label": "Show what is typed", onclick: () => {
    const on = input.type === "password";
    input.type = on ? "text" : "password";
    eye.replaceChildren(h("span", { icon: on ? "eye-slash" : "eye" }));
    eye.setAttribute("aria-label", on ? "Hide what is typed" : "Show what is typed");
    input.focus();
  } }, h("span", { icon: "eye" }));
  return { input, el: h("div.login-field", h("label", { for: id }, label), h("div.secret", input, eye), hint && h("p.hint", hint)) };
}

/** Draws the screen. open(token) signs in and resolves to {login, name, avatar}, or throws with a message. */
export function login(root, config, open, problem = "") {
  document.title = "Sign in · " + new URL(config.site).host;
  const about = config.login || {}, panel = h("div.login-card");
  const show = (...parts) => { panel.replaceChildren(); add(panel, parts); };
  const clock = h("time");
  const tick = () => { if (!clock.isConnected && clock.textContent) return clearInterval(timer); clock.textContent = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit" }); };
  const timer = setInterval(tick, 5000);
  tick();
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", hour12: false }));
  const greeting = hour < 5 ? "Working late" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const form = (parts, label, submit) => {
    const say = h("p.bad", { role: "alert" }, problem), go = h("button.btn.main", { type: "submit" }, label);
    const el = h("form", { onsubmit: async (e) => {
      e.preventDefault();
      if (go.disabled) return;
      go.disabled = true; go.textContent = "Signing in…"; say.textContent = "";
      try { await submit(); } catch (err) { say.textContent = err.message; go.disabled = false; go.textContent = label; el.querySelector("input:not([hidden])")?.focus(); }
    } }, parts, say, go);
    problem = "";
    return el;
  };
  const keep = (token) => quiet(() => sessionStorage.setItem(SESSION, token));

  const returning = (v) => {
    const pass = secret("password", "Password", { autocomplete: "current-password" });
    show(h("div.who", v.avatar && h("img", { src: v.avatar, alt: "", width: 60, height: 60 }), h("div", h("h1", "Welcome back"), h("p", v.name))),
      form([h("input", { type: "text", name: "username", autocomplete: "username", value: v.login, hidden: true }), pass.el], "Sign in", async () => {
        const token = await unlock(v, pass.input.value);
        try { await open(token); } catch (e) {
          if (e.status !== 401) throw e;
          forget();   // expired or deleted on GitHub
          problem = "Your GitHub token has expired. Make a new one and set a password again.";
          return first();
        }
        keep(token);
      }),
      h("div.login-links", h("button", { type: "button", onclick: () => first() }, "Forgot it? Use a GitHub token"), h("button", { type: "button", onclick: () => { forget(); first(); } }, "Remove this account from the device")));
    pass.input.focus();
  };

  const first = () => {
    const [owner, name] = config.repo.split("/");
    const make = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({ name: "Website dashboard", description: "Edits the site from its dashboard", target_name: owner, expires_in: 90, contents: "write", actions: "read" });
    const safe = !!globalThis.crypto?.subtle;
    const token = secret("token", "GitHub token", { autocomplete: "off", placeholder: "github_pat_…" });
    const pass = secret("new-password", "New password", { autocomplete: "new-password", required: false, minLength: SHORTEST }, `At least ${SHORTEST} characters. Next time you sign in with this only. Leave it empty on a shared computer.`);
    show(h("h1", "Sign in"), h("p.lead", "Set up this device once. After that, your password is enough."),
      form([token.el, safe && pass.el], "Sign in", async () => {
        const t = token.input.value.trim(), user = await open(t);
        keep(t);
        if (safe && pass.input.value) await lock(t, pass.input.value, user).catch(() => {});
      }),
      h("details", h("summary", "How do I get a token?"), h("ol",
        h("li", h("a", { href: make, target: "_blank", rel: "noopener" }, "Open GitHub's token page"), "."),
        h("li", "Repository access: choose “Only select repositories”, then ", h("b", name), "."),
        h("li", "Permissions: Contents “Read and write”, Actions “Read-only”."),
        h("li", "Generate the token, copy it and paste it above."))),
      vault() && h("div.login-links", h("button", { type: "button", onclick: () => returning(vault()) }, "Back to password")));
    token.input.focus();
  };

  root.replaceChildren(h("div.login-page",
    h("section.login-art", { "aria-hidden": "true" },
      h("p.login-clock", h("i"), "Dhaka ", clock),
      h("div.login-hello", h("b", greeting + ","), h("span", about.name || "")),
      about.picture && h("div.login-photo", h("img", { src: about.picture, alt: "", onerror: (e) => e.target.remove() }))),
    h("section.login-side", h("a.login-brand", { href: "/" }, h("img", { src: "/favicon.svg", alt: "", width: 40, height: 40 }), h("b", new URL(config.site).host)), panel, h("a.back", { href: "/", icon: "caret-left" }, "Back to the website"))));
  const v = vault();
  v && globalThis.crypto?.subtle ? returning(v) : first();
}
