// Checks the wording of the order confirmation email without Cloudflare or Resend.
// Run with: node scripts/test-order-email.mjs
import assert from "node:assert/strict";
import { orderEmail, PAYPAL_LINK } from "../src/order-email.js";

const { text, html } = orderEmail({
  firstName: "Test",
  itemName: "LKDE7: Sue L&wig - Tigra EP",
  price: 22,
  minimum: " minimum",
  shippingText: "Shipping within Germany(w/Hermes):6EUR",
  total: 28,
  latheNote: "These lathe cuts are made at cost (22\u20ac) - anything you are able to pay beyond that is appreciated and will go towards supporting the label and future releases",
  mailingAddress: "Test K\u00e4ufer\nMusterstra\u00dfe 1\n12345 Musterstadt\nGERMANY",
});

// old wording is gone
assert.ok(!/please send the following/i.test(text), "old 'Please send the following' line must be gone");
assert.ok(!/please send the following/i.test(html), "old 'Please send the following' line must be gone from HTML");
assert.ok(!/paypal email/i.test(text) && !/paypal email/i.test(html), "old 'Paypal email:' line must be gone");

// new wording is there
const sentence = "Send the total amount over Paypal (friends and family) and include your name or order number in the message. Follow this link to pay";
assert.ok(text.includes(sentence + ": " + PAYPAL_LINK), "plain-text part has the new wording and the URL");
assert.ok(html.includes(sentence.replace("Follow this link to pay", `Follow <a href="${PAYPAL_LINK}">this</a> link to pay`)), "HTML part links the word 'this'");

// the link points at the right page, and buyer input is escaped in the HTML part
assert.equal(PAYPAL_LINK, "https://www.paypal.com/paypalme/xvrperrone");
assert.ok(html.includes("L&amp;wig") && !html.includes("L&wig<"), "release name is HTML-escaped");
assert.ok(text.includes("L&wig") && text.includes("Musterstra\u00dfe"), "plain-text part keeps the original characters");


// line order: the lathe note and the PayPal payment line come after the address section,
// i.e. after the "If anything in this address is wrong" line and before "Thanks!"
const idx = (s, sub) => { const i = s.indexOf(sub); assert.ok(i >= 0, `missing: ${sub}`); return i; };
for (const [label, part] of [["plain text", text], ["HTML", html]]) {
  const shipping = idx(part, "Shipping to:");
  const wrong = idx(part, "If anything in this address is wrong, just reply to this email.");
  const lathe = idx(part, "These lathe cuts are made at cost");
  const pay = idx(part, "Send the total amount over Paypal (friends and family)");
  const thanks = idx(part, "Thanks!");
  assert.ok(shipping < wrong && wrong < lathe && lathe < pay && pay < thanks,
    `${label}: expected order Shipping to -> If anything... -> lathe note -> PayPal line -> Thanks, got ${[shipping, wrong, lathe, pay, thanks]}`);
}
// without a lathe note the payment line still sits right after the address section
const noLathe = orderEmail({ firstName: "Test", itemName: "LKDE5: X", price: 12, shippingText: "Shipping within Germany(w/Hermes):6EUR", total: 18, mailingAddress: "A\nB" });
assert.ok(!/lathe cuts/.test(noLathe.text) && !/lathe cuts/.test(noLathe.html), "no lathe note for normal releases");
for (const [label, part] of [["plain text", text], ["plain text (no lathe note)", noLathe.text]]) {
  assert.ok(/Total Amount: [^\n]*\n\n Shipping to:\n/.test(part),
    `${label}: expected a blank line between the Total Amount line and the Shipping to line`);
}
for (const [label, part] of [["HTML", html], ["HTML (no lathe note)", noLathe.html]]) {
  assert.ok(/<p>Total Amount: [^<]*<\/p>\n<p>Shipping to:/.test(part),
    `${label}: expected Total Amount and Shipping to in separate paragraphs`);
}

for (const part of [noLathe.text, noLathe.html]) {
  assert.ok(part.indexOf("If anything in this address is wrong") < part.indexOf("Send the total amount over Paypal"), "payment line after the address section without a lathe note");
}

console.log("TEXT PART:\n" + text + "\n\nHTML PART:\n" + html);
console.log("\nOK: order email wording and link verified");
