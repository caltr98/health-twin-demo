"use strict";

(() => {
  const node = (tag, text) => {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    return item;
  };

  function group(label, ...children) {
    const item = node("details");
    item.className = "ssi-details";
    item.append(node("summary", label), ...children);
    return item;
  }

  function fields(pairs) {
    const list = node("dl");
    list.className = "ssi-fields";
    for (const [label, value] of pairs) list.append(node("dt", label), node("dd", value));
    return list;
  }

  function code(value) {
    return node("pre", typeof value === "string" ? value : JSON.stringify(value, null, 2));
  }

  function externalLink(label, url) {
    const link = node("a", label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", label + " (opens in a new tab)");
    return link;
  }

  function profile(issuer) {
    const item = issuer.profile;
    return fields([["Wearable", item.name], ["Device type", item.deviceType], ["Manufacturer", item.manufacturer],
      ["Model", item.model], ["Sensor", item.sensor], ["Unit", item.unit]]);
  }

  function origin(issuer) {
    const links = node("p");
    links.append(externalLink("Published DID document", issuer.documentURL), " · ",
      externalLink("Published wearable profile", issuer.profileURL));
    return links;
  }

  function didResult(issuer) {
    const panel = node("div");
    panel.append(node("p", "Resolved from the bundled DID document and wearable profile."), profile(issuer), origin(issuer));
    panel.append(group("Issuer verification key", code(issuer.didDocument.verificationMethod)));
    panel.append(group("DID document", code(issuer.didDocument)), group("Wearable profile", code(issuer.profile)));
    return panel;
  }

  function resolveButton(credential) {
    const button = node("button", "Resolve wearable DID");
    button.type = "button";
    button.className = "secondary";
    button.setAttribute("aria-controls", "ssi-resolved");
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", () => revealIssuer(button, credential.issuer));
    return button;
  }

  function revealIssuer(button, did) {
    const panel = document.getElementById("ssi-resolved");
    const opening = panel.hidden;
    if (opening) panel.replaceChildren(didResult(TwinSSI.resolveIssuer(did)));
    panel.hidden = !opening;
    button.setAttribute("aria-expanded", String(opening));
    button.textContent = opening ? "Hide wearable DID" : "Resolve wearable DID";
  }

  function claimParts(credential) {
    return [
      group("Signed VC payload (JSON)", code(credential.payload)),
      group("Original signed credential (JWT)", code(credential.jwt)),
      group("Paillier encrypted claim", fields([["Public key ID", credential.keyId]]), code(credential.ciphertext)),
      group("Paillier public key", code(TwinFixtures.publicKey))
    ];
  }

  function credentialPanel(credential) {
    const panel = node("section");
    panel.id = "ssi-credential";
    panel.setAttribute("aria-label", credential.weekday + " credential");
    const metadata = fields([["Issuer signature", "Verified · ES256"], ["Credential ID", credential.id], ["Issuer DID", credential.issuer]]);
    panel.append(node("h4", credential.weekday + " credential"), metadata, resolveButton(credential));
    const resolved = node("div");
    resolved.id = "ssi-resolved";
    resolved.hidden = true;
    panel.append(resolved, ...claimParts(credential));
    return panel;
  }

  function dayButton(credential, select) {
    const button = node("button", credential.weekday);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-controls", "ssi-credential");
    button.addEventListener("click", () => select(button, credential));
    return button;
  }

  function rowFor(credential, select) {
    const row = node("tr");
    const day = node("th");
    day.scope = "row";
    day.append(dayButton(credential, select));
    row.append(day, node("td", TwinEngine.readings[credential.day] + " bpm"), node("td", credential.device));
    return row;
  }

  function weekTable(credentials, select) {
    const table = node("table");
    table.setAttribute("aria-label", "Synthetic readings and their verified wearable credentials");
    const row = table.createTHead().insertRow();
    for (const label of ["Day", "Wallet reading", "Issuer"]) row.append(node("th", label));
    const body = table.createTBody();
    for (const credential of credentials) body.append(rowFor(credential, select));
    return table;
  }

  function selectCredential(view, button, credential) {
    for (const item of view.querySelectorAll("tbody button")) item.setAttribute("aria-pressed", String(item === button));
    view.querySelector("#ssi-credential").replaceWith(credentialPanel(credential));
  }

  function renderWallet(wallet) {
    const view = document.getElementById("ssi-wallet");
    const credentials = wallet.credentials;
    const table = weekTable(credentials, (button, credential) => selectCredential(view, button, credential));
    const note = node("p", "Each wearable signed its encrypted reading and day. The demo publishes the decryption key so anyone can reproduce the example offline with these synthetic readings.");
    table.querySelector("tbody button").setAttribute("aria-pressed", "true");
    view.replaceChildren(group("Wearable credentials (" + credentials.length + ")", note, table, credentialPanel(credentials[0])));
  }

  function clearWallet() {
    document.getElementById("ssi-wallet").replaceChildren();
  }

  function receiptInfo(receipt) {
    const mean = receipt.sum + "/" + receipt.count + " bpm";
    return fields([["Verified inputs", receipt.count], ["Decrypted sum", receipt.sum + " bpm"], ["Exact average", mean],
      ["Paillier public key ID", receipt.keyId]]);
  }

  function renderReceipt(receipt) {
    const view = document.getElementById("ssi-receipt");
    view.replaceChildren();
    if (!receipt) return;
    const note = node("p", "Wearable signatures authenticate the inputs. The twin combined their ciphertexts and decrypted the sum. An independently verifiable signature on the aggregate is planned.");
    const detail = group("Encrypted aggregate receipt", note, receiptInfo(receipt));
    if (receipt.count > 1) detail.append(group("Combined Paillier ciphertext", code(receipt.ciphertext)));
    view.append(detail);
  }

  globalThis.TwinSSIView = Object.freeze({renderWallet, clearWallet, renderReceipt});
})();
