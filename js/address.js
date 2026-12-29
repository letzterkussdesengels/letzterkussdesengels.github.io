// Address rules shared by the order pages (js/order.js) and the Worker (src/worker.js),
// so the browser and the server always check the same thing.

// Postal code format per country (ISO 3166 codes, lower case). Countries not listed here
// get a looser check: the postal code is optional, but must look like one if given.
export const POSTAL = {
  at: /^\d{4}$/, be: /^\d{4}$/, bg: /^\d{4}$/, ch: /^\d{4}$/, cy: /^\d{4}$/,
  cz: /^\d{3} ?\d{2}$/, de: /^\d{5}$/, dk: /^\d{4}$/, ee: /^\d{5}$/, gr: /^\d{3} ?\d{2}$/,
  es: /^\d{5}$/, fi: /^\d{5}$/, fr: /^\d{5}$/, hr: /^\d{5}$/, hu: /^\d{4}$/,
  ie: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i, // Eircode, e.g. D02 X285
  is: /^\d{3}$/, it: /^\d{5}$/, li: /^94\d{2}$/, lt: /^(LT-?)?\d{5}$/i, lu: /^(L-?)?\d{4}$/i,
  lv: /^(LV-?)?\d{4}$/i, mt: /^[A-Z]{3} ?\d{4}$/i, nl: /^\d{4} ?[A-Z]{2}$/i, no: /^\d{4}$/,
  pl: /^\d{2}-?\d{3}$/, pt: /^\d{4}-?\d{3}$/, ro: /^\d{6}$/, ru: /^\d{6}$/, se: /^\d{3} ?\d{2}$/,
  si: /^\d{4}$/, sk: /^\d{3} ?\d{2}$/, tr: /^\d{5}$/,
  gb: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i, // e.g. SW1A 1AA
  au: /^\d{4}$/, nz: /^\d{4}$/, jp: /^\d{3}-?\d{4}$/, kr: /^\d{5}$/, cn: /^\d{6}$/, in: /^\d{6}$/,
  br: /^\d{5}-?\d{3}$/, ar: /^([A-Z]\d{4}[A-Z]{3}|\d{4})$/i, cl: /^\d{7}$/, ua: /^\d{5}$/, rs: /^\d{5}$/,
  ba: /^\d{5}$/, me: /^\d{5}$/, mk: /^\d{4}$/, al: /^\d{4}$/, md: /^(MD-?)?\d{4}$/i, by: /^\d{6}$/,
  il: /^\d{7}$/, za: /^\d{4}$/, sg: /^\d{6}$/, tw: /^\d{3}(\d{2,3})?$/, th: /^\d{5}$/, my: /^\d{5}$/,
  id: /^\d{5}$/, ph: /^\d{4}$/, vn: /^\d{6}$/, fo: /^\d{3}$/, gl: /^39\d{2}$/, ad: /^AD\d{3}$/i,
  sm: /^4789\d$/, mc: /^980\d{2}$/, va: /^00120$/, ax: /^(AX-?)?22\d{3}$/i, gg: /^GY\d[\dA-Z]? ?\d[A-Z]{2}$/i,
  je: /^JE\d[\dA-Z]? ?\d[A-Z]{2}$/i, im: /^IM\d[\dA-Z]? ?\d[A-Z]{2}$/i, gi: /^GX11 ?1AA$/i,
  us: /^\d{5}(-\d{4})?$/, ca: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i, mx: /^\d{5}$/,
};

export const POSTAL_EXAMPLE = {
  cz: "110 00", gr: "105 52", ie: "D02 X285", lt: "LT-01100", lu: "L-1234", lv: "LV-1050",
  mt: "VLT 1117", nl: "1012 AB", pl: "00-950", pt: "1100-148", se: "113 51", sk: "811 01",
  gb: "SW1A 1AA", au: "2000", jp: "100-0001", br: "01310-100", us: "10001", ca: "K1A 0B1", li: "9490", is: "101", ro: "010011", ru: "101000",
};

// Countries where the state/province is part of the address.
export const NEEDS_REGION = ["us", "ca", "mx", "au", "br", "in"];

// Countries where a street without a house number is normal (house names, rural addresses).
export const NUMBER_OPTIONAL = ["ie", "gb", "mt", "gg", "je", "im", "gi", "ae", "qa", "hk", "jp"];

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
  if (!country) errors.push("please choose your country");
  if (a.address1.length < 4 || !/\p{L}/u.test(a.address1)) errors.push("street address is missing or too short");
  if (a.city.length < 2 || !/\p{L}/u.test(a.city)) errors.push("city is missing");
  if (!a.postalCode) {
    if (rule) errors.push("postal code is missing");
  } else if (rule ? !rule.test(a.postalCode) : !/^[A-Z0-9][A-Z0-9 -]{1,9}$/i.test(a.postalCode)) {
    errors.push(`postal code "${a.postalCode}" doesn't look right${POSTAL_EXAMPLE[country] ? ` (example: ${POSTAL_EXAMPLE[country]})` : ""}`);
  }
  if (NEEDS_REGION.includes(country) && a.region.length < 2) errors.push("state / province is missing");
  return { address: a, errors };
}

export const missingHouseNumber = (address1, country) =>
  !NUMBER_OPTIONAL.includes(country) && !/\d/.test(address1);

// One block of text, the way it goes on a parcel.
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
export const countryName = (code) => {
  try {
    return regionNames.of(code.toUpperCase()) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
};

export function formatAddress(name, a, country) {
  return [name, a.address1, a.address2, `${a.postalCode} ${a.city}`, a.region, countryName(country).toUpperCase()]
    .filter(Boolean)
    .join("\n");
}
