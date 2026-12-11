"use strict";

// Generate a fresh demonstration wallet in an empty directory. Signing keys live only in this process.
const {createHash, generateKeyPairSync, randomBytes, sign} = require("node:crypto");
const {mkdirSync, writeFileSync, readdirSync} = require("node:fs");
const path = require("node:path");
const {gcd, powMod, keyId} = require("./crypto.js");
const base = "https://caltr98.github.io/health-twin-demo/ssi";
const didPrefix = "did:web:caltr98.github.io:health-twin-demo:ssi:devices:";
const contexts = ["https://www.w3.org/ns/credentials/v2", base + "/context.jsonld"];
const names = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const readings = [62,64,61,70,63,65,66];
const destination = process.argv[2];
const json = value => JSON.stringify(value, null, 2) + "\n";
const fromJwk = value => BigInt("0x" + Buffer.from(value, "base64url").toString("hex"));
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");

function save(name, value) {
  const file = path.join(destination, name);
  mkdirSync(path.dirname(file), {recursive:true});
  writeFileSync(file, typeof value === "string" ? value : json(value), {flag:"wx"});
}

function inverse(a, modulus) {
  let r = a, nextR = modulus, t = 1n, nextT = 0n;
  while (nextR) {
    const q = r / nextR;
    [r, nextR] = [nextR, r % nextR];
    [t, nextT] = [nextT, t - q * nextT];
  }
  if (r !== 1n) throw new Error("Non-invertible Paillier parameter.");
  return (t % modulus + modulus) % modulus;
}

async function paillierKeys() {
  // OpenSSL's RSA generator supplies two independent primes and an exactly 2048-bit modulus.
  const {privateKey} = generateKeyPairSync("rsa", {modulusLength:2048});
  const jwk = privateKey.export({format:"jwk"}), n = fromJwk(jwk.n);
  const a = fromJwk(jwk.p) - 1n, b = fromJwk(jwk.q) - 1n, lambda = a / gcd(a,b) * b;
  const decimal = n.toString(), g = (n+1n).toString();
  return {publicKey:{type:"PaillierPublicKey", id:await keyId(decimal,g), n:decimal, g, bits:2048}, demoDecryptionKey:{lambda:lambda.toString(),mu:inverse(lambda,n).toString()}};
}

function encrypt(value, publicKey) {
  const n = BigInt(publicKey.n), modulus = n*n;
  let r;
  do { r = BigInt("0x" + randomBytes(256).toString("hex")); } while (r >= n || gcd(r,n) !== 1n);
  return ((1n + n*BigInt(value)) * powMod(r,n,modulus) % modulus).toString();
}

function makeWearable(slug, name, model) {
  const did = didPrefix + slug, url = base + "/devices/" + slug;
  const {privateKey, publicKey} = generateKeyPairSync("ec", {namedCurve:"P-256"});
  const jwk = publicKey.export({format:"jwk"}), kid = did + "#" + createHash("sha256").update(JSON.stringify({crv:jwk.crv,kty:jwk.kty,x:jwk.x,y:jwk.y})).digest("base64url");
  const vm = {id:kid, type:"JsonWebKey", controller:did, publicKeyJwk:jwk};
  const profile = {"@context":base+"/context.jsonld", id:url+"/profile.json", type:"WearableDeviceProfile", name, deviceType:slug === "watch" ? "wristwatch" : "wristband", manufacturer:"Synthetic Study Devices", model, sensor:"Optical heart-rate sensor", unit:"bpm", controller:did};
  const didDocument = {"@context":["https://www.w3.org/ns/did/v1","https://w3id.org/security/jwk/v1",{WearableProfileService:base+"/context.jsonld#WearableProfileService"}],id:did, verificationMethod:[vm], assertionMethod:[kid], service:[{id:did+"#device-profile",type:"WearableProfileService",serviceEndpoint:profile.id}]};
  save("devices/"+slug+"/did.json", didDocument);
  save("devices/"+slug+"/profile.json", profile);
  return {privateKey, issuer:{did, device:name, didDocument, profile, documentURL:url+"/did.json", profileURL:profile.id}};
}

function issue(day, device, publicKey) {
  const weekday = names[day], dayFile = weekday.toLowerCase()+".jwt";
  const {issuer} = device, ciphertext = encrypt(readings[day],publicKey);
  const subject = {type:"EncryptedHeartRateReading", id:base+"/subjects/synthetic-patient", dayIndex:day, weekday, unit:"bpm", paillierKey:publicKey.id, ciphertext};
  const vc = {"@context":contexts,id:base+"/readings/"+dayFile,type:["VerifiableCredential","EncryptedHeartRateCredential"],issuer:issuer.did,validFrom:`2025-01-${13 + day}T00:00:00Z`,credentialSchema:{id:base+"/reading.schema.json",type:"JsonSchema"},credentialSubject:subject};
  const header = {alg:"ES256", typ:"vc+jwt", cty:"vc", kid:issuer.didDocument.assertionMethod[0]};
  const input = encode(header)+"."+encode(vc);
  const signature = sign("sha256", Buffer.from(input), {key:device.privateKey, dsaEncoding:"ieee-p1363"});
  const jwt = input+"."+signature.toString("base64url");
  save("readings/"+dayFile,jwt);
  return jwt;
}

function context() {
  const ns = base+"/context.jsonld#";
  const terms = Object.fromEntries(["EncryptedHeartRateCredential","EncryptedHeartRateReading","WearableDeviceProfile","weekday","ciphertext","unit","sensor","model","deviceType","manufacturer","dayIndex"].map(term=>[term,ns+term]));
  return {"@context":{"@version":1.1,id:"@id",type:"@type",...terms,name:"https://schema.org/name",controller:{"@id":"https://w3id.org/security#controller","@type":"@id"},paillierKey:{"@id":ns+"paillierKey","@type":"@id"}}};
}

function schema() {
  const properties = {type:{const:"EncryptedHeartRateReading"},id:{const:base+"/subjects/synthetic-patient"},dayIndex:{type:"integer",minimum:0,maximum:6},weekday:{enum:names},unit:{const:"bpm"},paillierKey:{type:"string",format:"uri"},ciphertext:{type:"string",pattern:"^[1-9][0-9]*$",maxLength:1234}};
  const subject = {type:"object",properties,required:Object.keys(properties),additionalProperties:false};
  return {$schema:"https://json-schema.org/draft/2020-12/schema",$id:base+"/reading.schema.json",type:"object",required:["@context","id","type","issuer","validFrom","credentialSchema","credentialSubject"],properties:{"@context":{const:contexts},type:{const:["VerifiableCredential","EncryptedHeartRateCredential"]},credentialSubject:subject}};
}

async function main() {
  if (!destination) throw new Error("Usage: node ssi/generate.cjs <empty directory>");
  mkdirSync(destination,{recursive:true});
  if (readdirSync(destination).length) throw new Error("Choose an empty directory; existing credentials must be preserved.");
  const keys = await paillierKeys();
  const devices = [makeWearable("watch","Study Watch","SW-01"),makeWearable("band","Study Band","SB-02")];
  const credentials = names.map((_,day) => issue(day, devices[day<3?0:1], keys.publicKey));
  save("context.jsonld",context()); save("reading.schema.json",schema()); save("paillier-public.json",keys.publicKey);
  save("fixtures.js",'"use strict";\n\n// Public synthetic fixtures. Includes the demonstration Paillier decryption key.\nglobalThis.TwinFixtures = '+json({...keys,issuers:devices.map(({issuer})=>issuer),credentials}).trimEnd()+';\n');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
