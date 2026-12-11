"use strict";

(() => {
  const launcher = document.getElementById("tutorial-open");
  if (!launcher) return;
  const key = "health-twin.tutorial.seen";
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
  const arrow = document.createElement("span");
  arrow.className = "guide-arrow";
  arrow.setAttribute("aria-hidden", "true");
  document.body.append(announcement);
  const exit = hint.querySelector("button");
  let active = false;
  let weekly = null;
  let refused = null;
  let target = null;
  let completed = false;
  const layout = new ResizeObserver(positionArrow);

  function hasSeen() {
    try { return localStorage.getItem(key) === "1"; }
    catch { return false; }
  }

  function remember() {
    try { localStorage.setItem(key, "1"); }
    catch { /* The guide remains available in this tab with storage disabled. */ }
  }

  function begin() {
    remember();
    completed = false;
    active = true;
    weekly = refused = null;
    launcher.setAttribute("aria-expanded", "true");
    launcher.textContent = "Back to tutorial";
    guideAction();
  }

  function positionArrow() {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const above = rect.left < arrow.offsetWidth + 8;
    arrow.classList.toggle("from-above", above);
    arrow.style.left = (above ? rect.left + rect.width / 2 - arrow.offsetWidth / 2 : rect.left - arrow.offsetWidth - 8) + "px";
    arrow.style.top = (above ? rect.top - arrow.offsetHeight - 8 : rect.top + rect.height / 2 - arrow.offsetHeight / 2) + "px";
  }

  function unmark() {
    layout.disconnect();
    arrow.remove();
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
    launcher.textContent = "Tutorial";
    launcher.focus({preventScroll: true});
  }

  function writeHint(label, title, text) {
    hint.querySelector(".guide-count").textContent = label;
    hint.querySelector("strong").textContent = title;
    hint.querySelector("p").textContent = text;
    exit.textContent = completed ? "Finish tutorial" : "Close tutorial";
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
    document.body.append(arrow);
    layout.observe(target);
    layout.observe(hint);
    revealStep();
    positionArrow();
  }

  function revealStep() {
    if (target.closest(".top")) return window.scrollTo({top:0, behavior:"instant"});
    const headerBottom = document.querySelector(".top").getBoundingClientRect().bottom;
    const promptTop = hint.getBoundingClientRect().top;
    const buttonBottom = target.getBoundingClientRect().bottom;
    const shift = Math.max(promptTop - headerBottom - 12, buttonBottom - window.innerHeight + 12);
    window.scrollBy({top:shift, behavior:"instant"});
  }

  function setup(id, anchor, title, text) {
    writeHint("Tutorial · Set up", title, text);
    mark(byId(id), anchor);
  }

  function guideAction() {
    if (!active || completed) return;
    if (protectedDay() !== 6) return setup("protected-day", document.querySelector(".policy"), "Choose Sunday", "Protect Sunday so you can test what two overlapping averages reveal about that day.");
    if (threshold() !== 0.5) return setup("limit", document.querySelector(".policy"), "Choose the 50% limit", "This example uses 50%. At 60% the twin can already offer five days.");
    if (!weekly && session.risk(allDays) >= threshold()) return setup("reset", document.querySelector("main"), "Start with a fresh week", "Earlier answers already make the weekly average unsafe. Reset simulation to clear this session, or close the tutorial to keep it.");
    if (role() !== "clinician") return setup("role", byId("role"), "Choose the clinician’s agent", "The clinician’s agent can request and accept the shorter window.");
    if (refused && selectedPolicyUnchanged() && latest?.id === refused.id) return promptCounteroffer();
    promptRequest();
  }

  function promptRequest() {
    const title = weekly ? "Request Monday through Saturday" : "Request the full week";
    const text = weekly ? "The twin approved the full-week average (" + weekly.sum + "/7 bpm). Use Average Mon to Sat to request the same week without Sunday." : "Select Average the full week. The clinician’s agent will ask the twin for all seven days together.";
    writeHint(weekly ? "Tutorial · 2 / 3" : "Tutorial · 1 / 3", title, text);
    mark(byId(weekly ? "quick-six" : "quick-week"), byId("suggestions"));
  }

  function promptCounteroffer() {
    if (!isFourDays(refused.alternative)) return setup("reset", document.querySelector("main"), "Start with a fresh week", "Earlier releases changed the counteroffer. Reset the simulation for the Monday–Thursday example, or close the tutorial to keep your history.");
    const reason = "The twin refused six days: subtracting their total from the weekly total would reveal Sunday exactly. Click the four-day counteroffer to test it against the same limit.";
    writeHint("Tutorial · 3 / 3", "Try Monday through Thursday", reason);
    mark(byId("quick-counteroffer"), byId("suggestions"));
  }

  function isFourDays(selection) {
    return selection?.join(",") === "0,1,2,3";
  }

  function showApproval(result) {
    completed = true;
    unmark();
    shade.remove();
    byId("suggestions").before(hint);
    const reason = "Subtracting the four-day total from the weekly total leaves Friday, Saturday and Sunday together. The model puts the chance of guessing Sunday within ±2 bpm at " + percent(result.risk) + ", below your " + percent(result.limit) + " limit.";
    writeHint("Tutorial · Result", "Monday to Thursday was approved (" + result.sum + "/4 bpm)", reason);
    hint.focus({preventScroll:true});
    hint.scrollIntoView({block:"center", behavior:"instant"});
  }

  function onRequest({detail}) {
    if (!active || completed) return;
    if (refused && detail.approved && detail.day === "Sunday" && isFourDays(detail.days)) return showApproval(detail);
    refused = weekly && !detail.approved && detail.day === "Sunday" && detail.days.join(",") === "0,1,2,3,4,5" ? detail : null;
    if (detail.approved && detail.day === "Sunday" && detail.days.length === 7) weekly = detail;
    guideAction();
  }

  function onReset() {
    if (!active) return;
    weekly = refused = null;
    completed = false;
    guideAction();
  }

  function onEscape(event) {
    if (active && event.key === "Escape" && event.target.tagName !== "SELECT") closeGuide();
  }

  function findGuide() {
    if (!active) return begin();
    if (!completed) return guideAction();
    hint.focus();
    hint.scrollIntoView({block:"center", behavior:"instant"});
  }

  launcher.addEventListener("click", findGuide);
  exit.addEventListener("click", closeGuide);
  document.addEventListener("keydown", onEscape);
  document.addEventListener("twin:request", onRequest);
  document.addEventListener("twin:reset", onReset);
  document.addEventListener("twin:policy", guideAction);
  byId("role").addEventListener("change", guideAction);
  window.addEventListener("scroll", positionArrow, {passive:true});
  window.addEventListener("resize", positionArrow);
  if (!hasSeen()) begin();
})();
