"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const test = require("node:test");
const engine = require("../engine.js");

const week = [0, 1, 2, 3, 4, 5, 6];
const six = week.slice(0, 6);
const five = week.slice(0, 5);
const four = week.slice(0, 4);

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-11, `expected ${expected}, received ${actual}`);
}

function openWeek() {
  const session = engine.create();
  session.request(week);
  return session;
}

test("the classic browser script exposes the same API as the Node module", () => {
  const browser = {};
  runInNewContext(readFileSync(require.resolve("../engine.js"), "utf8"), browser);
  assert.equal(browser.TwinEngine.days.join(), engine.days.join());
  close(browser.TwinEngine.create().currentRisk(), 0.3829249225480261);
});

test("synthetic weekly sum is 451; variance drops from 16 to 16 × 6/7", () => {
  const session = engine.create();
  close(session.currentRisk(), 0.3829249225480261);
  const result = session.request(week);
  assert.equal(result.sum, 451);
  assert.equal(result.average, 451 / 7);
  close(result.risk, 0.4108455345499417);
});

test("after a weekly average, the six-day average reconstructs Sunday exactly", () => {
  const session = openWeek();
  const result = session.request(six);
  assert.equal(result.risk, 1);
  assert.equal(result.approved, false);
  assert.equal(Object.hasOwn(result, "sum"), false);
  assert.equal(Object.hasOwn(result, "average"), false);
});

test("the formula preview uses all approved releases without disclosing or recording an answer", () => {
  const session = openWeek();
  close(session.preview(week).deviation, 4 * Math.sqrt(6 / 7));
  assert.deepEqual(session.preview(six), {deviation: 0, risk: 1});
  close(session.preview(four).risk, session.request(four).risk);
  assert.deepEqual(session.ledger.map(event => event.days), [week, four]);
});

test("the strict 50% policy refuses five days and proposes four", () => {
  const session = openWeek();
  close(session.risk(five), 0.5204998778130464);
  assert.deepEqual(session.request(six).alternative, four);
  close(session.request(four).risk, 0.45970862539257995);
  assert.equal(session.request(four).average, 257 / 4);
});

test("the 60% policy offers five days for the same refused six-day request", () => {
  const session = openWeek();
  session.configure(6, 0.6);
  assert.deepEqual(session.request(six).alternative, five);
  assert.equal(session.request(five).average, 320 / 5);
});

test("a refusal and an unaccepted proposal add no information to release history", () => {
  const session = openWeek();
  session.request(six);
  session.request(five);
  close(session.currentRisk(), 0.4108455345499417);
  assert.equal(session.ledger.length, 3);
});

function openNonconsecutivePairs() {
  const session = engine.create();
  session.configure(6, 0.6);
  assert.equal(session.request([0, 2]).approved, true);
  assert.equal(session.request([4, 6]).approved, true);
  return session;
}

test("duplicated and linearly implied nonconsecutive requests cost no additional risk", () => {
  const session = openNonconsecutivePairs();
  const earlierRisk = session.currentRisk();
  close(session.risk([0, 2, 4, 6]), earlierRisk);
  close(session.risk([6, 4]), earlierRisk);
});

test("combining noncontiguous overlapping releases can expose Wednesday exactly", () => {
  const session = engine.create();
  session.configure(2, 0.6);
  assert.equal(session.request([0, 2, 4]).approved, true);
  assert.equal(session.request([4, 0]).risk, 1);
  assert.equal(session.request([4, 0]).approved, false);
});

test("changing the protected day retains earlier releases, even after an exact disclosure", () => {
  const session = engine.create();
  assert.equal(session.request([0]).approved, true);
  session.configure(0, 0.6);
  assert.equal(session.currentRisk(), 1);
  assert.deepEqual(session.request([1]), { approved: false, days: [1], risk: 1, alternative: null });
});

test("the threshold is strict at equality; a repeated protected-day answer still fails", () => {
  const session = engine.create();
  session.configure(6, session.risk(week));
  assert.equal(session.request(week).approved, false);
  session.configure(6, 1);
  assert.equal(session.request([6]).approved, false);
});

test("the simulated ledger contains only event IDs, requested days and decisions", () => {
  const session = openWeek();
  session.request(six);
  assert.deepEqual(session.ledger, [{ id: 1, days: week, approved: true }, { id: 2, days: six, approved: false }]);
  session.ledger.pop();
  assert.equal(session.ledger.length, 2);
});

test("a broken selection cannot create a disclosure or ledger entry", () => {
  const session = engine.create();
  for (const bad of [[], Array(1), [0, 0], ["Tue"], [7], [-1], [1.5], null]) assert.throws(() => session.request(bad));
  assert.deepEqual(session.ledger, []);
});

test("a refusal never calls the aggregate provider and a failed decryption records no release", () => {
  const session = engine.create();
  const prior = session.currentRisk();
  assert.throws(() => session.request(week, () => { throw new Error("unavailable"); }), /unavailable/);
  assert.deepEqual(session.ledger, []);
  close(session.currentRisk(), prior);
  assert.equal(session.request(week, () => 451).sum, 451);
  const refused = session.request(six, () => assert.fail("refusals must skip decryption"));
  assert.equal(refused.approved, false);
  assert.equal("sum" in refused, false);
  assert.equal(session.ledger.length, 2);
});
