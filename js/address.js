// Address rules shared by the order pages (js/order.js) and the Worker (src/worker.js),
// so the browser and the server always check the same thing.

// Postal code format per country code used in the order forms.
export const POSTAL = {
  at: /^\d{4}$/, be: /^\d{4}$/, bg: /^\d{4}$/, ch: /^\d{4}$/, cy: /^\d{4}$/,
  cz: /^\d{3} ?\d{2}$/, de: /^\d{5}$/, dk: /^\d{4}$/, ee: /^\d{5}$/, el: /^\d{3} ?\d{2}$/,
  es: /^\d{5}$/, fi: /^\d{5}$/, fr: /^\d{5}$/, hr: /^\d{5}$/, hu: /^\d{4}$/,
  ie: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i, // Eircode, e.g. D02 X285
  is: /^\d{3}$/, it: /^\d{5}$/, li: /^94\d{2}$/, lt: /^(LT-?)?\d{5}$/i, lu: /^(L-?)?\d{4}$/i,
  lv: /^(LV-?)?\d{4}$/i, mt: /^[A-Z]{3} ?\d{4}$/i, nl: /^\d{4} ?[A-Z]{2}$/i, no: /^\d{4}$/,
  pl: /^\d{2}-?\d{3}$/, pt: /^\d{4}-?\d{3}$/, ro: /^\d{6}$/, ru: /^\d{6}$/, se: /^\d{3} ?\d{2}$/,
  si: /^\d{4}$/, sk: /^\d{3} ?\d{2}$/, tr: /^\d{5}$/,
  uk: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i, // e.g. SW1A 1AA
  us: /^\d{5}(-\d{4})?$/, ca: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i, mx: /^\d{5}$/,
};

export const POSTAL_EXAMPLE = {
  cz: "110 00", el: "105 52", ie: "D02 X285", lt: "LT-01100", lu: "L-1234", lv: "LV-1050",
  mt: "VLT 1117", nl: "1012 AB", pl: "00-950", pt: "1100-148", se: "113 51", sk: "811 01",
  uk: "SW1A 1AA", us: "10001", ca: "K1A 0B1", li: "9490", is: "101", ro: "010011", ru: "101000",
};

// Countries where the state/province is part of the address.
export const NEEDS_REGION = ["us", "ca", "mx"];

// Countries where a street without a house number is normal (house names, rural addresses).
export const NUMBER_OPTIONAL = ["ie", "uk", "mt"];

const t = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

// Returns { address, errors }. address has trimmed fields; errors is a list of messages for the buyer.
export function checkAddress(input, country) {
  const a = {
    address1: t(input.address1, 200),
    address2: t(input.address2, 200),
    postalCode: t(input.postalCode, 20).toUpperCase(),
    city: t(input.city, 100),
    region: t(input.region, 100),
  };
  const errors = [];
  const rule = POSTAL[country];
  if (!rule) errors.push("please choose your country");
  if (a.address1.length < 4 || !/\p{L}/u.test(a.address1)) errors.push("street address is missing or too short");
  if (a.city.length < 2 || !/\p{L}/u.test(a.city)) errors.push("city is missing");
  if (!a.postalCode) errors.push("postal code is missing");
  else if (rule && !rule.test(a.postalCode)) {
    errors.push(`postal code "${a.postalCode}" doesn't look right${POSTAL_EXAMPLE[country] ? ` (example: ${POSTAL_EXAMPLE[country]})` : ""}`);
  }
  if (NEEDS_REGION.includes(country) && a.region.length < 2) errors.push("state / province is missing");
  return { address: a, errors };
}

export const missingHouseNumber = (address1, country) =>
  !NUMBER_OPTIONAL.includes(country) && !/\d/.test(address1);

// One block of text, the way it goes on a parcel.
export function formatAddress(name, a, country) {
  return [name, a.address1, a.address2, `${a.postalCode} ${a.city}`, a.region, country.toUpperCase()]
    .filter(Boolean)
    .join("\n");
}
