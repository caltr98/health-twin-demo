"use strict";

const assert = require("node:assert/strict");
const {generateKeyPairSync, sign, webcrypto} = require("node:crypto");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {runInNewContext} = require("node:vm");
const test = require("node:test");
const ssiDir = path.resolve(__dirname, "../ssi");
const read = file => readFileSync(path.join(ssiDir,file),"utf8");
const cryptoScript = read("crypto.js");
const fixturesScript = read("fixtures.js");
const week = [0,1,2,3,4,5,6];
const expected = [62,64,61,70,63,65,66];

function fresh() {
  const context = {crypto:webcrypto, TextEncoder, TextDecoder, btoa, atob};
  runInNewContext(fixturesScript,context);
  runInNewContext(cryptoScript,context);
  return {api:context.TwinSSI, fixture:context.TwinFixtures};
}

function readSegment(token,index) {
  return JSON.parse(Buffer.from(token.split(".")[index],"base64url").toString("utf8"));
}

function editPart(token,index,edit) {
  const parts = token.split("."), value = readSegment(token,index);
  edit(value);
  parts[index] = Buffer.from(JSON.stringify(value)).toString("base64url");
  return parts.join(".");
}

function signWithForTest(input, privateKey) {
  const signingInput = input.split(".").slice(0,2).join(".");
  const signature = sign("sha256",Buffer.from(signingInput),{key:privateKey,dsaEncoding:"ieee-p1363"});
  return signingInput+"."+signature.toString("base64url");
}

function alternateWatchKeys(fixture) {
  const {publicKey, privateKey} = generateKeyPairSync("ec",{namedCurve:"P-256"});
  fixture.issuers[0].didDocument.verificationMethod[0].publicKeyJwk = publicKey.export({format:"jwk"});
  for (const i of [0,1,2]) fixture.credentials[i] = signWithForTest(fixture.credentials[i],privateKey);
  return privateKey;
}

test("resolves both did:web documents from the same fixtures as their published paths", () => {
  const {api,fixture} = fresh();
  for (const [i,slug] of ["watch","band"].entries()) {
    const issuer = api.resolveIssuer(fixture.issuers[i].did);
    assert.equal("https://"+issuer.did.slice(8).split(":").join("/")+"/did.json",issuer.documentURL);
    assert.deepEqual(JSON.parse(JSON.stringify(issuer.didDocument)),JSON.parse(read("devices/"+slug+"/did.json")));
    assert.deepEqual(JSON.parse(JSON.stringify(issuer.profile)),JSON.parse(read("devices/"+slug+"/profile.json")));
    assert.equal(issuer.didDocument.service[0].serviceEndpoint,issuer.profile.id);
    assert.equal(issuer.profile.controller,issuer.did);
    assert.ok(!("d" in issuer.didDocument.verificationMethod[0].publicKeyJwk));
  }
  assert.throws(()=>api.resolveIssuer("did:web:example.com"),/issuer/);
});

test("verifies the seven opaque signed ciphertexts before decrypting selected products", async () => {
  const {api,fixture} = fresh(), wallet = await api.verifyWallet();
  assert.equal(wallet.credentials.length,7);
  assert.equal(new Set(wallet.credentials.map(vc=>vc.ciphertext)).size,7);
  const modulusSquared = BigInt(fixture.publicKey.n)**2n;
  for (const i of week) {
    const vc = wallet.credentials[i];
    assert.equal(vc.jwt,read("readings/"+vc.weekday.toLowerCase()+".jwt"));
    assert.equal(vc.issuer,fixture.issuers[i < 3 ? 0 : 1].did);
    assert.equal(api.aggregate(wallet,[i]).sum,expected[i]);
  }
  for (const days of [week,[0,2,4],[6,0],[1,2,3,4],[3,4,5,6]]) {
    const aggregate = api.aggregate(wallet,days);
    const product = days.reduce((c,i) => c * BigInt(wallet.credentials[i].ciphertext) % modulusSquared, 1n);
    assert.equal(BigInt(aggregate.ciphertext),product);
    assert.equal(aggregate.sum,days.reduce((a,i)=>a+expected[i],0));
    assert.equal(aggregate.count,days.length);
  }
  assert.ok(Object.isFrozen(wallet.credentials[0].payload.credentialSubject));
  assert.throws(()=>api.aggregate({...wallet},week),/Verify all seven/);
  for (const days of [[],[1,1],[7],[-1],[3.3],Array(1)]) assert.throws(()=>api.aggregate(wallet,days));
});

test("fails the whole wallet on signature corruption, missing credentials or day reordering", async () => {
  const {api,fixture} = fresh(), original = [...fixture.credentials];
  const altered = [...original]; altered[6] = editPart(altered[6],1,vc=>{ vc.credentialSubject.ciphertext="1"; });
  await assert.rejects(api.verifyWallet(altered),/signature failed/);
  await assert.rejects(api.verifyWallet(original.slice(1)),/Seven/);
  [original[0],original[1]] = [original[1],original[0]];
  await assert.rejects(api.verifyWallet(original),/day mismatch/);
});

test("rejects a DID key outside assertionMethod and a modified Paillier fingerprint", async () => {
  const {api,fixture} = fresh();
  fixture.issuers[0].didDocument.assertionMethod = [];
  await assert.rejects(api.verifyWallet(),/not authorized/);
  const second = fresh();
  second.fixture.publicKey.id = "https://example.test/other-key";
  await assert.rejects(second.api.verifyWallet(),/fingerprint mismatch/);
});

test("valid signatures alone cannot authorize invalid days, issuers, schema, keys or ciphertexts", async () => {
  const edits = [
    vc=>{vc.issuer="did:web:unknown.example";}, vc=>{vc.credentialSchema.id="https://example.test/other";},
    vc=>{vc.credentialSubject.dayIndex=1;}, vc=>{vc.credentialSubject.unit="unknown";},
    vc=>{vc.credentialSubject.paillierKey="other";}, vc=>{vc.credentialSubject.ciphertext="0";},
    vc=>{vc.credentialSubject.value=62;}, vc=>{vc["@context"].push("https://example.test/other");}
  ];
  for (const edit of edits) {
    const {api,fixture} = fresh(), key = alternateWatchKeys(fixture);
    fixture.credentials[0] = signWithForTest(editPart(fixture.credentials[0],1,edit),key);
    await assert.rejects(api.verifyWallet());
  }
});
