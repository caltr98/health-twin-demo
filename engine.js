"use strict";

{
  const days = Object.freeze(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  const readings = Object.freeze([62, 64, 61, 70, 63, 65, 66]);
  const priorStandardDeviation = 4;
  const tolerance = 2;
  const rankEpsilon = 1e-10;

  function validDay(index) {
    return Number.isInteger(index) && index >= 0 && index < days.length;
  }

  function checkSelection(selection) {
    if (!Array.isArray(selection) || !selection.length || !Array.from(selection).every(validDay)) {
      throw new RangeError("Choose one or more days from this week.");
    }
    if (new Set(selection).size !== selection.length) throw new RangeError("Choose each day once.");
    return Object.freeze([...selection].sort((a, b) => a - b));
  }

  function dot(left, right) {
    return left.reduce((total, value, index) => total + value * right[index], 0);
  }

  function removeProjection(row, direction) {
    const projection = dot(row, direction);
    return row.map((value, index) => value - projection * direction[index]);
  }

  function residual(selection, basis) {
    const weights = days.map((_, index) => Number(selection.includes(index)));
    return basis.reduce(removeProjection, weights);
  }

  // An exact average with a known day count gives the same information as its sum.
  function extendedBasis(selection, basis) {
    const remainder = residual(selection, basis);
    const length = Math.hypot(...remainder);
    if (length < rankEpsilon) return basis;
    return [...basis, remainder.map(value => value / length)];
  }

  // Positive-term expansion of erf(x), after factoring out 2*x*exp(-x²)/sqrt(pi).
  function erfSeries(square, denominator = 3, term = 1, total = 1) {
    const next = term * (2 * square) / denominator;
    if (next <= total * Number.EPSILON) return total + next;
    return erfSeries(square, denominator + 2, next, total + next);
  }

  function probabilityWithinTolerance(deviation) {
    if (deviation < rankEpsilon) return 1;
    const x = tolerance / (Math.SQRT2 * deviation);
    if (x >= 6) return 1;
    return Math.min(1, 2 * x * Math.exp(-x * x) * erfSeries(x * x) / Math.sqrt(Math.PI));
  }

  function conditionalDeviation(protectedDay, basis) {
    const remaining = residual([protectedDay], basis);
    const deviation = priorStandardDeviation * Math.hypot(...remaining);
    return deviation < rankEpsilon ? 0 : deviation;
  }

  function guessingRisk(protectedDay, basis) {
    return probabilityWithinTolerance(conditionalDeviation(protectedDay, basis));
  }

  function daysInMask(mask) {
    return Object.freeze(days.map((_, index) => index).filter(index => mask & (1 << index)));
  }

  // Prefer the greatest coverage. Ties use ascending bit masks, starting at Monday.
  const alternatives = Array.from({ length: 2 ** days.length - 1 }, (_, index) => daysInMask(index + 1))
    .sort((left, right) => right.length - left.length);

  function sumReadings(selection) {
    return selection.reduce((sum, index) => sum + readings[index], 0);
  }

  class Session {
    #basis = [];
    #events = [];
    #protectedDay = 6;
    #threshold = 0.5;

    get ledger() {
      return this.#events.slice();
    }

    configure(protectedDayIndex, thresholdFraction) {
      if (!validDay(protectedDayIndex)) throw new RangeError("Choose a protected day from this week.");
      if (!Number.isFinite(thresholdFraction) || thresholdFraction < 0 || thresholdFraction > 1) {
        throw new RangeError("The probability threshold must be between zero and one.");
      }
      this.#protectedDay = protectedDayIndex;
      this.#threshold = thresholdFraction;
    }

    currentRisk() {
      return guessingRisk(this.#protectedDay, this.#basis);
    }

    preview(dayIndices) {
      const basis = extendedBasis(checkSelection(dayIndices), this.#basis);
      const deviation = conditionalDeviation(this.#protectedDay, basis);
      return {deviation, risk: probabilityWithinTolerance(deviation)};
    }

    risk(dayIndices) {
      return this.preview(dayIndices).risk;
    }

    request(dayIndices, aggregateSum = sumReadings) {
      const selected = checkSelection(dayIndices);
      const basis = extendedBasis(selected, this.#basis);
      const risk = guessingRisk(this.#protectedDay, basis);
      const outcome = risk < this.#threshold ? this.#approve(selected, basis, risk, aggregateSum) : this.#refuse(selected, risk);
      return this.#record(outcome);
    }

    #approve(days, basis, risk, aggregateSum) {
      const sum = aggregateSum(days);
      if (!Number.isSafeInteger(sum)) throw new RangeError("Invalid aggregate from wallet.");
      this.#basis = basis;
      return { approved: true, days, risk, sum, average: sum / days.length, alternative: null };
    }

    #refuse(days, risk) {
      const withinRequest = subset => subset.length < days.length && subset.every(day => days.includes(day));
      const alternative = alternatives.find(subset => withinRequest(subset) && this.risk(subset) < this.#threshold);
      return { approved: false, days, risk, alternative: alternative ?? null };
    }

    #record(outcome) {
      const id = this.#events.length + 1;
      this.#events.push(Object.freeze({ id, days: outcome.days, approved: outcome.approved }));
      return outcome;
    }
  }

  const api = Object.freeze({ days, readings, priorStandardDeviation, tolerance, create: () => new Session() });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else globalThis.TwinEngine = api;
}
