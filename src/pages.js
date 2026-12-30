// Release pages (/pages/<slug>.html) and the LABEL / DISTRO / MERCH lists on the home page,
// built from the releases table. Releases are added and edited on the admin page (src/admin.js).

export const SECTIONS = ["label", "distro", "merch"];
// Minimum prices for label lathe cuts, by size: the page shows e.g. [22€ minimum + Shipping] and the
// email asks for at least that amount. Change the numbers here (and in src/admin.html) if they change.
export const LATHE_MINIMUMS = { min7: 18, min10: 22, min12: 25 }; // 7", 10", 12"
export const minLabel = (price) => `${price}€ minimum`;
export const isMinimumLabel = (label) => /^\d+€ minimum$/.test(label || "");
export const PWYC_AT_COST = 25; // "made at cost" amount in the email for older PWYC releases
// Sizes that can be offered for clothing. Add more here (and in src/admin.html) when needed.
export const SIZES = ["XS", "S", "L", "XL"];
export const sizeList = (sizes) => String(sizes || "").split(",").map((s) => s.trim()).filter((s) => SIZES.includes(s));

const COLUMNS = `key, slug, section, list_text, title, price_eur AS price, price_label, released_by, image,
  link_url, overlay_html, digitals_url, embed_html, status, position, sizes`;

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Release titles are written in parts separated by " - " (e.g. "LKDE5: Midnight Climax - Soul
// Crusher - Vinyl 7\" Lathe"). Each part gets its own <span class="titlePart">, and the separators
// are kept verbatim inside hidden-on-mobile <span class="titleSep"> spans, so desktop still shows
// the title on one line while the mobile stylesheet breaks it into one line per part.
const TITLE_SEP = /(\s+[-\u2013\u2014]\s+)/;
export const titleHtml = (title) =>
  String(title ?? "")
    .split(TITLE_SEP)
    .map((part, i) => (i % 2 ? `<span class="titleSep">${esc(part)}</span>` : `<span class="titlePart">${esc(part)}</span>`))
    .join("");

const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, must-revalidate" },
  });

export async function releaseBySlug(env, slug) {
  return env.DB.prepare(`SELECT ${COLUMNS} FROM releases WHERE slug = ?`).bind(slug).first();
}

// GET /pages/<slug>(.html): the generated page, or null to fall back to a static file.
export async function servePage(env, slug) {
  const r = await releaseBySlug(env, slug);
  if (!r) return null;
  if (r.status === "hidden") return html("<!DOCTYPE html><p>not found</p>", 404);
  return html(renderPage(r));
}

const BANNER = "letzterkussdesengels.site.".repeat(28);

function sizeChoice(r) {
  const sizes = sizeList(r.sizes);
  if (!sizes.length) return "";
  const boxes = sizes
    .map((s) => `<input type="checkbox" id="size-${s}" class="sizeOption mailingCheckbox" name="size" value="${s}">
      <label for="size-${s}" class="mailingCheckboxText"> ${s} </label>`)
    .join("\n      ");
  return `<label>Size:</label><br>
      ${boxes}<br><br>
`;
}

export function renderPage(r) {
  const price =
    r.price_label === "" ? "" : r.price_label
      ? ` [${esc(r.price_label)} + Shipping]`
      : ` [<span data-price="${esc(r.key)}">${esc(r.price)}€</span> + Shipping]`;
  const overlay = r.overlay_html
    ? r.overlay_html
    : r.link_url
      ? `<a href="${esc(r.link_url)}"><p style="color:whitesmoke;background-color: black;"> ${esc(r.link_url)}</p></a>`
      : "";
  const form =
    r.status === "available"
      ? `<form id="formElem" data-release="${esc(r.key)}">
      <label for="firstName">First name:</label><br>
      <textarea rows="1" cols="40" id="firstName"></textarea><br>
      <label for="lastName">Last name:</label><br>
      <textarea rows="1" cols="40" id="lastName"></textarea><br>
      <label for="email">Email Address:</label><br>
      <textarea rows="1" cols="40" id="email"></textarea><br>
      <label for="mailingAddress">Mailing Address:</label><br>
      <textarea rows="5" id="mailingAddress" cols="40"></textarea><br><br>
${sizeChoice(r)}      <label for="country">Country:</label><br>
      <select id="country"><option value=""> -- Select One </option></select>
      <br><br>
      <input type="checkbox" id="mailingList" class="mailingCheckbox" name="mailingList" value="no">
      <label for="mailingList" class="mailingCheckboxText"> Add me to the mailing list  </label><br>
      <br>
      <input id="submit" type="button" value="Submit"><br><br>
      <p class="payInstructions"> <mark class="highlight">**you'll get an email with instructions for how to pay**</mark> </p>
    </form>`
      : `<p class="soldOut"><mark class="highlight"> sold out</mark> </p>`;
  // "digitals here" sits on the line right under "sold out" (or under the form), centered
  const digitalsLink = r.digitals_url
    ? `<a href="${esc(r.digitals_url)}" class="digitals"><p>(digitals here)</p></a>`
    : "";

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link rel="icon" href="/favicon.ico?v=2" sizes="32x32"><link rel="icon" href="/favicon-192.png?v=2" type="image/png" sizes="192x192"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <title>${esc(r.title)}</title>
  <link rel="stylesheet" href="/pages/formstyle2.css?v=20261230f">
</head>
<body>
 <div class="grid">
  <p class="banner">${BANNER}</p>

  <div class="header">
    <p> ${titleHtml(r.title)}${price}</p>
    ${r.released_by ? `<p class="releasedBy"> released by ${esc(r.released_by)}</p>` : ""}
  </div>

  <div class="leftcolumn">
    ${r.image ? `<img src="${esc(r.image)}" style="height:100%;width:100%;" alt="${esc(r.title)}">` : ""}
    <div class="leftcolumn_overlay">${overlay}</div>
  </div>

  <div class="rightcolumn">
    ${digitalsLink && r.status !== "available" ? `<div class="soldOutBlock">${form}${digitalsLink}</div>` : form + digitalsLink}
  </div>

  <div class="footer">
    <br>
    ${r.embed_html || ""}
    <br>
    <a href="/index.html">
      <p style="text-align: center;" class="returnMarker"><mark class="highlight"> &lt;-&gt; return</mark> </p>
    </a>
    <br><br>
  </div>
 </div>
</body>
${r.status === "available" ? `<script src="/js/order.js?v=20261229g"></script>` : ""}
</html>`;
}

// The home page: index.html with its LABEL / DISTRO / MERCH lists filled from the database.
export async function serveHome(request, env) {
  const page = await env.ASSETS.fetch(new Request(new URL("/", request.url), request));
  if (!page.ok || !(page.headers.get("Content-Type") || "").includes("text/html")) return page;
  const { results } = await env.DB.prepare(
    `SELECT slug, section, list_text, status FROM releases
     WHERE section IS NOT NULL AND slug IS NOT NULL AND status != 'hidden'
     ORDER BY position DESC`
  ).all();
  const lists = Object.fromEntries(SECTIONS.map((s) => [s, ""]));
  for (const r of results) {
    if (!(r.section in lists)) continue;
    const sold = r.status === "sold_out" ? " - [SOLD OUT]" : "";
    lists[r.section] += `
        <a href="pages/${esc(r.slug)}.html">
          <p> <mark class="highlight">${esc(r.list_text)}${sold} </mark></p>
        </a>`;
  }
  let rewriter = new HTMLRewriter();
  for (const s of SECTIONS) {
    rewriter = rewriter.on(`div.${s}-list2`, { element: (el) => el.setInnerContent(lists[s] + "\n", { html: true }) });
  }
  const res = rewriter.transform(page);
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  headers.delete("ETag");
  return new Response(res.body, { status: res.status, headers });
}

// Player embed code pasted on the admin page: keep only iframes from music/video sites, plus the
// plain links/text SoundCloud adds under its player. Everything else (scripts, event handlers) is dropped.
const EMBED_HOSTS = ["bandcamp.com", "soundcloud.com", "youtube.com", "youtube-nocookie.com", "vimeo.com", "mixcloud.com"];
const ALLOWED = {
  iframe: ["src", "width", "height", "style", "title", "allow", "allowfullscreen", "frameborder", "scrolling", "seamless"],
  a: ["href", "title", "target", "style"],
  div: ["style"],
  br: [],
  p: ["style"],
  span: ["style"],
};

const hostAllowed = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && EMBED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
  } catch {
    return false;
  }
};

export async function sanitizeEmbed(input) {
  if (!input || !input.trim()) return null;
  const out = await new HTMLRewriter()
    .on("*", {
      element(el) {
        const tag = el.tagName.toLowerCase();
        if (!(tag in ALLOWED)) {
          if (["script", "style", "object", "embed", "form", "svg", "math", "template"].includes(tag)) el.remove();
          else el.removeAndKeepContent();
          return;
        }
        for (const [name] of [...el.attributes]) {
          if (!ALLOWED[tag].includes(name.toLowerCase())) el.removeAttribute(name);
        }
        if (tag === "iframe" && !hostAllowed(el.getAttribute("src") || "")) el.remove();
        if (tag === "a") {
          const href = el.getAttribute("href") || "";
          if (!/^https:\/\//i.test(href)) el.removeAttribute("href");
          el.setAttribute("rel", "noopener");
        }
        const style = el.getAttribute("style");
        if (style && /url\(|expression|javascript:/i.test(style)) el.removeAttribute("style");
      },
    })
    .transform(new Response(input, { headers: { "Content-Type": "text/html" } }))
    .text();
  return out.trim() || null;
}
