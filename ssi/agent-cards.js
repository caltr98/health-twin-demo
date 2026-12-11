"use strict";

(function (root) {
  const assistant = typeof module === "object" && module.exports ? require("../assistant.js") : root.TwinAssistant;
  const roles = ["patient", "clinician"];
  const binding = "HealthTwinBrowser";
  const explain = {
    id: "explain-decision", name: "Explain the last decision",
    description: "Explain an approval or refusal using the policy in force for that request.",
    tags: ["privacy"], examples: ["Why?"]
  };
  const profiles = {
    patient: {
      name: "Patient’s assistant", description: "Local scripted assistant for the person holding the readings.",
      skills: [{
        id: "protect-day", name: "Protect a day",
        description: "Set the weekday whose heart-rate reading the twin should protect.",
        tags: ["policy"], examples: ["Protect Wednesday"]
      }, {
        id: "set-guessing-limit", name: "Set the guessing limit",
        description: "Choose the maximum permitted chance of guessing the protected reading.",
        tags: ["policy", "privacy"], examples: ["Set my guessing limit to 50%", "Set my guessing limit to 60%"]
      }, explain]
    },
    clinician: {
      name: "Clinician’s agent", description: "Local scripted requester for the clinician.",
      skills: [{
        id: "request-average", name: "Request an exact average",
        description: "Ask for an average over selected days. The twin checks the request against the patient’s policy.",
        tags: ["aggregate", "privacy"], examples: ["Average the full week", "Average Mon, Wed and Fri"]
      }, explain]
    }
  };

  function endpoint(role) {
    if (!roles.includes(role)) throw new TypeError("Unknown demo agent.");
    return "health-twin://agents/" + role;
  }

  function card(role) {
    const url = endpoint(role);
    const profile = profiles[role];
    return {name: profile.name, description: profile.description, version: "1.0.0",
      supportedInterfaces: [{url, protocolBinding: binding, protocolVersion: "1.0"}],
      capabilities: {}, defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
      skills: profile.skills.map(skill => ({...skill, tags: [...skill.tags], examples: [...skill.examples]}))};
  }

  function localRole(url) {
    const role = roles.find(candidate => endpoint(candidate) === url);
    if (!role) throw new TypeError("Unknown local agent address.");
    return role;
  }

  function userText(message) {
    if (message?.role !== "ROLE_USER" || typeof message.messageId !== "string" || !message.messageId.trim()) throw new TypeError("A user message requires a messageId.");
    if (Object.keys(message).some(key => !["role","messageId","parts"].includes(key))) throw new TypeError("Only standalone messages are supported.");
    if (!Array.isArray(message.parts) || message.parts.length !== 1) throw new TypeError("Send one text part.");
    return plainText(message.parts[0]);
  }

  function plainText(part) {
    if (typeof part?.text !== "string" || Object.keys(part).some(key => !["text", "mediaType"].includes(key)) || (part.mediaType !== undefined && part.mediaType !== "text/plain")) throw new TypeError("Only plain text parts are supported.");
    return part.text;
  }

  function textMessage(role, text) {
    return {messageId: root.crypto.randomUUID(), role, parts: [{text}]};
  }

  function dispatch(url, request, execute) {
    const role = localRole(url);
    if (!request || Object.keys(request).some(key => key !== "message")) throw new TypeError("Expected a single local message.");
    const text = userText(request?.message);
    const answer = execute(assistant.parse(text, role));
    if (typeof answer !== "string") throw new TypeError("Local agent handler must return a text reply.");
    return {message: textMessage("ROLE_AGENT", answer)};
  }

  function send(role, text, execute) {
    return dispatch(endpoint(role), {message: textMessage("ROLE_USER", text)}, execute);
  }

  function node(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }

  function inspectJson(spec) {
    const details = node("details", "");
    const json = node("pre", JSON.stringify(spec, null, 2));
    json.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere";
    details.append(node("summary", "Inspect card JSON"), json);
    return details;
  }

  function inspectorBody(spec, role) {
    const skills = node("ul", "");
    for (const skill of spec.skills) skills.append(node("li", skill.name + " · “" + skill.examples[0] + "”"));
    const link = node("a", "Download Agent Card (JSON)");
    link.href = location.protocol === "file:" ? "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(spec, null, 2)) : "ssi/agents/" + role + "/agent-card.json";
    link.download = role + "-agent-card.json";
    return [node("p", spec.description), skills, node("p", "A2A 1.0 card · local browser binding"), inspectJson(spec), link];
  }

  function render(role) {
    const inspector = document.getElementById("agent-card-inspector");
    if (!inspector) return;
    const spec = card(role);
    inspector.querySelector("summary").textContent = spec.name + " · A2A Agent Card";
    inspector.querySelector("div").replaceChildren(...inspectorBody(spec, role));
  }

  const api = Object.freeze({card, dispatch, send, render});
  root.TwinAgentCards = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(globalThis);
