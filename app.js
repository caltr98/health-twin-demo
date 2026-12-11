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
  const container = byId("messages");
  const block = element("div", "", "message" + (who === "You" ? " you" : ""));
  block.append(element("b", who), element("span", text));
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
  button.setAttribute("aria-label",fullNames[index]+", "+readings[index]+" beats per minute");
}

function updateSelection() {
  [...byId("days").children].forEach(updateDayButton);
  byId("selection").textContent = selected.length ? selected.length+" of 7 days selected" : "Choose at least one day.";
  byId("submit-days").disabled = !selected.length;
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
  renderPlot();
  updateCurrentRisk();
  TwinFormula.update(session, selected, protectedDay(), threshold());
  updateLog();
}

function setPolicy() {
  session.configure(protectedDay(), threshold());
  say("Patient’s assistant","Protecting "+fullNames[protectedDay()]+". Guessing limit: "+percent(threshold())+".");
  TwinProtocol.policy();
  refresh();
  quickActions();
  reportAction("policy");
}

function runRequest(indices) {
  selected = [...indices];
  const exact = session.preview(indices).deviation === 0;
  const result = session.request(indices);
  latest = {result, day:protectedDay(), limit:threshold(), exact, id:session.ledger.length};
  showOutcome();
  TwinProtocol.request(result);
  say("Clinician’s agent",TwinAssistant.reply(result,latest.day,latest.limit));
  refresh(); quickActions();
  reportAction("request", {approved:result.approved, id:latest.id, day:fullNames[latest.day], days:[...result.days],
    risk:result.risk, limit:latest.limit, sum:result.sum, alternative:result.alternative});
}

function requestSelected() {
  say("You","Average for "+daysLabel(selected)+".");
  runRequest(selected);
}

function viewRequestFlow() {
  if (!latest) return;
  TwinProtocol.request(latest.result);
  reportAction("flow");
}

function decisionLabel() {
  return "Q"+String(latest.id).padStart(2,"0")+" · "+daysLabel(latest.result.days);
}

function showOutcome() {
  const {result, day} = latest;
  byId("outcome").classList.toggle("refused", !result.approved);
  const summary = result.approved ? "Approved · "+result.sum+"/"+result.days.length+" bpm" : "Refused · "+percent(result.risk)+" guessing risk for "+fullNames[day];
  byId("outcome").textContent = decisionLabel()+" · "+summary;
  byId("flow-link").hidden=false;
}

function explain() {
  if (!latest) return say("Patient’s assistant","Request an average first.");
  const {result, day, limit, exact} = latest;
  const risk = exact ? "Sharing this average would reveal "+fullNames[day]+"’s reading exactly." : "Chance of guessing "+fullNames[day]+" within ±2 bpm: "+percent(result.risk)+".";
  say("Patient’s assistant","Last decision ("+decisionLabel()+"). "+risk+" Your limit then was "+percent(limit)+".");
  reportAction("explain");
}

function applyCommand(parsed) {
  if (parsed.type === "protect") { byId("protected-day").value=String(parsed.day); return setPolicy(); }
  if (parsed.type === "average") return runRequest(parsed.days);
  if (parsed.type === "why") return explain();
  say(role()==="patient"?"Patient’s assistant":"Clinician’s agent", parsed.type==="error" ? parsed.message : TwinAssistant.help(role()));
}

function submitText(text) {
  if (!text.trim()) return say("Assistant desk","Enter a command or choose one below.");
  say("You",text);
  applyCommand(TwinAssistant.parse(text,role()));
}

function promptButton(prompt) {
  const button = action(prompt,()=>submitText(prompt));
  if (prompt === "Average the full week") button.id = "quick-week";
  if (prompt === "Average Mon to Sat") button.id = "quick-six";
  return button;
}

function quickActions() {
  byId("patient-policy").hidden = role() !== "patient";
  const prompts = role()==="patient" ? ["Protect Wednesday","Why?"] : ["Average the full week","Average Mon to Sat","Why?"];
  const buttons = prompts.map(promptButton);
  if (role()==="clinician" && latest?.result.alternative && selectedPolicyUnchanged()) buttons.push(alternativeButton());
  byId("suggestions").replaceChildren(...buttons);
  byId("command").placeholder = role()==="patient" ? "Protect Wednesday" : "Average Mon through Fri";
}

function selectedPolicyUnchanged() {
  return latest.day===protectedDay() && latest.limit===threshold();
}

function showAssistant(name) {
  byId("role").value = name;
  quickActions();
}

function chooseSunday() {
  submitText("Protect Sunday");
  reportAction("patient-day");
}

function chooseGuessingLimit() {
  byId("limit").value = "0.5";
  setPolicy();
  reportAction("patient-limit");
}

function handOverToClinician() {
  showAssistant("clinician");
  reportAction("handover");
}

window.TwinWalkthrough = {patientView: () => showAssistant("patient")};

function alternativeButton() {
  const alternative = [...latest.result.alternative];
  const button = action("Request "+names(alternative),()=>{say("You","Accept the shorter window: "+names(alternative)+"."); runRequest(alternative);});
  button.id = "quick-counteroffer";
  return button;
}

function resetSimulation() {
  session=TwinEngine.create(); selected=[...allDays]; latest=null;
  byId("role").value="clinician"; byId("limit").value="0.5"; byId("protected-day").value="6";
  byId("messages").replaceChildren(); byId("command").value="";
  byId("outcome").textContent=""; byId("outcome").classList.remove("refused");
  byId("flow-link").hidden=true;
  document.querySelector(".model").open = false;
  TwinProtocol.reset();
  refresh(); quickActions();
  reportAction("reset");
}

mountControls();
byId("guide-protect-sunday").addEventListener("click", chooseSunday);
byId("guide-limit-50").addEventListener("click", chooseGuessingLimit);
byId("guide-handover").addEventListener("click", handOverToClinician);
byId("protected-day").addEventListener("change",setPolicy);
byId("limit").addEventListener("change",setPolicy);
byId("role").addEventListener("change",quickActions);
byId("submit-days").addEventListener("click",requestSelected);
byId("flow-link").addEventListener("click",viewRequestFlow);
byId("reset").addEventListener("click",resetSimulation);
byId("chat-form").addEventListener("submit",event=>{event.preventDefault(); const text=byId("command").value; byId("command").value=""; submitText(text);});
resetSimulation();
