"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const assistant = require("../assistant.js");
const engine = require("../engine.js");

test("arbitrary days and a range route to the same numerical engine", () => {
  assert.deepEqual(assistant.parse("Request an average for Mon, Wed and Fri", "clinician").days, [0,2,4]);
  assert.deepEqual(assistant.parse("Avg Mon to Thu","clinician").days, [0,1,2,3]);
  assert.deepEqual(assistant.parse("Request Mon, Tue, Wed, Thu", "clinician").days, [0,1,2,3]);
  assert.equal(assistant.parse("Protect Wednesday","patient").day, 2);
});

test("unknown days and commands for the wrong role are rejected", () => {
  assert.equal(assistant.parse("Average Mon and Smarch", "clinician").type, "error");
  assert.equal(assistant.parse("Protect Tuesday", "clinician").type, "error");
  assert.equal(assistant.parse("Average Wednesday", "patient").type, "error");
  assert.equal(assistant.parse("Request Mon, Tue", "patient").type, "error");
});

test("an approved exact fraction is shown privately and a refused mean is withheld", () => {
  const session = engine.create();
  const full = assistant.reply(session.request([0,1,2,3,4,5,6]),6,0.5);
  assert.match(full,/451\/7 bpm \(about 64\.43 bpm\)/);
  assert.doesNotMatch(assistant.reply(session.request([0,1,2,3,4,5]),6,0.5),/385|64\.17/);
});

test("strict threshold equality is described as a refusal", () => {
  const session = engine.create();
  const limit = session.risk([0,1,2,3]);
  session.configure(6,limit);
  assert.match(assistant.reply(session.request([0,1,2,3]),6,limit),/at or above/);
});



test("only patient commands can select either supported guessing limit", () => {
  for (const [percent, limit] of [[50, 0.5], [60, 0.6]]) {
    const prompt = "Set my guessing limit to " + percent + "%";
    assert.deepEqual(assistant.parse(prompt, "patient"), {type:"limit", limit});
    assert.equal(assistant.parse(prompt, "clinician").type, "error");
  }
  for (const value of ["55%", "-50%", ".50%", "50.5%", "60", "50% and 60%", "50% and protect Sunday"]) {
    assert.equal(assistant.parse("Set my guessing limit to "+value, "patient").type, "error");
  }
});
