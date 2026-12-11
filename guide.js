"use strict";

(() => {
  const launcher = byId("tutorial-open");
  const hint = element("aside", "", "context-hint");
  hint.id = "guide-current";
  hint.hidden = true;
  hint.setAttribute("aria-label", "Scenario hint");
  const message = element("p", "");
  message.id = "hint-text";
  message.setAttribute("aria-live", "polite");
  const dismiss = action("Dismiss hint", () => hide(true));
  dismiss.className = "secondary";
  hint.append(message, dismiss);
  document.body.append(hint);
  launcher.setAttribute("aria-controls", hint.id);

  const arrow = element("span", "", "hint-arrow");
  arrow.setAttribute("aria-hidden", "true");
  let target = null;
  const layout = new ResizeObserver(positionArrow);

  function patientHint() {
    const current = `You’re protecting ${fullNames[protectedDay()]} with a ${percent(threshold())} guessing limit.`;
    const advice = session.ledger.length ? "You can change the day or limit. The twin still counts earlier releases." : "For an example, protect Sunday at 50%, then compare the full week with Monday through Saturday.";
    return [byId("protected-day"), byId("patient-policy"), current + " " + advice];
  }

  function windowHint() {
    if (!selected.length) return [byId("days").querySelector("button"), document.querySelector(".days-field"), "Select at least one day for the average. You can combine consecutive or separate days."];
    const count = selected.length === 1 ? "one selected day" : selected.length + " selected days";
    return [byId("submit-days"), document.querySelector(".request-row"), `Request an average for ${count}. The twin checks it against your current policy and previously released averages.`];
  }

  function decisionHint() {
    const offer = byId("quick-counteroffer");
    const outcome = latest.result.approved ? "approved" : "refused";
    const day = fullNames[latest.day];
    const record = `The last request was ${outcome}. Its modeled guessing chance for ${day} was ${percent(latest.result.risk)} against a ${percent(latest.limit)} limit.`;
    if (offer) return [offer, offer, record + " Request the proposed days if they still answer your question."];
    if (latest.result.approved && latest.result.days.length === 7 && protectedDay() === 6 && selectedPolicyUnchanged()) {
      return [byId("quick-six"), byId("suggestions"), record + " To see how the two answers could reveal Sunday, try Monday through Saturday."];
    }
    const why = byId("decision-why");
    if (!why.open) return [why.querySelector("summary"), why, record + " Open Why? for the calculation behind this decision."];
    return [byId("flow-link"), byId("flow-link"), record + " Follow the decision in the request flow."];
  }

  function currentHint() {
    if (role() === "patient") return patientHint();
    if (latest && selected.join(",") === latest.result.days.join(",")) return decisionHint();
    return windowHint();
  }

  function positionArrow() {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const above = rect.left < arrow.offsetWidth + 4;
    arrow.classList.toggle("from-above", above);
    arrow.style.left = (above ? rect.left + rect.width / 2 - arrow.offsetWidth / 2 : rect.left - arrow.offsetWidth - 4) + "px";
    arrow.style.top = (above ? rect.top - arrow.offsetHeight - 4 : rect.top + rect.height / 2 - arrow.offsetHeight / 2) + "px";
  }

  function describe(control, add) {
    const words = (control.getAttribute("aria-describedby") || "").split(/\s+/).filter(id => id && id !== message.id);
    if (add) words.push(message.id);
    if (words.length) control.setAttribute("aria-describedby", words.join(" "));
    else control.removeAttribute("aria-describedby");
  }

  function pointAt(control) {
    if (target) describe(target, false);
    layout.disconnect();
    target = control;
    describe(control, true);
    [control, hint].forEach(node => layout.observe(node));
    positionArrow();
  }

  function update() {
    if (hint.hidden) return;
    const [control, anchor, text] = currentHint();
    if (anchor.previousElementSibling !== hint) anchor.before(hint);
    message.textContent = text;
    pointAt(control);
  }

  function show() {
    hint.hidden = false;
    launcher.textContent = "Hide hint";
    launcher.setAttribute("aria-expanded", "true");
    document.body.append(arrow);
    update();
    hint.scrollIntoView({block:"center", behavior:"instant"});
    positionArrow();
  }

  function hide(returnFocus) {
    if (hint.hidden) return;
    if (returnFocus && hint.contains(document.activeElement)) launcher.focus({preventScroll:true});
    hint.hidden = true;
    arrow.remove();
    layout.disconnect();
    if (target) describe(target, false);
    target = null;
    launcher.textContent = "Show hint";
    launcher.setAttribute("aria-expanded", "false");
  }

  launcher.addEventListener("click", () => hint.hidden ? show() : hide(false));
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !event.defaultPrevented) hide(true); });
  for (const name of ["request", "policy", "days"]) document.addEventListener("twin:" + name, update);
  byId("decision-why").addEventListener("toggle", update);
  for (const name of ["role", "reset"]) document.addEventListener("twin:" + name, () => hide(false));
  window.addEventListener("scroll", positionArrow, {passive:true});
  window.addEventListener("resize", positionArrow);
})();
