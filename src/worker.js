// Worker for letzterkussdesengels.site: the order API (/api/*), the home page lists and release
// pages built from the database (src/pages.js), and the admin page (/admin, src/admin.js).
// Everything else (images, CSS, other pages) is served as static files from the repo root.

import { checkAddress, formatAddress } from "../js/address.js";
import { shippingPrice, carrier } from "../js/shipping.js";
import { serveHome, servePage, sizeList, isMinimumLabel, PWYC_AT_COST } from "./pages.js";
import { handleAdmin, serveImage } from "./admin.js";

// Releases (name, price, shipping type, page content) live in the D1 "releases" table, edited on /admin.
// Prices are read from there, never from the page, so a buyer cannot change them.


const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const clean = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/orders" && request.method === "POST") {
      return handleOrder(request, env);
    }
    if (url.pathname === "/api/releases" && request.method === "GET") {
      return listReleases(env);
    }
    if (url.pathname.startsWith("/api/")) return json(404, "not found");

    if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) return handleAdmin(request, env);
    if (url.pathname.startsWith("/img/")) return serveImage(env, url.pathname.slice(5));
    if ((url.pathname === "/" || url.pathname === "/index.html") && request.method === "GET") return serveHome(request, env);
    const page = url.pathname.match(/^\/pages\/([a-z0-9-]+)(\.html)?$/i);
    if (page && request.method === "GET") {
      const res = await servePage(env, page[1].toLowerCase());
      if (res) return res;
    }
    return env.ASSETS.fetch(request);
  },
};

// Public price list for the pages: { key: { name, price, type } }
async function listReleases(env) {
  const { results } = await env.DB.prepare(
    `SELECT key, name, price_eur AS price, shipping_type AS type, price_label LIKE '%€ minimum' AS minimum FROM releases`
  ).all();
  const body = Object.fromEntries(results.map(({ key, ...rest }) => [key, rest]));
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function handleOrder(request, env) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json(422, "invalid request");
  }

  const key = clean(data.key, 50);
  const country = clean(data.country, 5).toLowerCase();
  const order = {
    firstName: clean(data.firstName, 100),
    lastName: clean(data.lastName, 100),
    email: clean(data.email, 200),
    mailingList: data.mailingList === true ? 1 : 0,
    date: clean(data.date, 100),
  };

  const item = await env.DB.prepare(
    "SELECT name, price_eur AS price, shipping_type AS type, status, sizes, price_label FROM releases WHERE key = ?"
  ).bind(key).first();
  if (!item) return json(422, "unknown release");
  if (item.status !== "available") return json(422, "sorry, this item is sold out");
  const sizes = sizeList(item.sizes);
  const size = sizes.length ? clean(data.size, 5).toUpperCase() : null;
  if (sizes.length && !sizes.includes(size)) return json(422, { errors: ["please choose a size"] });
  const itemName = size ? `${item.name} - Size ${size}` : item.name;
  const shipping = shippingPrice(item.type, country); // Hermes flat price in Germany, else DHL price + 1€ packaging, rounded up
  if (shipping === undefined) return json(422, "unsupported country");

  // 422 = something to fix in the form: the page shows these messages to the buyer.
  const errors = [];
  if (order.firstName.length < 1 || order.lastName.length < 1) errors.push("first and last name are required");
  const emailOk = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(order.email);
  if (!emailOk) errors.push("email address doesn't look right");
  const { address, errors: addressErrors } = checkAddress(data.address || {}, country);
  errors.push(...addressErrors);
  if (emailOk && !(await emailDomainAcceptsMail(order.email))) {
    errors.push(`the email domain "${order.email.split("@")[1]}" can't receive email, please check for typos`);
  }
  if (errors.length) return json(422, { errors });
  order.mailingAddress = formatAddress(`${order.firstName} ${order.lastName}`, address, country);

  const total = item.price + shipping;

  // No stock count: every order is accepted until the release is marked sold out on the admin page.
  let orderNumber;
  for (let attempt = 0; attempt < 5; attempt++) {
    orderNumber = Math.floor(100000 + Math.random() * 900000);
    try {
      const res = await env.DB.prepare(
        `INSERT INTO orders (order_number, release_key, first_name, last_name, email, mailing_address,
                             country, mailing_list, price_eur, shipping_eur, total_eur, client_date, size)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
      )
        .bind(orderNumber, key, order.firstName, order.lastName, order.email, order.mailingAddress,
              country, order.mailingList, item.price, shipping, total, order.date, size)
        .run();
      break;
    } catch (err) {
      if (!String(err).includes("UNIQUE") || attempt === 4) {
        console.error("order insert failed", err);
        return json(500, "could not save order");
      }
    }
  }

  // Minimum-price lathe releases: amounts are minimums. Those and the older PWYC lathe releases get the lathe note.
  const minimum = isMinimumLabel(item.price_label) ? " minimum" : "";
  const latheNote = item.price_label
    ? ` These lathe cuts are made at cost (${minimum ? item.price : PWYC_AT_COST}€) - anything you are able to pay beyond that is appreciated and will go towards supporting the label and future releases\n\n`
    : "";
  const text =
    `\n Hi ${order.firstName}, thanks for your order. \n\n` +
    ` Please send the following total over Paypal(friends and family plz) and include your name or order number in the message.\n\n` +
    ` ${itemName}: ${item.price}EUR${minimum}\n` +
    (country === "de"
      ? ` Shipping within Germany(w/${carrier(country)}):${shipping}EUR \n\n`
      : ` Shipping from Germany(w/DHL + tracking):${shipping}EUR \n\n`) +
    ` Total Amount: ${total}EUR${minimum}\n` +
    latheNote +
    ` Paypal email: ${env.PAYPAL_EMAIL}\n\n` +
    ` Shipping to:\n${order.mailingAddress.replace(/^/gm, "   ")}\n\n` +
    ` If anything in this address is wrong, just reply to this email.\n\n Thanks!`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.FROM_EMAIL,
        to: [order.email],
        // copies of every order email; BCC so buyers do not see these addresses
        bcc: [env.OWNER_EMAIL, ...(env.COPY_EMAILS || "").split(",")].map((e) => e && e.trim()).filter(Boolean),
        reply_to: env.OWNER_EMAIL || undefined,
        subject: `${itemName} - Order # ${orderNumber}`,
        text,
      }),
    });
    if (res.ok) {
      await env.DB.prepare("UPDATE orders SET email_sent = 1 WHERE order_number = ?").bind(orderNumber).run();
    } else {
      console.error("resend error", res.status, await res.text());
    }
  } catch (err) {
    console.error("resend request failed", err);
  }

  // The order is saved even if the email failed (email_sent = 0 shows which ones to follow up).
  return json(200, `Post order ${orderNumber}`);
}

// True if the email domain has a mail server (MX) or at least resolves (A), using Cloudflare DNS.
// If the DNS lookup itself fails, accept the address rather than block a real order.
async function emailDomainAcceptsMail(email) {
  const domain = email.split("@")[1].toLowerCase();
  const lookup = async (type) => {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`, {
      headers: { Accept: "application/dns-json" },
    });
    if (!res.ok) throw new Error("dns " + res.status);
    const body = await res.json();
    return body.Status === 0 && (body.Answer || []).length > 0;
  };
  try {
    return (await lookup("MX")) || (await lookup("A"));
  } catch (err) {
    console.error("email domain lookup failed", err);
    return true;
  }
}
