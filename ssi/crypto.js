"use strict";

(() => {
  const base = "https://caltr98.github.io/health-twin-demo/ssi";
  const didPrefix = "did:web:caltr98.github.io:health-twin-demo:ssi:devices:";
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const contexts = ["https://www.w3.org/ns/credentials/v2", base + "/context.jsonld"];
  const walletKeys = new WeakMap();
  const encoder = new TextEncoder();
  const fixture = () => globalThis.TwinFixtures;

  function requireValue(condition, message) {
    if (!condition) throw new Error(message);
  }

  function freezeTree(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.values(value).forEach(freezeTree);
      Object.freeze(value);
    }
    return value;
  }

  function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function powMod(baseValue, exponent, modulus) {
    let result = 1n, x = baseValue % modulus;
    for (let e = exponent; e > 0n; e >>= 1n) {
      if (e & 1n) result = result * x % modulus;
      x = x * x % modulus;
    }
    return result;
  }

  function fromBase64Url(value) {
    requireValue(/^[A-Za-z0-9_-]+$/.test(value), "Invalid JWT encoding.");
    const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    requireValue(btoa(raw).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_") === value, "Invalid JWT encoding.");
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }

  function parsePart(raw) {
    return JSON.parse(new TextDecoder("utf-8", {fatal:true}).decode(fromBase64Url(raw)));
  }

  function resolveIssuer(did) {
    const issuer = fixture().issuers.find(row => row.did === did);
    requireValue(issuer && [didPrefix + "watch", didPrefix + "band"].includes(did), "Unrecognized wearable issuer.");
    return freezeTree(issuer);
  }

  function verificationJwk(issuer, header) {
    const doc = issuer.didDocument;
    const vm = doc.verificationMethod.find(method => method.id === header.kid);
    requireValue(doc.id === issuer.did && doc.assertionMethod.includes(header.kid), "Key is not authorized for issuer assertions.");
    requireValue(vm?.id.startsWith(doc.id + "#") && vm.controller === doc.id && vm.type === "JsonWebKey", "Invalid verification method.");
    requireValue(vm.publicKeyJwk?.kty === "EC" && vm.publicKeyJwk.crv === "P-256" && !("d" in vm.publicKeyJwk), "Invalid issuer public key.");
    return vm.publicKeyJwk;
  }

  async function checkSignature(parts, header, issuer) {
    requireValue(header.alg === "ES256" && header.typ === "vc+jwt" && !header.crit, "Unsupported VC-JWT header.");
    const key = await crypto.subtle.importKey("jwk", verificationJwk(issuer, header), {name:"ECDSA", namedCurve:"P-256"}, false, ["verify"]);
    const signature = fromBase64Url(parts[2]);
    requireValue(signature.length === 64, "Invalid signature length.");
    requireValue(await crypto.subtle.verify({name:"ECDSA", hash:"SHA-256"}, key, signature, encoder.encode(parts.slice(0, 2).join("."))), "Wearable signature failed.");
  }

  function checkEnvelope(vc, day, issuer) {
    requireValue(JSON.stringify(vc["@context"]) === JSON.stringify(contexts), "Unexpected credential context.");
    requireValue(JSON.stringify(vc.type) === JSON.stringify(["VerifiableCredential", "EncryptedHeartRateCredential"]), "Unexpected credential type.");
    requireValue(vc.id === base + "/readings/" + weekdays[day].toLowerCase() + ".jwt" && vc.issuer === issuer.did, "Credential issuer or day mismatch.");
    requireValue(vc.credentialSchema?.id === base + "/reading.schema.json" && vc.credentialSchema.type === "JsonSchema", "Unexpected credential schema.");
    requireValue(Number.isFinite(Date.parse(vc.validFrom)) && Date.parse(vc.validFrom) <= Date.now(), "Credential is not yet valid.");
  }

  function unsignedDecimal(text, maxLength) {
    requireValue(typeof text === "string" && text.length <= maxLength && /^[1-9][0-9]*$/.test(text), "Invalid cryptographic integer.");
    return BigInt(text);
  }

  function checkSubject(subject, day, key) {
    requireValue(Object.keys(subject).sort().join() === "ciphertext,dayIndex,id,paillierKey,type,unit,weekday", "Unexpected reading fields.");
    requireValue(subject.type === "EncryptedHeartRateReading" && subject.id === base + "/subjects/synthetic-patient", "Unexpected credential subject.");
    requireValue(subject.dayIndex === day && subject.weekday === weekdays[day] && subject.unit === "bpm", "Invalid day or unit.");
    requireValue(subject.paillierKey === key.id, "Credential belongs to another encryption key.");
    const c = unsignedDecimal(subject.ciphertext, key.nSquared.toString().length);
    requireValue(c < key.nSquared && gcd(c, key.n) === 1n, "Invalid Paillier ciphertext.");
  }

  function descriptor(payload, jwt, issuer) {
    const {dayIndex:day, weekday, unit, paillierKey:keyId, ciphertext} = payload.credentialSubject;
    return {day, weekday, issuer:issuer.did, device:issuer.device, unit, keyId, ciphertext, jwt, id:payload.id, payload};
  }

  async function verifyCredential(jwt, day, key) {
    const parts = jwt.split(".");
    requireValue(parts.length === 3, "Invalid compact VC-JWT.");
    const issuer = resolveIssuer(didPrefix + (day < 3 ? "watch" : "band")), payload = parsePart(parts[1]);
    await checkSignature(parts, parsePart(parts[0]), issuer);
    checkEnvelope(payload, day, issuer);
    checkSubject(payload.credentialSubject, day, key);
    return descriptor(payload, jwt, issuer);
  }

  async function keyId(n, g) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(n + ":" + g)));
    return base + "/paillier-public.json#sha256-" + Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  }

  async function readKey() {
    const {id, bits, n:decimal, g} = fixture().publicKey, n = unsignedDecimal(decimal, 617);
    requireValue(bits === 2048 && n.toString(2).length === bits && n % 2n === 1n && g === (n+1n).toString(), "Invalid Paillier public key.");
    requireValue(id === await keyId(decimal, g), "Paillier key fingerprint mismatch.");
    const {lambda, mu} = fixture().demoDecryptionKey;
    const key = {id, n, nSquared:n*n, lambda:unsignedDecimal(lambda,617), mu:unsignedDecimal(mu,617)};
    requireValue(key.lambda * key.mu % n === 1n, "Invalid demo decryption key.");
    return key;
  }

  async function verifyWallet(tokens = fixture().credentials) {
    requireValue(globalThis.crypto?.subtle, "Credential verification requires Web Crypto.");
    requireValue(Array.isArray(tokens) && tokens.length === 7, "Seven dated credentials are required.");
    const key = await readKey();
    const credentials = await Promise.all(Array.from(tokens, (jwt, day) => verifyCredential(jwt, day, key)));
    const wallet = freezeTree({credentials, issuers:[resolveIssuer(didPrefix+"watch"),resolveIssuer(didPrefix+"band")], keyId:key.id});
    walletKeys.set(wallet, key);
    return wallet;
  }

  function checkWindow(indices) {
    requireValue(Array.isArray(indices) && indices.length > 0, "Select at least one day.");
    requireValue(Array.from(indices).every(i => Number.isInteger(i) && i >= 0 && i < 7) && (new Set(indices)).size === indices.length, "Invalid day selection.");
  }

  function decryptTotal(product, key) {
    const power = powMod(product, key.lambda, key.nSquared) - 1n;
    requireValue(power % key.n === 0n, "Paillier aggregate could not be decrypted.");
    const sum = (power / key.n) * key.mu % key.n;
    requireValue(sum <= BigInt(Number.MAX_SAFE_INTEGER), "Aggregate is outside the supported numeric range.");
    return Number(sum);
  }

  function aggregate(wallet, indices) {
    const key = walletKeys.get(wallet);
    requireValue(key, "Verify all seven credentials before aggregating.");
    checkWindow(indices);
    const ciphertext = indices.reduce((product, i) => product * BigInt(wallet.credentials[i].ciphertext) % key.nSquared, 1n);
    return {sum:decryptTotal(ciphertext, key), count:indices.length, ciphertext:ciphertext.toString(), keyId:key.id};
  }

  globalThis.TwinSSI = Object.freeze({verifyWallet, resolveIssuer, aggregate});
  if (typeof module !== "undefined" && module.exports) module.exports = {...globalThis.TwinSSI, gcd, powMod, keyId};
})();
