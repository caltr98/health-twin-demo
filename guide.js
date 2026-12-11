"use strict";

(() => {
  const launcher = document.getElementById("tutorial-open");
  if (!launcher) return;
  const steps = [
    [".days-field", "Choose the requested days", "Select any combination of days. Their readings will contribute to *one average*."],
    [".policy", "Protect a daily reading", "Choose the day to protect and its guessing limit. Open *Show privacy formulas* below the policy to inspect the calculation."],
    ["#submit-days", "Request the average", "Try the full week, then *Monday through Saturday*. Together, the two averages could reveal Sunday’s reading."],
    [".conversation", "Ask an assistant", "The clinician’s agent requests averages. Switch to the patient’s assistant and ask *“Why?”* about the last decision."],
    ["#protocol", "Follow a request", "The highlighted step shows where the request goes. Use *Next* to follow the decision at your own pace."],
    [".audit", "Inspect the public ledger", "Each request records its *days and decision*. The average stays in the private reply."]
  ];
  const key = "health-twin.tutorial.seen";
  const dialog = document.createElement("dialog");
  dialog.className = "guide-dialog";
  dialog.setAttribute("aria-labelledby", "guide-title");
  dialog.setAttribute("aria-describedby", "guide-description");
  dialog.innerHTML = `
    <div class="guide-spotlight" aria-hidden="true" hidden></div>
    <section class="guide-card">
      <div class="guide-heading"><span class="guide-speaker">Patient’s assistant</span><span class="guide-count"></span></div>
      <h2 id="guide-title" tabindex="-1"></h2>
      <p id="guide-description"></p>
      <div class="guide-choices">
        <button type="button" data-guide="start">Start tutorial</button>
        <button type="button" data-guide="skip">Skip</button>
      </div>
      <div class="guide-nav" hidden>
        <button type="button" data-guide="close">Close</button>
        <button type="button" data-guide="back">Back</button>
        <button type="button" data-guide="next">Next</button>
      </div>
    </section>`;
  document.body.append(dialog);
  const find = name => dialog.querySelector(name);
  const card = find(".guide-card"), hole = find(".guide-spotlight");
  const choices = find(".guide-choices"), nav = find(".guide-nav");
  const heading = find("#guide-title"), body = find("#guide-description");
  const button = name => find(`[data-guide="${name}"]`);
  const margin = 12;
  let index = -1, startScroll = 0, pending = 0;

  function hasSeen() {
    try { return localStorage.getItem(key) === "1"; }
    catch { return false; }
  }

  function remember() {
    try { localStorage.setItem(key, "1"); }
    catch { /* The guide also works with browser storage disabled. */ }
  }

  function begin(firstVisit) {
    if (dialog.open) return;
    startScroll = window.scrollY;
    dialog.showModal();
    if (firstVisit) invite();
    else showStep(0);
  }

  function invite() {
    setMode(true);
    heading.textContent = "Take a guided tour?";
    body.textContent = "See how the twin decides which heart-rate averages to share.";
    find(".guide-count").textContent = "";
    button("start").focus({preventScroll: true});
  }

  function setMode(invitation) {
    dialog.classList.toggle("guide-invite", invitation);
    choices.hidden = !invitation;
    nav.hidden = invitation;
    hole.hidden = invitation;
  }

  function showStep(number) {
    index = number;
    setMode(false);
    showCopy();
    placeTarget();
    heading.focus({preventScroll: true});
  }

  function showCopy() {
    heading.textContent = steps[index][1];
    body.replaceChildren(...steps[index][2].split("*").map(emphasize));
    find(".guide-count").textContent = `${index + 1} / ${steps.length}`;
    button("back").hidden = index === 0;
    button("next").textContent = index === steps.length - 1 ? "Done" : "Next";
  }

  function emphasize(text, part) {
    if (part % 2 === 0) return text;
    const word = document.createElement("strong");
    word.textContent = text;
    return word;
  }

  function targetBounds() {
    const selector = steps[index][0];
    const rect = document.querySelector(selector).getBoundingClientRect();
    if (selector !== ".policy") return rect;
    const bottom = document.querySelector(".model summary").getBoundingClientRect().bottom;
    return new DOMRect(rect.left, rect.top, rect.width, bottom - rect.top);
  }

  function placeTarget() {
    const rect = targetBounds();
    const room = dialog.clientHeight - card.offsetHeight - 3 * margin;
    const top = rect.height < room ? (room - rect.height) / 2 + margin : margin;
    window.scrollBy({top: rect.top - top, behavior: "instant"});
    position();
  }

  function drawHole(rect) {
    const size = {left: rect.left - 5, top: rect.top - 5, width: rect.width + 10, height: rect.height + 10};
    for (const [property, value] of Object.entries(size)) hole.style[property] = value + "px";
  }

  function cardTop(rect) {
    const last = dialog.clientHeight - card.offsetHeight - margin;
    if (rect.bottom + margin <= last) return rect.bottom + margin;
    if (rect.top - margin - card.offsetHeight >= margin) return rect.top - margin - card.offsetHeight;
    return Math.max(margin, last);
  }

  function cardLeft(rect) {
    const last = dialog.clientWidth - card.offsetWidth - margin;
    return Math.max(margin, Math.min(last, rect.left + rect.width / 2 - card.offsetWidth / 2));
  }

  function position() {
    if (!dialog.open || index < 0) return;
    const rect = targetBounds();
    drawHole(rect);
    card.style.left = cardLeft(rect) + "px";
    card.style.top = cardTop(rect) + "px";
  }

  function trackPosition() {
    if (!dialog.open || index < 0) return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(position);
  }

  function finish() {
    remember();
    index = -1;
    dialog.close();
    window.scrollTo({top: startScroll, behavior: "instant"});
    launcher.focus({preventScroll: true});
  }

  function advance() {
    if (index + 1 === steps.length) finish();
    else showStep(index + 1);
  }

  function trap(event) {
    if (event.key !== "Tab") return;
    const active = [...dialog.querySelectorAll("button")].filter(item => item.offsetWidth);
    const edge = event.shiftKey ? active[0] : active.at(-1);
    if (document.activeElement === edge) wrap(event, event.shiftKey ? active.at(-1) : active[0]);
  }

  function wrap(event, destination) {
    event.preventDefault();
    destination.focus();
  }

  function markChoice(event) {
    const choice = event.target.closest("[data-guide]");
    if (choice) choices.dataset.active = choice.dataset.guide;
  }

  choices.addEventListener("pointerover", markChoice);
  choices.addEventListener("focusin", markChoice);
  button("start").addEventListener("click", () => { remember(); showStep(0); });
  button("skip").addEventListener("click", finish);
  button("close").addEventListener("click", finish);
  button("back").addEventListener("click", () => showStep(index - 1));
  button("next").addEventListener("click", advance);
  dialog.addEventListener("keydown", trap);
  dialog.addEventListener("cancel", event => { event.preventDefault(); finish(); });
  launcher.addEventListener("click", () => begin(false));
  window.addEventListener("scroll", trackPosition, {passive: true});
  window.addEventListener("resize", trackPosition);
  if (!hasSeen()) begin(true);
})();
