// Shared order-page script. Prices come from /api/releases (the D1 "releases" table).
//
// In a page:
//   <span data-price="lkde8">25€</span>        -> filled with the current price
//   <form id="formElem" data-release="lkde8">   -> one item
//   or, for sizes/formats, put data-release on each checkbox/radio inside the form:
//   <input type="checkbox" id="smallSelector" data-release="pcdtsmall">
//   <script src="/js/order.js"></script>        -> at the end of the page
// There is no stock check: to close a release, comment out its form and show "sold out" in the page.
(function () {
  const form = document.getElementById("formElem");
  const submit = document.getElementById("submit");
  const variants = form ? [...form.querySelectorAll("input[data-release]")] : [];
  const addressRules = import("/js/address.js?v=20261229g"); // shared with the server

  // Swap the single "Mailing Address" box for separate fields that can be checked.
  const oldBox = document.getElementById("mailingAddress");
  if (form && oldBox) {
    const field = (id, label, hint = "") =>
      `<label for="${id}">${label}</label>${hint ? ` <small>${hint}</small>` : ""}<br>` +
      `<textarea rows="1" cols="40" id="${id}" autocomplete="${autocomplete[id]}"></textarea><br>`;
    const autocomplete = { address1: "address-line1", address2: "address-line2", postalCode: "postal-code", city: "address-level2", region: "address-level1" };
    const box = document.createElement("div");
    box.id = "addressFields";
    box.innerHTML =
      field("address1", "Street and house number:") +
      field("address2", "Apartment, floor, c/o:", "(optional)") +
      field("postalCode", "Postal code:") +
      field("city", "City:") +
      `<div id="regionRow" style="display:none">${field("region", "State / province:")}</div>`;
    const oldLabel = form.querySelector('label[for="mailingAddress"]');
    if (oldLabel) {
      if (oldLabel.nextElementSibling?.tagName === "BR") oldLabel.nextElementSibling.remove();
      oldLabel.remove();
    }
    oldBox.replaceWith(box);
    const country = document.getElementById("country");
    const showRegion = () =>
      addressRules.then((r) => {
        document.getElementById("regionRow").style.display = r.NEEDS_REGION.includes(country.value) ? "" : "none";
        const ex = r.POSTAL_EXAMPLE[country.value];
        document.getElementById("postalCode").placeholder = ex ? "e.g. " + ex : "";
      });
    country?.addEventListener("change", showRegion);
  }

  const value = (id) => (document.getElementById(id)?.value || "").trim();
  let releases = {};

  // Fill the country list with every country DHL ships to (js/shipping.js), and show the
  // shipping cost for the chosen country under the list.
  const countrySelect = document.getElementById("country");
  const shippingRules = import("/js/shipping.js?v=20261229g");
  let shippingNote = null;
  if (form && countrySelect) {
    shippingNote = document.createElement("p");
    shippingNote.id = "shippingNote";
    countrySelect.after(shippingNote);
    shippingRules.then(({ COUNTRIES }) => {
      const names = new Intl.DisplayNames(["en"], { type: "region" });
      const name = (code) => { try { return names.of(code.toUpperCase()); } catch { return code.toUpperCase(); } };
      const chosen = countrySelect.value;
      countrySelect.innerHTML =
        '<option value=""> -- Select One </option>' +
        COUNTRIES.map((c) => [c, name(c)])
          .sort((a, b) => a[1].localeCompare(b[1], "en"))
          .map(([c, n]) => `<option value="${c}">${n}</option>`)
          .join("");
      countrySelect.value = chosen;
    });
  }
  const selectedKey = () =>
    variants.length ? (variants.find((v) => v.checked) || variants[0]).dataset.release : form?.dataset.release;
  function updateShippingNote() {
    if (!shippingNote) return;
    const release = releases[selectedKey()];
    if (!countrySelect.value || !release) return (shippingNote.textContent = "");
    shippingRules.then(({ shippingPrice, carrier }) => {
      const shipping = shippingPrice(release.type, countrySelect.value);
      shippingNote.textContent =
        shipping === undefined ? "" : `Shipping with ${carrier(countrySelect.value)}: ${shipping}€ · Total: ${release.price + shipping}€${release.minimum ? " minimum" : ""}`;
    });
  }
  countrySelect?.addEventListener("change", updateShippingNote);
  variants.forEach((v) => v.addEventListener("change", updateShippingNote));

  fetch("/api/releases")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      releases = data;
      document.querySelectorAll("[data-price]").forEach((el) => {
        const r = data[el.dataset.price];
        if (r) el.textContent = `${r.price}€`;
      });
      updateShippingNote();
    })
    .catch((err) => console.error("could not load releases", err)); // page keeps its fallback text

  if (!form || !submit) return;

  const sizeBoxes = [...form.querySelectorAll("input.sizeOption")];
  for (const box of sizeBoxes) {
    box.addEventListener("change", () => {
      if (box.checked) for (const other of sizeBoxes) if (other !== box) other.checked = false;
    });
  }

  submit.onclick = async () => {
    let key = form.dataset.release;
    let size;
    if (sizeBoxes.length) {
      const picked = sizeBoxes.filter((b) => b.checked);
      if (picked.length !== 1) return alert("please choose a size");
      size = picked[0].value;
    }
    if (variants.length) {
      const chosen = variants.filter((v) => v.checked);
      if (chosen.length !== 1) return alert("please choose one option");
      key = chosen[0].dataset.release;
    }

    const order = {
      key,
      firstName: value("firstName"),
      lastName: value("lastName"),
      email: value("email"),
      address: {
        address1: value("address1"),
        address2: value("address2"),
        postalCode: value("postalCode"),
        city: value("city"),
        region: value("region"),
      },
      country: value("country"),
      mailingList: !!document.getElementById("mailingList")?.checked,
      size,
    };
    if (!order.firstName || !order.lastName || !order.email || !order.country) {
      return alert("you forgot something");
    }
    try {
      const rules = await addressRules;
      const { errors } = rules.checkAddress(order.address, order.country);
      if (errors.length) return alert("please check your address:\n\n- " + errors.join("\n- "));
      if (rules.missingHouseNumber(order.address.address1, order.country) &&
          !confirm("Your street address has no house number. Send the order anyway?")) return;
    } catch (err) {
      console.error("address rules did not load", err); // the server still checks
    }
    const d = new Date();
    order.date = `Ordered On: ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${d.getHours()}:${d.getMinutes()}:${d.getSeconds()}`;

    submit.disabled = true; // no double orders from double clicks
    try {
      const res = await fetch("/api/orders", { method: "POST", body: JSON.stringify(order) });
      if (res.status === 200) return (window.location = "orderComplete.html");
      const msg = await res.json().catch(() => "");
      if (msg && msg.errors) alert("please fix the following:\n\n- " + msg.errors.join("\n- "));
      else alert(`something went wrong${msg ? ": " + msg : ""}, please try again`);
    } catch {
      alert("network error, please try again");
    }
    submit.disabled = false;
  };
})();
