"use strict";

(() => {
  const launcher = byId("tutorial-open");
  const actions = byId("guide-patient-actions");
  const seenKey = "health-twin.tutorial.seen";
  const hint = document.createElement("aside");
  hint.className = "guide-hint";
  hint.id = "guide-current";
  hint.setAttribute("aria-labelledby", "guide-step-title");
  hint.innerHTML = `
    <div><small class="guide-count"></small><strong id="guide-step-title"></strong></div>
    <p id="guide-step-text"></p>
    <div class="guide-controls">
      <button class="secondary" type="button" data-guide="close">Close tutorial</button>
      <button class="primary" type="button" data-guide="ok">OK</button>
    </div>`;
  const ok = hint.querySelector("[data-guide=ok]");
  const close = hint.querySelector("[data-guide=close]");
  const shade = element("div", "", "guide-shade");
  const arrow = element("span", "", "guide-arrow");
  const announcement = element("p", "", "sr");
  announcement.setAttribute("role", "status");
  [shade, arrow].forEach(node => node.setAttribute("aria-hidden", "true"));
  document.body.append(announcement);

  const steps = {
    wallet: ["Your wallet", "These are your readings", "Each point is a daily heart rate. Open Wearable credentials to see which device signed a reading. Your clinician wants a weekly average. Choose OK when you’re ready to protect Sunday."],
    day: ["Your policy", "Choose Sunday as your protected day", "Send “Protect Sunday” to your patient assistant. Use the suggested message or type it in the chat."],
    limit: ["Your policy", "Set your guessing limit", "Tell your assistant “Set my guessing limit to 50%”. This limit applies to a guess within two beats per minute of Sunday’s reading."],
    policy: ["Your policy", "Your assistant has saved your choices", () => `Your rule is to share an average only if the modeled chance of guessing your ${fullNames[protectedDay()]} reading within ±2 bpm stays below ${percent(threshold())}. Earlier answers count in every check.`],
    handover: ["Hand over", "Let the clinician ask", "Your policy is in place. Hand over to the clinician’s agent when you are ready to try the first request."],
    week: ["Clinician’s request", "Request the full week", "The clinician wants one average for routine follow-up. Ask the twin for Monday through Sunday."],
    weekly: ["First decision", "The twin approved the weekly average", () => `The clinician received ${decision.sum}/7 bpm (about ${decision.average.toFixed(2)} bpm). With that answer, the modeled chance of guessing Sunday is ${percent(decision.risk)}, below your ${percent(decision.limit)} limit.`],
    six: ["Clinician’s follow-up", "Request Monday through Saturday", "The weekly average has already been shared. Ask for the average over the same week with Sunday left out."],
    refusal: ["Second decision", "The twin refused the six-day average", () => `The weekly total minus the six-day total would give Sunday’s reading exactly. Sharing this answer would put guessing success at ${percent(decision.risk)}, above your ${percent(decision.limit)} limit. The clinician received no average.`],
    four: ["Counteroffer", "Try Monday through Thursday", "The twin has offered a shorter window. Request those four days to have the twin check the alternative before sharing it."],
    approved: ["Third decision", "The twin approved the four-day average", () => `The clinician received ${decision.sum}/4 = ${decision.average.toFixed(2)} bpm. Subtracting the four-day total leaves Friday, Saturday and Sunday together. The modeled guessing chance is ${percent(decision.risk)}, below your ${percent(decision.limit)} limit.`],
    ledger: ["Your access record", "Review the three decisions", "The ledger records the days requested and each decision. The two approved averages were sent in private. Finish when you have reviewed the entries."],
    reset: ["Your existing history", "This example needs a fresh week", "Earlier disclosures change what the twin can share. Choose Reset simulation to clear this session and restart the example, or close the tutorial to keep your history."]
  };
  const checkpoints = {wallet:"day", policy:"handover", weekly:"six", refusal:"four", approved:"ledger"};
  const patientActions = {day:"guide-protect-sunday", limit:"guide-limit-50"};
  const requests = {week:"quick-week", six:"quick-six", four:"quick-counteroffer"};
  const results = {week:"weekly", six:"refusal", four:"approved"};
  const windows = {week:"0,1,2,3,4,5,6", six:"0,1,2,3,4,5", four:"0,1,2,3"};
  let stage = null;
  let decision = null;
  let target = null;
  let evidence = [];
  let decisionIds = [];
  const layout = new ResizeObserver(positionArrow);

  function hasSeen() {
    try { return localStorage.getItem(seenKey) === "1"; }
    catch { return false; }
  }

  function remember() {
    try { localStorage.setItem(seenKey, "1"); }
    catch { /* The guide also works without persistent browser storage. */ }
  }

  function begin() {
    remember();
    decisionIds = [];
    decision = null;
    showAssistant("patient");
    setLauncher(true);
    enter(session.ledger.length ? "reset" : "wallet");
  }

  function setLauncher(active) {
    launcher.setAttribute("aria-expanded", String(active));
    launcher.textContent = active ? "Back to tutorial" : "Tutorial";
  }

  function showPatientAction(buttonId) {
    actions.hidden = !buttonId;
    byId("suggestions").hidden = Boolean(buttonId);
    for (const button of actions.querySelectorAll("button")) button.hidden = button.id !== buttonId;
    updateCommandHint();
  }

  function unmark() {
    layout.disconnect();
    arrow.remove();
    if (target) { target.classList.remove("guide-target"); target.removeAttribute("aria-describedby"); }
    evidence.forEach(node => node.classList.remove("guide-evidence"));
    evidence = [];
  }

  function closeGuide() {
    stage = null;
    unmark();
    showPatientAction(null);
    shade.remove(); hint.remove(); announcement.textContent = "";
    setLauncher(false); launcher.focus({preventScroll: true});
  }

  function enter(next) {
    unmark();
    stage = next;
    showPatientAction(patientActions[stage]);
    renderText();
    placeStep();
  }

  function renderText() {
    const [label, title, copy] = steps[stage];
    hint.dataset.stage = stage;
    hint.querySelector(".guide-count").textContent = "Tutorial · " + label;
    hint.querySelector("strong").textContent = title;
    hint.querySelector("p").textContent = typeof copy === "function" ? copy() : copy;
    ok.hidden = !checkpoints[stage];
    close.textContent = stage === "ledger" ? "Finish tutorial" : "Close tutorial";
    announcement.textContent = title + ". " + hint.querySelector("p").textContent;
  }

  function ledgerEvidence() {
    const ids = decisionIds.map(id => "Q" + String(id).padStart(2, "0"));
    return [...byId("log").querySelectorAll(".entry")].filter(row => ids.includes(row.querySelector("code").textContent));
  }

  function placeStep() {
    if (stage === "handover") return place(byId("role-switch"), byId("role-switch"));
    if (patientActions[stage]) return place(actions, byId(patientActions[stage]), [byId("chat-form"), byId("messages")]);
    if (requests[stage]) return place(byId(requests[stage]).parentElement, byId(requests[stage]));
    if (stage === "ledger") return place(byId("log"), close, ledgerEvidence());
    if (stage === "reset") return place(document.querySelector("main"), byId("reset"));
    if (stage === "policy") {
      const confirmation = byId("messages").lastElementChild;
      return place(confirmation, ok, [confirmation], true);
    }
    if (stage === "wallet") return place(byId("ssi-wallet"), ok, [byId("plot"), byId("ssi-wallet")], true);
    const reply = byId("decision").closest(".message");
    place(reply, ok, [reply]);
  }

  function place(anchor, button, visible = [], after = false) {
    if (after) anchor.after(hint); else anchor.before(hint);
    evidence = visible;
    evidence.forEach(node => node.classList.add("guide-evidence"));
    target = button;
    spotlight();
  }

  function spotlight() {
    document.body.append(shade, arrow);
    target.classList.add("guide-target");
    target.setAttribute("aria-describedby", "guide-step-text");
    [target, hint, ...evidence].forEach(node => layout.observe(node));
    returnToStep();
  }

  function returnToStep() {
    target.focus({preventScroll:true});
    revealStep();
    positionArrow();
  }

  function revealStep() {
    if (target.closest(".top")) return window.scrollTo({top:0, behavior:"instant"});
    const nodes = [target, hint, ...evidence].map(node => node.getBoundingClientRect());
    const top = document.querySelector(".top").getBoundingClientRect().bottom + 12;
    const first = Math.min(...nodes.map(rect => rect.top));
    const neededBottom = Math.max(target.getBoundingClientRect().bottom, hint.getBoundingClientRect().bottom);
    window.scrollBy({top:Math.max(first - top, neededBottom - innerHeight + 12), behavior:"instant"});
  }

  function positionArrow() {
    if (!stage || !target) return;
    const rect = target.getBoundingClientRect();
    const above = rect.left < arrow.offsetWidth + 8;
    arrow.classList.toggle("from-above", above);
    arrow.style.left = (above ? rect.left + rect.width / 2 - arrow.offsetWidth / 2 : rect.left - arrow.offsetWidth - 8) + "px";
    arrow.style.top = (above ? rect.top - arrow.offsetHeight - 8 : rect.top + rect.height / 2 - arrow.offsetHeight / 2) + "px";
  }

  function confirm() {
    let next = checkpoints[stage];
    if (next === "four" && decision.alternative?.join(",") !== windows.four) next = "reset";
    if (next) enter(next);
  }

  function handOver() {
    if (stage !== "handover") return;
    enter(session.risk(allDays) < threshold() ? "week" : "reset");
  }

  function onRequest({detail}) {
    if (!requests[stage] || detail.days.join(",") !== windows[stage] || detail.day !== "Sunday") return;
    if (detail.approved !== (stage !== "six")) return enter("reset");
    decision = {...detail, average: detail.sum / detail.days.length};
    decisionIds.push(detail.id);
    enter(results[stage]);
  }

  function decisionSummaries() {
    if (!["weekly", "refusal", "approved"].includes(stage)) return [];
    return [...byId("decision").querySelectorAll("details > summary")].filter(node => node.checkVisibility());
  }

  function allowedControl(node) {
    if (patientActions[stage] && byId("chat-form").contains(node)) return true;
    if (decisionSummaries().some(summary => summary.contains(node))) return true;
    if (stage === "wallet" && byId("ssi-wallet").contains(node)) return true;
    return [target, close, launcher].some(control => control?.contains(node));
  }

  function blockOutside(event) {
    if (!stage || allowedControl(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  function onKey(event) {
    if (!stage) return;
    if (event.repeat && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); return; }
    if (event.key === "Escape") { event.preventDefault(); closeGuide(); return; }
    if (event.key === "Tab") return cycleFocus(event);
    if (event.key === "Enter" || event.key === " ") blockOutside(event);
  }

  function cycleFocus(event) {
    const walletControls = stage === "wallet" ? byId("ssi-wallet").querySelectorAll("summary, button, a") : [];
    const visible = [...walletControls].filter(node => node.checkVisibility());
    const composer = patientActions[stage] ? byId("chat-form").querySelectorAll("input, button") : [];
    const options = [...new Set([...visible, ...decisionSummaries(), target, ...composer, close, launcher])];
    const current = options.indexOf(document.activeElement);
    const direction = event.shiftKey ? -1 : 1;
    event.preventDefault();
    options[(current + direction + options.length) % options.length].focus({preventScroll:!patientActions[stage]});
  }

  function advancePatient(expected, next) {
    if (stage === expected) enter(next);
  }

  launcher.addEventListener("click", () => stage ? returnToStep() : begin());
  close.addEventListener("click", closeGuide);
  ok.addEventListener("click", confirm);
  document.addEventListener("click", blockOutside, true);
  document.addEventListener("pointerdown", blockOutside, true);
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("twin:reset", () => { if (stage) begin(); });
  document.addEventListener("twin:role", ({detail}) => { if (detail.role === "clinician") handOver(); });
  document.addEventListener("twin:request", onRequest);
  window.addEventListener("scroll", positionArrow, {passive:true});
  window.addEventListener("resize", positionArrow);
  actions.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button) submitText(button.textContent);
  });
  document.addEventListener("twin:chat-policy", ({detail}) => {
    if (detail.day !== 6) return;
    if (detail.type === "protect") advancePatient("day", "limit");
    if (detail.type === "limit" && detail.limit === 0.5) advancePatient("limit", "policy");
  });
  if (!hasSeen()) begin();
})();
