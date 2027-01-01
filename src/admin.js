// Admin page at /admin: log in with the ADMIN_PASSWORD secret, then add, edit, reorder and
// mark releases sold out. Cover images are stored in the STORE KV namespace and served at /img/<id>.

import { SECTIONS, SIZES, LATHE_MINIMUMS, minLabel, esc, sanitizeEmbed } from "./pages.js";
import ADMIN_APP from "./admin.html"; // bundled as text by wrangler

const COOKIE = "lkde_admin";
const SESSION_DAYS = 30;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const enc = new TextEncoder();

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src https:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};
const page = (body, status = 200, extra = {}) =>
  new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...SECURITY_HEADERS, ...extra } });

// --- sessions: "<expiry ms>.<HMAC of expiry keyed with the password>"; changing the password logs everyone out
async function sign(env, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sameSecret(a, b) {
  const [ha, hb] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(ha, hb);
}

async function isLoggedIn(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const cookie = (request.headers.get("Cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!cookie) return false;
  const [expiry, sig] = cookie.slice(COOKIE.length + 1).split(".");
  if (!expiry || !sig || Number(expiry) < Date.now()) return false;
  return sameSecret(sig, await sign(env, `admin:${expiry}`));
}

// Form posts and API writes must come from this site (stops other sites using a logged-in browser).
const sameOrigin = (request) => {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin;
};

export async function handleAdmin(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/admin";

  if (!env.ADMIN_PASSWORD) return page("<p>The admin page is not set up yet: the ADMIN_PASSWORD secret is missing.</p>", 503);

  if (path === "/admin/login" && request.method === "POST") return login(request, env);
  if (path === "/admin/logout" && request.method === "POST") {
    return new Response(null, {
      status: 303,
      headers: { Location: "/admin", "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` },
    });
  }

  const loggedIn = await isLoggedIn(request, env);
  if (path === "/admin" && request.method === "GET") return loggedIn ? page(ADMIN_APP) : page(loginPage());

  if (path.startsWith("/admin/api/")) {
    if (!loggedIn) return json(401, { error: "not logged in" });
    if (request.method !== "GET" && (!sameOrigin(request) || request.headers.get("X-LKDE-Admin") !== "1")) {
      return json(403, { error: "forbidden" });
    }
    try {
      return await api(request, env, path.slice("/admin/api".length));
    } catch (err) {
      console.error("admin api error", err);
      return json(500, { error: "something went wrong: " + err.message });
    }
  }
  return json(404, { error: "not found" });
}

async function login(request, env) {
  if (!sameOrigin(request)) return page(loginPage("Please try again."), 403);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const tries = Number((await env.STORE.get(`login-fail:${ip}`)) || 0);
  if (tries >= 10) return page(loginPage("Too many wrong passwords. Try again in 15 minutes."), 429);

  const form = await request.formData();
  const ok = await sameSecret(String(form.get("password") || ""), env.ADMIN_PASSWORD);
  if (!ok) {
    await env.STORE.put(`login-fail:${ip}`, String(tries + 1), { expirationTtl: 900 });
    await new Promise((r) => setTimeout(r, 1000));
    return page(loginPage("Wrong password."), 401);
  }
  const expiry = Date.now() + SESSION_DAYS * 864e5;
  const value = `${expiry}.${await sign(env, `admin:${expiry}`)}`;
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/admin",
      "Set-Cookie": `${COOKIE}=${value}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`,
    },
  });
}

function loginPage(message = "") {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LKDE admin</title>
<link rel="icon" href="/favicon.ico?v=3" sizes="32x32"><link rel="icon" href="/favicon-192.png?v=3" type="image/png" sizes="192x192"><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=3">
<style>body{font-family:system-ui,sans-serif;background:#fff;color:#111;display:grid;place-items:center;min-height:95vh;margin:0}
form{display:grid;gap:12px;width:min(320px,90vw);text-align:center}
.logo{width:min(400px,85vw);height:auto;justify-self:center}
input,button{font-size:18px;padding:10px;border-radius:6px;border:1px solid #888}
button{background:#111;color:#fff;cursor:pointer}.msg{color:#c00}</style></head><body>
<form method="post" action="/admin/login"><img class="logo" src="/admin-logo.png?v=2" alt="Letzter Kuss des Engels"><h1 style="margin:0;font-size:22px;text-align:center">LKDE ADMIN</h1>
${message ? `<p class="msg">${esc(message)}</p>` : ""}
<input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required>
<button>Log in</button></form></body></html>`;
}

// --- API
const RELEASE_COLUMNS = `key, name, price_eur AS price, shipping_type AS type, slug, section, list_text, title,
  price_label, released_by, image, link_url, overlay_html IS NOT NULL AS has_overlay, digitals_url, embed_html, status, position, sizes`;

async function api(request, env, path) {
  if (path === "/releases" && request.method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT ${RELEASE_COLUMNS} FROM releases WHERE section IS NOT NULL ORDER BY position DESC`
    ).all();
    return json(200, results);
  }
  if (path === "/releases" && request.method === "POST") return saveRelease(env, await request.json(), null);

  let m = path.match(/^\/releases\/([a-z0-9-]+)$/);
  if (m && request.method === "PUT") return saveRelease(env, await request.json(), m[1]);

  if (m && request.method === "DELETE") return deleteRelease(env, m[1]);

  m = path.match(/^\/releases\/([a-z0-9-]+)\/orders$/);
  if (m && request.method === "GET") {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE release_key = ?").bind(m[1]).first();
    return json(200, { orders: row.n });
  }

  m = path.match(/^\/releases\/([a-z0-9-]+)\/move$/);
  if (m && request.method === "POST") return moveRelease(env, m[1], (await request.json()).direction);

  if (path === "/image" && request.method === "POST") return uploadImage(request, env);
  return json(404, { error: "not found" });
}

const KEY_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const optUrl = (v) => {
  const s = str(v, 500);
  return s && /^https?:\/\/[^\s"<>]+$/i.test(s) ? s : null;
};

async function saveRelease(env, data, existingKey) {
  const errors = [];
  const r = {
    name: str(data.name, 200),
    price_eur: Number(data.price),
    shipping_type: data.type,
    section: data.section,
    list_text: str(data.list_text, 300),
    title: str(data.title, 300),
    price_label: null, // set from data.pricing below
    released_by: str(data.released_by, 200) || null,
    image: str(data.image, 300) || null,
    link_url: optUrl(data.link_url),
    digitals_url: optUrl(data.digitals_url),
    embed_html: await sanitizeEmbed(str(data.embed_html, 20000)),
    status: data.status,
    // only when "provide sizing options" is ticked; kept in the order of SIZES
    sizes: data.has_sizes ? SIZES.filter((s) => Array.isArray(data.sizes) && data.sizes.includes(s)).join(",") || null : null,
  };
  // fixed: [30€ + Shipping] · min7/min10/min12: [18/22/25€ minimum + Shipping], no price to enter
  // other: [PWYC + Shipping] (older releases) · none: no price in the heading
  const pricing = data.pricing;
  if (pricing === "fixed") {
    if (data.price === "" || data.price == null) errors.push("Enter a price, or choose one of the minimum prices");
  } else if (pricing in LATHE_MINIMUMS) {
    r.price_eur = LATHE_MINIMUMS[pricing];
    r.price_label = minLabel(r.price_eur);
  } else if (pricing === "other") {
    r.price_label = str(data.price_label, 40);
    if (!r.price_label) errors.push("Enter the text for the heading (e.g. PWYC), or choose another price option");
    if (!Number.isFinite(r.price_eur)) r.price_eur = 0;
  } else if (pricing === "none") {
    r.price_label = "";
    if (!Number.isFinite(r.price_eur)) r.price_eur = 0;
  } else {
    errors.push("Choose how the price is shown");
  }
  if (!r.name) errors.push("Name in emails is required");
  if (!r.title) errors.push("Page heading is required");
  if (!r.list_text) errors.push("Home page line is required");
  if (!Number.isFinite(r.price_eur) || r.price_eur < 0 || r.price_eur > 10000) errors.push("Price must be a number");
  if (!["tape", "vinyl"].includes(r.shipping_type)) errors.push("Shipping type must be tape or vinyl");
  if (!SECTIONS.includes(r.section)) errors.push("Section must be label, distro or merch");
  if (!["available", "sold_out", "hidden"].includes(r.status)) errors.push("Status is not valid");
  if (data.has_sizes && !r.sizes) errors.push("Tick at least one size, or untick \"Provide sizing options\"");
  if (r.image && !/^\/(img|pages)\/[^\s"<>]+$/.test(r.image)) errors.push("Cover image is not valid");
  if (str(data.link_url, 500) && !r.link_url) errors.push("Discogs/info link must start with https://");
  if (str(data.digitals_url, 500) && !r.digitals_url) errors.push("Digitals link must start with https://");

  if (existingKey) {
    if (errors.length) return json(422, { errors });
    const current = await env.DB.prepare("SELECT section, position FROM releases WHERE key = ?").bind(existingKey).first();
    if (!current) return json(404, { errors: ["This release no longer exists"] });
    if (current.section !== r.section) r.position = await nextPosition(env, r.section); // moved to another list: put it on top
    const cols = Object.keys(r);
    await env.DB.prepare(`UPDATE releases SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(", ")} WHERE key = ?${cols.length + 1}`)
      .bind(...Object.values(r), existingKey)
      .run();
    return json(200, { key: existingKey });
  }

  const key = str(data.key, 40).toLowerCase();
  if (!KEY_RE.test(key)) errors.push("Page address may only use lowercase letters, numbers and dashes");
  else if (await env.DB.prepare("SELECT 1 FROM releases WHERE key = ?1 OR slug = ?1").bind(key).first()) {
    errors.push(`The page address "${key}" is already used by another release`);
  }
  if (errors.length) return json(422, { errors });
  const row = { key, slug: key, position: await nextPosition(env, r.section), ...r };
  const cols = Object.keys(row);
  await env.DB.prepare(`INSERT INTO releases (${cols.join(", ")}) VALUES (${cols.map((_, i) => `?${i + 1}`).join(", ")})`)
    .bind(...Object.values(row))
    .run();
  return json(200, { key });
}

// Removes the release: its page and home page line disappear. Orders already placed for it are
// kept (they keep the release key), and so is the cover image.
async function deleteRelease(env, key) {
  const res = await env.DB.prepare("DELETE FROM releases WHERE key = ?").bind(key).run();
  if (!res.meta.changes) return json(404, { errors: ["This release no longer exists"] });
  return json(200, { deleted: key });
}

async function nextPosition(env, section) {
  const row = await env.DB.prepare("SELECT COALESCE(MAX(position), 0) + 1 AS p FROM releases WHERE section = ?").bind(section).first();
  return row.p;
}

// Swap with the neighbour above (direction "up") or below ("down") in the same list.
async function moveRelease(env, key, direction) {
  const r = await env.DB.prepare("SELECT section, position FROM releases WHERE key = ?").bind(key).first();
  if (!r) return json(404, { error: "not found" });
  const other = await env.DB.prepare(
    direction === "up"
      ? "SELECT key, position FROM releases WHERE section = ?1 AND position > ?2 ORDER BY position ASC LIMIT 1"
      : "SELECT key, position FROM releases WHERE section = ?1 AND position < ?2 ORDER BY position DESC LIMIT 1"
  ).bind(r.section, r.position).first();
  if (!other) return json(200, { moved: false });
  await env.DB.batch([
    env.DB.prepare("UPDATE releases SET position = ? WHERE key = ?").bind(other.position, key),
    env.DB.prepare("UPDATE releases SET position = ? WHERE key = ?").bind(r.position, other.key),
  ]);
  return json(200, { moved: true });
}

async function uploadImage(request, env) {
  const type = (request.headers.get("Content-Type") || "").split(";")[0];
  if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return json(422, { errors: ["Image must be JPEG, PNG or WebP"] });
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_IMAGE_BYTES) return json(422, { errors: ["Image is too large (max 3 MB after resizing)"] });
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20) + (type === "image/png" ? ".png" : type === "image/webp" ? ".webp" : ".jpg");
  await env.STORE.put(`img:${id}`, body, { metadata: { type } });
  return json(200, { url: `/img/${id}` });
}

// GET /img/<id>: an uploaded cover image.
export async function serveImage(env, id) {
  if (!/^[a-f0-9]{20}\.(jpg|png|webp)$/.test(id)) return new Response("not found", { status: 404 });
  const { value, metadata } = await env.STORE.getWithMetadata(`img:${id}`, { type: "stream" });
  if (!value) return new Response("not found", { status: 404 });
  return new Response(value, {
    headers: { "Content-Type": metadata?.type || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
