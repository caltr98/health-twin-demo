"use strict";

(() => {
  const launcher = document.getElementById("tutorial-open");
  if (!launcher) return;
  const key = "health-twin.tutorial.seen";
  const dialog = document.createElement("dialog");
  dialog.className = "guide-dialog guide-invite";
  dialog.setAttribute("aria-labelledby", "guide-title");
  dialog.setAttribute("aria-describedby", "guide-description");
  dialog.innerHTML = `
    <section class="guide-card">
      <span class="guide-heading guide-speaker">Patient’s assistant</span>
      <h2 id="guide-title">Try two overlapping requests?</h2>
      <p id="guide-description">Request the full week, then Monday through Saturday, to see what the second average would reveal.</p>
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
  const shade = document.createElement("div");
  shade.className = "guide-shade";
  shade.setAttribute("aria-hidden", "true");
  const announcement = document.createElement("p");
  announcement.className = "sr";
  announcement.setAttribute("role", "status");
  document.body.append(dialog, announcement);
  const choices = dialog.querySelector(".guide-choices");
  const exit = hint.querySelector("button");
  let active = false;
  let weekly = null;
  let refused = null;
  let target = null;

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
    active = true;
    weekly = refused = null;
    launcher.setAttribute("aria-expanded", "true");
    guideAction();
  }

  function unmark() {
    if (!target) return;
    target.classList.remove("guide-target");
    target.removeAttribute("aria-describedby");
    target = null;
  }

  function closeGuide() {
    active = false;
    unmark();
    shade.remove();
    hint.remove();
    announcement.textContent = "";
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus({preventScroll: true});
  }

  function writeHint(label, title, text) {
    hint.querySelector(".guide-count").textContent = label;
    hint.querySelector("strong").textContent = title;
    hint.querySelector("p").textContent = text;
    exit.textContent = refused ? "Finish tutorial" : "Close tutorial";
    announcement.textContent = title + ". " + text;
  }

  function mark(button, anchor) {
    unmark();
    anchor.before(hint);
    document.body.append(shade);
    target = button;
    target.classList.add("guide-target");
    target.setAttribute("aria-describedby", "guide-current");
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center", behavior:"instant"});
  }

  function setup(id, anchor, title, text) {
    writeHint("Tutorial · Set up", title, text);
    mark(byId(id), anchor);
  }

  function guideAction() {
    if (!active || refused) return;
    if (protectedDay() !== 6) return setup("protected-day", document.querySelector(".policy"), "Choose Sunday", "Protect Sunday so you can test what two overlapping averages reveal about that day.");
    if (!weekly && session.risk(allDays) >= threshold()) return setup("reset", document.querySelector("main"), "Start with a fresh week", "Earlier answers already make the weekly average unsafe. Reset simulation to clear this session, or close the tutorial to keep it.");
    if (role() !== "clinician") return setup("role", byId("role"), "Choose the clinician’s agent", "The clinician’s agent has the two request buttons.");
    promptRequest();
  }

  function promptRequest() {
    const title = weekly ? "Request Monday through Saturday" : "Request the full week";
    const text = weekly ? "The twin approved the full-week average (" + weekly.sum + "/7 bpm). Use Average Mon to Sat to request the same week without Sunday." : "Select Average the full week. The clinician’s agent will ask the twin for all seven days together.";
    writeHint(weekly ? "Tutorial · 2 / 2" : "Tutorial · 1 / 2", title, text);
    mark(byId(weekly ? "quick-six" : "quick-week"), byId("suggestions"));
  }

  function showRefusal(result) {
    refused = result;
    unmark();
    shade.remove();
    byId("suggestions").before(hint);
    const reason = "Multiply each average by its number of days. Subtract the six-day total from the seven-day total and only Sunday’s reading remains.";
    writeHint("Tutorial · Result", "Monday to Saturday was refused", reason + " Guessing chance: " + percent(result.risk) + ". Your limit: " + percent(result.limit) + ".");
    hint.focus({preventScroll:true});
    hint.scrollIntoView({block:"nearest", behavior:"instant"});
  }

  function onRequest({detail}) {
    if (!active || refused) return;
    if (weekly && !detail.approved && detail.day === "Sunday" && detail.days.join(",") === "0,1,2,3,4,5") return showRefusal(detail);
    if (detail.approved && detail.day === "Sunday" && detail.days.length === 7) weekly = detail;
    guideAction();
  }

  function onReset() {
    if (!active) return;
    weekly = refused = null;
    guideAction();
  }

  function onEscape(event) {
    if (active && event.key === "Escape" && event.target.tagName !== "SELECT") closeGuide();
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
  document.addEventListener("keydown", onEscape);
  document.addEventListener("twin:request", onRequest);
  document.addEventListener("twin:reset", onReset);
  document.addEventListener("twin:policy", guideAction);
  byId("role").addEventListener("change", guideAction);
  if (!hasSeen()) dialog.showModal();
})();
