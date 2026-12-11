"use strict";

(() => {
  const launcher = document.getElementById("tutorial-open");
  if (!launcher) return;
  const key = "health-twin.tutorial.seen";
  const steps = [
    [".days-field", "Choose the requested days", "Select the days to average. To keep the current selection, open Show privacy formulas or request the average."],
    [".policy", "Protect a daily reading", "Choose a protected day or a guessing limit. You can also open Show privacy formulas to check the current settings."],
    [".request-row", "Request the average", "Select Request average to check the selected days against your privacy limit."],
    ["#suggestions", "Ask about the decision", "Select Why? or type it below to have the patient’s assistant explain the decision."],
    [".protocol-controls", "Follow your request", "Use a playback control here, or View request flow below your result, to trace the decision."],
    ["#log", "Read the ledger entry", "Check the recorded days and decision in the entry below."]
  ];
  const dialog = document.createElement("dialog");
  dialog.className = "guide-dialog guide-invite";
  dialog.setAttribute("aria-labelledby", "guide-title");
  dialog.setAttribute("aria-describedby", "guide-description");
  dialog.innerHTML = `
    <section class="guide-card">
      <span class="guide-heading guide-speaker">Patient’s assistant</span>
      <h2 id="guide-title">Try a guided request?</h2>
      <p id="guide-description">Use the demo controls to request an average and check its privacy decision.</p>
      <div class="guide-choices">
        <button type="button" data-guide="start">Start tutorial</button>
        <button type="button" data-guide="skip">Skip</button>
      </div>
    </section>`;
  const hint = document.createElement("aside");
  hint.className = "guide-hint";
  hint.id = "guide-current";
  hint.tabIndex = -1;
  hint.setAttribute("aria-labelledby", "guide-step-title");
  hint.innerHTML = `
    <div><small class="guide-count"></small><strong id="guide-step-title"></strong></div>
    <p></p><button class="secondary" type="button" data-guide="close">Close tutorial</button>`;
  const shortcut = document.createElement("a");
  shortcut.className = "guide-shortcut";
  shortcut.href = "#guide-current";
  const announcement = document.createElement("p");
  announcement.className = "sr";
  announcement.setAttribute("role", "status");
  document.body.append(dialog, announcement);
  const choices = dialog.querySelector(".guide-choices");
  const exit = hint.querySelector("button");
  let index = -1;
  let latest = null;

  function hasSeen() {
    try { return localStorage.getItem(key) === "1"; }
    catch { return false; }
  }

  function remember() {
    try { localStorage.setItem(key, "1"); }
    catch { /* The guide remains available in this tab with storage disabled. */ }
  }

  function stopInvite() {
    remember();
    if (dialog.open) dialog.close();
  }

  function begin() {
    stopInvite();
    latest = null;
    launcher.setAttribute("aria-expanded", "true");
    show(0);
    hint.focus();
  }

  function closeGuide() {
    index = -1;
    hint.remove();
    shortcut.remove();
    announcement.textContent = "";
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus({preventScroll: true});
  }

  function requestId() {
    return "Q" + String(latest.id).padStart(2, "0");
  }

  function instruction() {
    if (!latest || index < 3) return steps[index][2];
    const decision = latest.approved ? "approved" : "refused";
    if (index === 5) return `${requestId()} was ${decision}. Check its days and decision in the entry below.`;
    if (index === 3) return `${requestId()} was ${decision}. Select Why? or type it below to ask the patient’s assistant about ${latest.day}.`;
    return steps[index][2];
  }

  function show(number) {
    index = number;
    document.querySelector(steps[index][0]).before(hint);
    renderHint();
    placeShortcut();
    announcement.textContent = `Tutorial, step ${index + 1}. ${steps[index][1]}.`;
  }

  function renderHint() {
    hint.querySelector(".guide-count").textContent = `Tutorial · ${index + 1} / ${steps.length}`;
    hint.querySelector("strong").textContent = steps[index][1];
    hint.querySelector("p").textContent = instruction();
    exit.textContent = index === 5 ? "Finish tutorial" : "Close tutorial";
  }

  function placeShortcut() {
    shortcut.remove();
    if (index === 1) addShortcut(".days-field", "Go to privacy settings");
    if (index === 2) addShortcut(".model", "Go to Request average");
    if (index === 3) addShortcut("#outcome", `Ask about ${requestId()} at the assistant desk`);
    if (index === 4) addShortcut("#messages", "Go to request flow");
    if (index === 5) addShortcut(".protocol-controls", `Inspect ${requestId()} in the ledger`);
  }

  function addShortcut(selector, text) {
    shortcut.textContent = text;
    document.querySelector(selector).after(shortcut);
  }

  function onRequest(event) {
    if (index < 0) return;
    latest = event.detail;
    show(3);
  }

  function onAction(event) {
    if (index < 0) return;
    if (event.type === "twin:days" && index === 0) show(1);
    if (event.type === "twin:policy" && index <= 1) show(2);
    if (event.type === "twin:explain" && index === 3) show(4);
    if (event.type === "twin:flow" && index === 4) show(5);
  }

  function onReset() {
    if (index < 0) return;
    latest = null;
    show(0);
  }

  function onEscape(event) {
    if (index < 0 || event.key !== "Escape" || event.defaultPrevented) return;
    if (event.target.matches("input,select,textarea")) return;
    closeGuide();
  }

  function markChoice(event) {
    const choice = event.target.closest("[data-guide]");
    if (choice) choices.dataset.active = choice.dataset.guide;
  }

  function dismiss() {
    stopInvite();
    launcher.focus({preventScroll: true});
  }

  launcher.removeAttribute("aria-haspopup");
  launcher.setAttribute("aria-expanded", "false");
  launcher.addEventListener("click", begin);
  exit.addEventListener("click", closeGuide);
  choices.addEventListener("pointerover", markChoice);
  choices.addEventListener("focusin", markChoice);
  dialog.querySelector('[data-guide="start"]').addEventListener("click", begin);
  dialog.querySelector('[data-guide="skip"]').addEventListener("click", dismiss);
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  shortcut.addEventListener("click", event => { event.preventDefault(); hint.focus(); hint.scrollIntoView({block: "center"}); });
  document.querySelector(".model").addEventListener("toggle", event => {
    if (event.target.open && index >= 0 && index < 2) show(2);
  });
  document.addEventListener("keydown", onEscape);
  document.addEventListener("twin:request", onRequest);
  document.addEventListener("twin:reset", onReset);
  for (const action of ["days", "policy", "explain", "flow"]) document.addEventListener("twin:" + action, onAction);
  if (!hasSeen()) dialog.showModal();
})();
