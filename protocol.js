"use strict";

(() => {
  const view = document.querySelector("#protocol-view");
  if (!view) return;

  const actors = ["Patient assistant", "Health twin", "Control-SC", "Clinician agent", "Access log"];
  const steps = [
    ["Verify wearable credentials", 1, 1],
    ["Set disclosure limits", 0, 2],
    ["Ask for an average", 3, 2],
    ["Calculate cumulative risk", 2, 2],
    ["Log the decision", 2, 4],
    ["Combine encrypted readings", 2, 1],
    ["Deliver the private answer", 1, 3],
    ["If refused, look for a safer set", 2, 3]
  ];
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let route = [1, 2], position = 0, timer = null, eventName = "Setup";

  function connection(from, to) {
    const offset = Math.min(from, to) * 20 + 10;
    const width = Math.abs(to - from) * 20;
    const direction = from === to ? "local" : from < to ? "right" : "left";
    return '<span class="protocol-wire ' + direction + '" style="left:' + offset + '%;--span:' + width + '%"></span>';
  }

  function stepRow([title, from, to], index) {
    const parties = from === to ? actors[from] : actors[from] + " → " + actors[to];
    const number = String(index + 1).padStart(2, "0");
    const label = '<span class="protocol-number">' + number + '</span><span>' + title + '<small>' + parties + '</small></span>';
    return '<li data-step="' + (index + 1) + '"><span class="protocol-label">' + label + '</span><span class="protocol-lanes" aria-hidden="true">' + connection(from, to) + '</span></li>';
  }

  function diagram() {
    const headers = actors.map(name => "<span>" + name + "</span>").join("");
    const lanes = '<div class="protocol-columns" aria-hidden="true"><span>Protocol step</span><div>' + headers + '</div></div>';
    return lanes + '<ol class="protocol-steps" aria-label="Protocol sequence">' + steps.map(stepRow).join("") + '</ol>';
  }

  const controls = '<div class="protocol-controls"><output></output><div><button type="button" class="secondary" data-play>Play</button> <button type="button" class="secondary" data-next>Next</button></div></div>';
  view.innerHTML = controls + diagram();
  const play = view.querySelector("[data-play]"), next = view.querySelector("[data-next]");
  const status = view.querySelector("output"), rows = [...view.querySelectorAll("li")];
  const sequence = view.querySelector(".protocol-steps");
  const atEnd = () => position === route.length - 1;

  function highlight(row) {
    const step = Number(row.dataset.step);
    if (step === route[position]) row.setAttribute("aria-current", "step");
    else row.removeAttribute("aria-current");
    row.classList.toggle("protocol-past", route.slice(0, position).includes(step));
  }

  function alignMarker() {
    const row = rows[route[position] - 1].getBoundingClientRect();
    if (!row.height) return;
    sequence.style.setProperty("--marker-y", (row.top - sequence.getBoundingClientRect().top) + "px");
    sequence.style.setProperty("--marker-height", row.height + "px");
  }

  function updateControls() {
    status.textContent = eventName + " · Step " + route[position] + " · " + steps[route[position] - 1][0];
    next.disabled = atEnd();
    play.textContent = timer !== null ? "Pause" : atEnd() ? "Replay" : "Play";
    play.hidden = route.length === 1 || (motion.matches && !atEnd());
  }

  function render() {
    rows.forEach(highlight);
    alignMarker();
    updateControls();
  }

  function pause() {
    clearInterval(timer);
    timer = null;
  }

  function advance() {
    if (!atEnd()) position++;
    if (atEnd()) pause();
    render();
  }

  function start() {
    if (atEnd()) position = 0;
    if (!motion.matches && !atEnd()) timer = setInterval(advance, 1000);
    render();
  }

  function show(name, path) {
    pause();
    eventName = name;
    route = path;
    position = 0;
    start();
  }

  function toggle() {
    if (timer === null) return start();
    pause();
    render();
  }

  play.addEventListener("click", toggle);
  next.addEventListener("click", () => { pause(); advance(); });
  for (const control of [play,next]) {
    control.addEventListener("click", () => document.dispatchEvent(new CustomEvent("twin:flow")));
  }
  motion.addEventListener("change", () => { pause(); render(); });
  const layout = new ResizeObserver(alignMarker);
  rows.forEach(row => layout.observe(row));
  window.TwinProtocol = {
    reset: () => show("Setup", [1, 2]),
    policy: () => show("Policy changed", [2]),
    request: result => result.approved ? show("Approved request", [3, 4, 5, 6, 7]) : show("Refused request", [3, 4, 5, 8])
  };
  window.TwinProtocol.reset();
})();
