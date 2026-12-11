"use strict";

const byId = id => document.getElementById(id);
const { days, readings } = TwinEngine;
const fullNames = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const allDays = days.map((_, index) => index);
const names = indices => indices.map(index => days[index]).join(", ");
const {percent, daysLabel} = TwinAssistant;
const role = () => byId("role").value;
const protectedDay = () => Number(byId("protected-day").value);
const threshold = () => Number(byId("limit").value);
let session = TwinEngine.create();
let selected = [...allDays];
let latest = null;
let verifiedWallet = null;

async function initializeWallet() {
  try {
    verifiedWallet = await TwinSSI.verifyWallet();
  } catch {
    byId("ssi-status").textContent = "Wearable signatures could not be verified. Reload the demo in a browser with Web Crypto to request an average.";
    return;
  }
  byId("ssi-status").hidden = true;
  renderRole(); refresh(); quickActions();
}

function reportAction(name, detail) {
  document.dispatchEvent(new CustomEvent("twin:"+name, {detail}));
}

function element(tag, text, className = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function action(text, fn) {
  const button = element("button", text);
  button.type = "button";
  button.addEventListener("click", fn);
  return button;
}

function say(who, text) {
  const block = element("div", "", "message" + (who === "You" ? " you" : ""));
  block.append(element("b", who), element("span", text));
  appendMessage(block);
  return text;
}

function appendMessage(block) {
  const container = byId("messages");
  container.append(block);
  container.scrollTop = container.scrollHeight;
}

function toggleDay(index) {
  selected = selected.includes(index) ? selected.filter(d => d !== index) : [...selected,index].sort((a,b) => a-b);
  refresh();
  reportAction("days", {days:[...selected]});
}

function mountControls() {
  for (const index of allDays) {
    byId("days").append(action(days[index], () => toggleDay(index)));
    byId("protected-day").add(new Option(fullNames[index], index));
  }
  byId("protected-day").value = "6";
}

const px = index => 40 + 77 * index;
const py = bpm => 150 - (bpm - 60) * 10;

function plotMark(value, index) {
  const included = selected.includes(index);
  const color = included ? "var(--accent)" : "var(--soft)";
  const fill = included ? color : "var(--surface)";
  const ring = protectedDay() === index ? '<circle r="10" fill="none" stroke="var(--ink)" stroke-width="2"/>' : "";
  return '<g transform="translate('+px(index)+' '+py(value)+')">'+ring+'<circle r="5" fill="'+fill+'" stroke="'+color+'" stroke-width="2"/><text y="-16" text-anchor="middle" fill="'+color+'" font-size="13">'+value+'</text></g>';
}

function gridLine(bpm) {
  const y = py(bpm);
  return '<path d="M32 '+y+' H518" stroke="var(--line)" stroke-dasharray="3 4"/><text x="5" y="'+(y+4)+'" font-size="10" fill="var(--soft)">'+bpm+'</text>';
}

function renderPlot() {
  const points = readings.map((bpm,index) => px(index)+","+py(bpm)).join(" ");
  const labels = days.map((day,index) => '<text x="'+px(index)+'" y="169" text-anchor="middle" font-size="11" fill="var(--soft)">'+day+'</text>').join("");
  const alt = readings.map((v,i)=>days[i]+" "+v+" bpm").join(", ")+". Protected: "+fullNames[protectedDay()]+".";
  byId("plot").innerHTML = '<svg viewBox="0 0 536 179" role="img" aria-label="'+alt+'" font-family="monospace">'+[60,65,70].map(gridLine).join("")+'<polygon points="40,150 '+points+' 502,150" fill="var(--pale)" opacity=".65"/><polyline points="'+points+'" fill="none" stroke="var(--accent)" stroke-linejoin="round" stroke-width="2.5"/>'+readings.map(plotMark).join("")+labels+'</svg>';
}

function updateDayButton(button,index) {
  button.setAttribute("aria-pressed",String(selected.includes(index)));
  button.setAttribute("aria-label",fullNames[index]);
}

function updateSelection() {
  [...byId("days").children].forEach(updateDayButton);
  byId("selection").textContent = selected.length ? selected.length+" of 7 days selected" : "Choose at least one day.";
  byId("submit-days").disabled = !selected.length || !verifiedWallet;
}

function updateCurrentRisk() {
  const risk = session.currentRisk();
  const status = risk >= threshold() ? " Earlier releases already reach this limit." : "";
  byId("prior").textContent = "Current chance of guessing "+fullNames[protectedDay()]+" within ±2 bpm: "+percent(risk)+"."+status;
}

function logEntry(event) {
  const row = element("div","","entry");
  const decision = element("strong",event.approved ? "Approved" : "Refused",event.approved ? "" : "denied");
  row.append(element("code","Q"+String(event.id).padStart(2,"0")),element("span",names(event.days)),decision);
  return row;
}

function updateLog() {
  const events = session.ledger;
  const empty = element("p","No requests yet.","empty");
  byId("log").replaceChildren(...(events.length ? events.map(logEntry).reverse() : [empty]));
}

function refresh() {
  updateSelection();
  if (role() === "patient") renderPlot();
  updateCurrentRisk();
  TwinFormula.update(session, selected, protectedDay(), threshold());
  updateLog();
}

function setPolicy() {
  session.configure(protectedDay(), threshold());
  const reply = say("Patient’s assistant","Protecting "+fullNames[protectedDay()]+". Guessing limit: "+percent(threshold())+".");
  TwinProtocol.policy();
  refresh();
  quickActions();
  reportAction("policy");
  return reply;
}

function evaluateRequest(indices) {
  let receipt = null;
  const result = session.request(indices, approvedDays => {
    receipt = TwinSSI.aggregate(verifiedWallet, approvedDays);
    return receipt.sum;
  });
  return {result, receipt};
}

function runRequest(indices) {
  if (!verifiedWallet) return say("Clinician’s agent", byId("ssi-status").textContent);
  const acceptingOffer = document.activeElement?.id === "quick-counteroffer";
  const priorReleases = session.ledger.filter(event => event.approved).map(event => event.days);
  selected = [...indices];
  const exact = session.preview(indices).deviation === 0;
  let evaluation;
  try {
    evaluation = evaluateRequest(indices);
  } catch {
    latest = null;
    archiveDecision();
    quickActions();
    return say("Clinician’s agent", "The encrypted aggregate could not be read. No answer was released.");
  }
  const {result, receipt} = evaluation;
  latest = {result, receipt, day:protectedDay(), limit:threshold(), exact, id:session.ledger.length};
  latest.reason = TwinAssistant.explainDecision(result,latest.day,latest.limit,exact,priorReleases);
  const reply = showOutcome(latest);
  TwinProtocol.request(result);
  refresh(); quickActions();
  if (acceptingOffer) byId("outcome").focus({preventScroll:true});
  reportAction("request", {approved:result.approved, id:latest.id, day:fullNames[latest.day], days:[...result.days],
    risk:result.risk, limit:latest.limit, sum:result.sum, alternative:result.alternative});
  return reply;
}

function requestSelected() {
  say("You","Average for "+daysLabel(selected)+".");
  runRequest(selected);
}

function viewRequestFlow(result) {
  TwinProtocol.request(result);
  reportAction("flow");
}

function decisionLabel() {
  return "Q"+String(latest.id).padStart(2,"0")+" · "+daysLabel(latest.result.days);
}

function archiveDecision() {
  byId("offer")?.replaceChildren();
  for (const field of byId("decision-template").content.querySelectorAll("[id]")) {
    byId(field.id)?.removeAttribute("id");
  }
}

function fillDecision(block, item, reply) {
  block.querySelector(".outcome").textContent = reply;
  block.querySelector(".outcome").classList.toggle("refused", !item.result.approved);
  block.querySelector(".decision-reason").textContent = item.reason;
  TwinSSIView.renderReceipt(item.receipt, block.querySelector(".ssi-receipt"));
  block.querySelector(".flow-link").addEventListener("click", () => viewRequestFlow(item.result));
}

function showOutcome(item) {
  archiveDecision();
  const block = byId("decision-template").content.firstElementChild.cloneNode(true);
  const reply = "Q"+String(item.id).padStart(2,"0")+" · "+TwinAssistant.reply(item.result,item.day,item.limit);
  fillDecision(block, item, reply);
  appendMessage(block);
  return reply;
}

function currentSpeaker() {
  return role() === "patient" ? "Patient’s assistant" : "Clinician’s agent";
}

function explain() {
  if (!latest) return say(currentSpeaker(), "Request an average first.");
  const reply = say(currentSpeaker(), "Last decision ("+decisionLabel()+"). "+latest.reason);
  reportAction("explain");
  return reply;
}

function applyCommand(parsed) {
  if (parsed.type === "protect") { byId("protected-day").value=String(parsed.day); return setPolicy(); }
  if (parsed.type === "limit") { byId("limit").value=String(parsed.limit); return setPolicy(); }
  if (parsed.type === "average") return runRequest(parsed.days);
  if (parsed.type === "why") return explain();
  return say(currentSpeaker(), parsed.type==="error" ? parsed.message : TwinAssistant.help(role()));
}

function submitText(text) {
  if (!text.trim()) return say("Assistant desk","Enter a command or choose one below.");
  say("You",text);
  return TwinAgentCards.send(role(), text, applyChatCommand);
}

function applyChatCommand(parsed) {
  const reply = applyCommand(parsed);
  if (parsed.type === "protect" || parsed.type === "limit") {
    reportAction("chat-policy", {type:parsed.type, day:protectedDay(), limit:threshold()});
  }
  return reply;
}

function promptButton(prompt) {
  const button = action(prompt,()=>submitText(prompt));
  if (prompt === "Average the full week") button.id = "quick-week";
  if (prompt === "Average Mon to Sat") button.id = "quick-six";
  return button;
}

function quickActions() {
  const patient = role() === "patient";
  const prompts = patient ? ["Protect Wednesday"] : ["Average the full week","Average Mon to Sat"];
  const suggestions = byId("suggestions");
  if (suggestions.dataset.role !== role()) suggestions.replaceChildren(...prompts.map(promptButton));
  suggestions.dataset.role = role();
  for (const button of suggestions.children) button.disabled = !patient && !verifiedWallet;
  const canOffer = !patient && latest?.result.alternative && selectedPolicyUnchanged();
  byId("offer")?.replaceChildren(...(canOffer ? [alternativeButton()] : []));
  updateCommandHint();
}

function updateCommandHint() {
  const suggested = document.querySelector("#guide-patient-actions:not([hidden]) button:not([hidden])");
  byId("command").placeholder = suggested?.textContent ?? (role() === "patient" ? "Protect Wednesday" : "Average Mon through Fri");
}

function selectedPolicyUnchanged() {
  return latest.day===protectedDay() && latest.limit===threshold();
}

function showAssistant(name) {
  byId("role").value = name;
  renderRole();
  quickActions();
  reportAction("role", {role:name});
}

function renderRole() {
  const patient = role() === "patient";
  byId("patient-policy").hidden = !patient;
  byId("plot").hidden = !patient;
  byId("ssi-wallet").hidden = !patient;
  if (patient) renderPlot(); else byId("plot").replaceChildren();
  if (patient && verifiedWallet) TwinSSIView.renderWallet(verifiedWallet); else TwinSSIView.clearWallet();
  TwinAgentCards.render(role());
  byId("request-controls").hidden = patient;
  byId("view-label").textContent = patient ? "Self-sovereign identity wallet" : "Clinician’s view";
  byId("window-title").textContent = patient ? "My weekly readings" : "Request an average";
  byId("role-switch").textContent = patient ? "Switch to the clinician" : "Return to my wallet";
  byId("scenario").textContent = patient ? "Your clinician would like a weekly heart-rate average. Which daily reading would you like to protect?" : "You’re following a patient’s heart rate. Which days would help you see the trend?";
}

function switchView() {
  showAssistant(role() === "patient" ? "clinician" : "patient");
  if (!document.querySelector(".guide-shade")) byId("window-title").focus();
}

function alternativeButton() {
  const alternative = [...latest.result.alternative];
  const button = action("Request "+daysLabel(alternative),()=>{say("You","Accept the shorter window: "+daysLabel(alternative)+"."); runRequest(alternative);});
  button.id = "quick-counteroffer";
  return button;
}

function resetSimulation() {
  session=TwinEngine.create(); selected=[...allDays]; latest=null;
  byId("role").value="patient"; byId("limit").value="0.5"; byId("protected-day").value="6";
  byId("messages").replaceChildren(); byId("command").value="";
  document.querySelector(".model").open = false;
  TwinProtocol.reset();
  renderRole(); refresh(); quickActions();
  reportAction("reset");
}

mountControls();
byId("role-switch").addEventListener("click", switchView);
byId("protected-day").addEventListener("change",setPolicy);
byId("limit").addEventListener("change",setPolicy);
byId("role").addEventListener("change",()=>showAssistant(role()));
byId("submit-days").addEventListener("click",requestSelected);
byId("reset").addEventListener("click",resetSimulation);
byId("chat-form").addEventListener("submit",event=>{event.preventDefault(); const text=byId("command").value; byId("command").value=""; submitText(text);});
resetSimulation();
initializeWallet();
