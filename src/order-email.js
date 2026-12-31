// Order confirmation email (plain-text part + HTML part) sent through Resend after an order is saved.
// It lives in its own file so the wording can be checked outside Cloudflare with plain Node
// (see scripts/test-order-email.mjs).

// Buyers pay the total through this PayPal.Me page.
export const PAYPAL_LINK = "https://www.paypal.com/paypalme/xvrperrone";

// HTML-escape anything that comes from the buyer (name, address) or from the database (release name).
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const PAYMENT_HTML =
  `Send the total amount over Paypal (friends and family) and include your name or order number in the message. ` +
  `Follow <a href="${PAYPAL_LINK}">this</a> link to pay.`;
const PAYMENT_TEXT =
  ` Send the total amount over Paypal (friends and family) and include your name or order number in the message. ` +
  `Follow this link to pay: ${PAYPAL_LINK}\n\n`;

// pieces: { firstName, itemName, price, minimum, shippingText, total, latheNote, mailingAddress }
export function orderEmail({ firstName, itemName, price, minimum = "", shippingText, total, latheNote = "", mailingAddress }) {
  // Plain-text part: mail clients turn the bare URL into a link. The word "this" can only be a link in the HTML part.
  // Order: order summary -> shipping address -> lathe note (if any) and PayPal payment line -> Thanks.
  const text =
    `\n Hi ${firstName}, thanks for your order. \n\n` +
    ` ${itemName}: ${price}EUR${minimum}\n` +
    ` ${shippingText} \n\n` +
    ` Total Amount: ${total}EUR${minimum}\n\n` +
    ` Shipping to:\n${mailingAddress.replace(/^/gm, "   ")}\n\n` +
    ` If anything in this address is wrong, just reply to this email.\n\n` +
    (latheNote ? ` ${latheNote}\n\n` : "") +
    PAYMENT_TEXT +
    ` Thanks!`;

  // HTML part: here the word "this" is the clickable link to the PayPal page.
  const html =
    `<p>Hi ${esc(firstName)}, thanks for your order.</p>\n` +
    `<p>${esc(itemName)}: ${price}EUR${esc(minimum)}<br>${esc(shippingText)}</p>\n` +
    `<p>Total Amount: ${total}EUR${esc(minimum)}</p>\n` +
    `<p>Shipping to:<br>${esc(mailingAddress).replace(/\n/g, "<br>")}</p>\n` +
    `<p>If anything in this address is wrong, just reply to this email.</p>\n` +
    (latheNote ? `<p>${esc(latheNote)}</p>\n` : "") +
    `<p>${PAYMENT_HTML}</p>\n` +
    `<p>Thanks!</p>`;

  return { text, html };
}
