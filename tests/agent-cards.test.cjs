"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const agents = require("../ssi/agent-cards.js");
const patient = require("../ssi/agents/patient/agent-card.json");
const clinician = require("../ssi/agents/clinician/agent-card.json");

test("offline and published Agent Cards agree on role, A2A version and declared local skills", () => {
  for (const [role, json] of Object.entries({patient, clinician})) {
    assert.deepEqual(agents.card(role), json);
    assert.deepEqual(json.supportedInterfaces, [{url: "health-twin://agents/"+role, protocolBinding: "HealthTwinBrowser", protocolVersion: "1.0"}]);
    assert.equal(new Set(json.skills.map(skill => skill.id)).size, json.skills.length);
    for (const skill of json.skills) {
      for (const prompt of skill.examples) {
        const reply = agents.send(role, prompt, parsed => parsed.type);
        assert.notEqual(reply.message.parts[0].text, "error");
      }
    }
  }
});

test("local SendMessage routes the user text by address and returns the handler’s actual reply", () => {
  const request = {message: {messageId: "test-message-1", role: "ROLE_USER", parts: [{text: "Protect Wednesday"}]}};
  const answer = agents.dispatch(patient.supportedInterfaces[0].url, request, parsed => {
    assert.deepEqual(parsed, {type: "protect", day: 2});
    return "Protecting Wednesday.";
  });
  assert.equal(answer.message.role, "ROLE_AGENT");
  assert.notEqual(answer.message.messageId, request.message.messageId);
  assert.deepEqual(answer.message.parts, [{text: "Protecting Wednesday."}]);
  assert.equal(agents.dispatch(clinician.supportedInterfaces[0].url, request, parsed => parsed.type).message.parts[0].text, "error");
});

test("the browser binding rejects unknown addresses and payload types before dispatch", () => {
  const endpoint = clinician.supportedInterfaces[0].url;
  const message = {role: "ROLE_USER", messageId: "test-message-2", parts: [{text: "Why?"}]};
  const never = () => assert.fail("Unsupported input reached the local handler");
  assert.throws(() => agents.dispatch("health-twin://agents/unknown", {message}, never), TypeError);
  for (const changes of [{role: "ROLE_AGENT"}, {messageId: ""}, {parts: [{text: "Why?", raw: "AQ=="}]}, {taskId: "unsupported"}]) {
    assert.throws(() => agents.dispatch(endpoint, {message: {...message, ...changes}}, never), TypeError);
  }
});
