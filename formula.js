"use strict";

{
  const {days, priorStandardDeviation, tolerance} = TwinEngine;
  const shortNumber = new Intl.NumberFormat("en", {maximumFractionDigits: 3});
  const percent = new Intl.NumberFormat("en", {style: "percent", maximumFractionDigits: 1});
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  function line(label, value) {
    const text = document.createElement("p");
    const name = document.createElement("strong");
    name.textContent = label + " ";
    text.append(name, value);
    return text;
  }

  function selectionLabel(selected) {
    if (selected.length === days.length) return "Full week";
    if (selected.length === 1) return dayNames[selected[0]];
    return selected.map(index => days[index]).join(", ");
  }

  function riskFormula({deviation, risk}) {
    if (deviation === 0) return "s = 0 bpm. The reading is exactly recoverable. P = 100%.";
    return `P = erf(${tolerance} / (√2 × ${shortNumber.format(deviation)})) ≈ ${percent.format(risk)}.`;
  }

  function modelLines(deviation) {
    const scale = shortNumber.format(deviation);
    return [
      line("Model", `Independent Gaussian days, σ = ${priorStandardDeviation} bpm.`),
      line("Remaining uncertainty", `s = σ × ‖e − proj(e)‖ ≈ ${scale} bpm. The projection uses all released averages and the proposed one. e marks the protected day.`)
    ];
  }

  function policyLine(risk, threshold) {
    const allowed = risk < threshold;
    const comparison = allowed ? "<" : "≥";
    return line(allowed ? "Would approve" : "Would refuse", `${percent.format(risk)} ${comparison} ${percent.format(threshold)} limit.`);
  }

  function update(session, selected, protectedDay, threshold) {
    const output = document.getElementById("formula-output");
    if (!selected.length) return output.replaceChildren(line("Preview", "Select at least one day."));
    const candidate = session.preview(selected);
    const heading = line("If shared", `${selectionLabel(selected)}. Protected reading: ${dayNames[protectedDay]}.`);
    output.replaceChildren(heading, ...modelLines(candidate.deviation), line(`Guess within ±${tolerance} bpm`, riskFormula(candidate)), policyLine(candidate.risk, threshold));
  }

  globalThis.TwinFormula = Object.freeze({update});
}
