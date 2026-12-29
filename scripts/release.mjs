#!/usr/bin/env node
// Manage releases in the live D1 database (add --local to use the local dev database).
//
//   npm run release -- list
//   npm run release -- add lkde8 "Artist - Title - (LKDE8) - Vinyl 12\"" 25 vinyl
//   npm run release -- price lkde8 22
//   npm run release -- orders [lkde8]
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2).filter((a) => a !== "--local");
const target = process.argv.includes("--local") ? "--local" : "--remote";
const [cmd, ...rest] = args;
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const num = (s, what) => {
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) fail(`${what} must be a number`);
  return n;
};
function fail(msg) {
  console.error(msg + "\nSee the top of scripts/release.mjs for usage.");
  process.exit(1);
}
const sql = (command) =>
  execFileSync("npx", ["wrangler", "d1", "execute", "lkde-orders", target, "--command", command], {
    stdio: "inherit",
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true" },
  });

const LIST = `SELECT r.key, r.price_eur AS price, r.shipping_type AS type,
  (SELECT COUNT(*) FROM orders o WHERE o.release_key = r.key) AS ordered, r.name
  FROM releases r ORDER BY r.created_at DESC, r.key`;

switch (cmd) {
  case "list":
    sql(LIST);
    break;
  case "add": {
    const [key, name, price, type] = rest;
    if (!key || !name || !["tape", "vinyl"].includes(type)) fail('usage: add <key> "<name>" <price> <tape|vinyl>');
    sql(`INSERT INTO releases (key, name, price_eur, shipping_type)
         VALUES (${q(key)}, ${q(name)}, ${num(price, "price")}, ${q(type)})`);
    break;
  }
  case "price":
    sql(`UPDATE releases SET price_eur = ${num(rest[1], "price")} WHERE key = ${q(rest[0])}`);
    break;
  case "orders":
    sql(`SELECT order_number, release_key, size, first_name, last_name, email, country, mailing_address,
                total_eur, mailing_list, email_sent, created_at FROM orders
         ${rest[0] ? `WHERE release_key = ${q(rest[0])}` : ""} ORDER BY id DESC LIMIT 100`);
    break;
  default:
    fail("unknown command");
}
