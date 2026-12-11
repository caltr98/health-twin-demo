/* Health twin chat assistant: local, deterministic command parser and reply builder.
 * Data scope: one fixed historic week (Monday to Sunday) of synthetic daily heart rate.
 * No network calls, no LLM, no timestamps, no logging.
 * Day indices: 0 = Monday ... 6 = Sunday.
 */
(function (root) {
  'use strict';

  const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const ROLES = new Set(['patient', 'clinician']);
  const MAX_LENGTH = 200;

  const DAY_ALIASES = new Map([
    ['monday', 0], ['mon', 0],
    ['tuesday', 1], ['tue', 1], ['tues', 1],
    ['wednesday', 2], ['wed', 2], ['weds', 2],
    ['thursday', 3], ['thu', 3], ['thur', 3], ['thurs', 3],
    ['friday', 4], ['fri', 4],
    ['saturday', 5], ['sat', 5],
    ['sunday', 6], ['sun', 6]
  ]);

  const GROUPS = new Map([
    ['week', [0, 1, 2, 3, 4, 5, 6]],
    ['weekdays', [0, 1, 2, 3, 4]],
    ['weekday', [0, 1, 2, 3, 4]],
    ['weekend', [5, 6]],
    ['weekends', [5, 6]]
  ]);

  const RANGE_WORDS = new Set(['to', 'through', 'thru', 'till', 'til', 'until']);

  const FILLERS = new Set([
    'the', 'on', 'from', 'my', 'of', 'for', 'over', 'across', 'days', 'data', 'reading', 'readings',
    'value', 'values', 'hr', 'please', 'inclusive', 'incl', 'including', 'only', 'just'
  ]);

  const DATE_WORDS = new Set([
    'jan', 'january', 'feb', 'february', 'mar', 'march', 'apr', 'april', 'may', 'jun', 'june',
    'jul', 'july', 'aug', 'august', 'sep', 'sept', 'september', 'oct', 'october', 'nov', 'november',
    'dec', 'december', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'
  ]);

  const RELATIVE_WORDS = new Set([
    'next', 'last', 'previous', 'prior', 'following', 'coming', 'past', 'this', 'tomorrow',
    'yesterday', 'today', 'tonight', 'ago', 'weeks', 'month', 'months', 'year', 'years', 'date', 'dates'
  ]);

  const COMMAND_WORDS = new Set(['protect', 'average', 'averages', 'avg', 'mean', 'why', 'explain', 'help']);

  const WHY_WORDS = new Set([
    'was', 'is', 'it', 'that', 'this', 'the', 'my', 'last', 'request', 'refused', 'rejected', 'denied',
    'declined', 'blocked', 'refusal', 'decision', 'average', 'averages', 'approved', 'accepted', 'me',
    'please', 'why', 'not', 'did', 'you', 'refuse', 'reject', 'deny', 'so', 'result', 'answer', 'reply',
    'a', 'an', 'risk', 'threshold', 'and'
  ]);

  const PHRASES = [
    [/\b(?:full|whole|entire|complete) week\b/g, 'week'],
    [/\ball (?:seven |7 )?days\b/g, 'week'],
    [/\b(?:all|every) (?:week|day)\b/g, 'week'],
    [/\b(?:working|business|work) days\b/g, 'weekdays'],
    [/\bworkdays\b/g, 'weekdays'],
    [/\bheart rate\b/g, 'hr'],
    [/\band(?: and)+\b/g, 'and']
  ];

  const HELP_RE = /^(?:please )?(?:help|commands|options|menu|what can i (?:do|say|ask|type)|how does (?:this|it) work|show (?:me )?(?:the )?(?:help|commands))(?: please| me)?$/;
  const WHY_RE = /^(?:please )?(?:(?:can|could) you )?(?:why|explain)\b(.*)$/;
  const PROTECT_RE = /^(?:please )?(?:(?:i want to|i'd like to|i would like to|can you|could you|can i|could i) )?(?:please )?protect(?: (.*))?$/;
  const AVERAGE_RE = /^(?:please )?(?:(?:can you|could you|can i|could i|i want to|i'd like to|i would like to) )?(?:(?:please )?(?:request|compute|calculate|show me|show|give me|get me|get|what is|what's|whats) )?(?:(?:an|the|a) )?(?:averages?|avg|mean)(?: (.*))?$/;

  const GUESSING_LIMIT_RE = /^(?:please\s+)?set\s+(?:(?:my|the)\s+)?guessing\s+limit\b(.*)$/i;
  const LIMIT_PERCENT_RE = /^\s+to\s+(50|60)\s*(?:%|percent)\s*[.!]?$/i;

  const PATIENT_AVERAGE_MSG = 'Averages are a clinician command. As a patient you can protect one day, e.g. "Protect Wednesday".';
  const CLINICIAN_PROTECT_MSG = 'Protecting a day is a patient command. As a clinician you can request averages, e.g. "Average Monday through Thursday".';

  const HELP_TEXT = {
    patient: 'Patient commands: "Protect Wednesday" protects one day (Monday to Sunday). ' +
      '"Set my guessing limit to 50%" or "Set my guessing limit to 60%" changes the privacy limit. ' +
      '"Why was it refused?" explains the last decision. Data: one fixed historic week of synthetic daily heart rate.',
    clinician: 'Clinician commands: "Average Monday through Thursday", "Avg Mon, Wed and Fri", "Average weekdays", ' +
      '"Average the weekend" or "Average the full week". "Why was it refused?" explains the last decision. ' +
      'Data: one fixed historic week (Monday to Sunday) of synthetic daily heart rate.'
  };

  const INTENTS = [
    [HELP_RE, readHelp],
    [WHY_RE, readWhy],
    [PROTECT_RE, readProtect],
    [AVERAGE_RE, readAverage],
    [/^request (.+)$/, readAverage]
  ];

  /* ---------- parse ---------- */

  function fail(message) {
    const error = new Error(message);
    error.twinParse = true;
    throw error;
  }

  function parse(text, role) {
    try {
      return readCommand(text, role);
    } catch (error) {
      if (error && error.twinParse) return { type: 'error', message: error.message };
      throw error;
    }
  }

  function readCommand(text, role) {
    checkInput(text, role);
    if (text.trim() === '?') return { type: 'help' };
    const limit = GUESSING_LIMIT_RE.exec(text.trim());
    if (limit) return readLimit(limit[1], role);
    const clean = normalize(text);
    if (clean === '') fail('Type a command, or "help" for the list of commands.');
    return dispatch(clean, role);
  }

  function checkInput(text, role) {
    if (!ROLES.has(role)) fail('Unknown role. The role must be "patient" or "clinician".');
    if (typeof text !== 'string') fail('The command must be text.');
    if (text.length > MAX_LENGTH) fail(`The command is too long (maximum ${MAX_LENGTH} characters).`);
  }

  function normalize(text) {
    const plain = text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/'s\b/g, '')
      .replace(/[\u2010-\u2015-]/g, ' to ').replace(/[,;&+\/]/g, ' and ').replace(/[^a-z0-9' ]/g, ' ');
    return applyPhrases(plain.replace(/\s+/g, ' ').trim());
  }

  function applyPhrases(text) {
    return PHRASES.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement), text);
  }

  function dispatch(clean, role) {
    for (const [pattern, reader] of INTENTS) {
      const match = pattern.exec(clean);
      if (match) return reader(match[1] || '', role);
    }
    return fail(unrecognisedMessage(role));
  }

  function unrecognisedMessage(role) {
    const example = role === 'patient' ? '"Protect Wednesday"' : '"Average Monday through Thursday"';
    return `I did not recognise that command. Try ${example}, or type "help" for the list.`;
  }

  function readHelp() {
    return { type: 'help' };
  }

  function readWhy(rest) {
    const unknown = words(rest).find((token) => !WHY_WORDS.has(token) && !isKnownToken(token));
    if (unknown) fail(`I can explain the last decision. Ask "Why was it refused?" ("${unknown}" was not understood).`);
    return { type: 'why' };
  }

  function readProtect(rest, role) {
    requireRole(role, 'patient', CLINICIAN_PROTECT_MSG);
    const tokens = meaningful(rest);
    if (tokens.length === 0) fail('Say which day to protect, e.g. "Protect Wednesday".');
    if (tokens.length === 1 && dayIndex(tokens[0]) >= 0) return { type: 'protect', day: dayIndex(tokens[0]) };
    parseDays(tokens);
    return fail('You can protect one day at a time, e.g. "Protect Wednesday".');
  }

  function readLimit(rest, role) {
    requireRole(role, 'patient', 'Only the patient’s assistant can set the guessing limit.');
    const match = LIMIT_PERCENT_RE.exec(rest);
    if (!match) fail('Choose 50% or 60%, e.g. "Set my guessing limit to 50%".');
    return { type: 'limit', limit: Number(match[1]) / 100 };
  }

  function readAverage(rest, role) {
    requireRole(role, 'clinician', PATIENT_AVERAGE_MSG);
    return { type: 'average', days: parseDays(meaningful(rest)) };
  }

  function requireRole(role, needed, message) {
    if (role !== needed) fail(message);
  }

  function words(text) {
    return text.split(' ').filter(Boolean);
  }

  function meaningful(text) {
    return words(text).filter((token) => !FILLERS.has(token));
  }

  /* ---------- day expressions ---------- */

  function parseDays(tokens) {
    if (tokens.length === 0) fail('Say which days to average, e.g. "Average Monday through Thursday".');
    tokens.forEach(checkToken);
    const items = splitItems(expandBetween(tokens));
    return uniqueSorted(items.reduce((all, item) => all.concat(itemDays(item)), []));
  }

  function dayIndex(token) {
    if (DAY_ALIASES.has(token)) return DAY_ALIASES.get(token);
    const singular = token.endsWith('s') ? token.slice(0, -1) : '';
    return DAY_ALIASES.has(singular) ? DAY_ALIASES.get(singular) : -1;
  }

  function isKnownToken(token) {
    return dayIndex(token) >= 0 || GROUPS.has(token) || RANGE_WORDS.has(token) || token === 'and' || token === 'between';
  }

  function checkToken(token) {
    if (!isKnownToken(token)) fail(unknownMessage(token));
  }

  function unknownMessage(token) {
    if (COMMAND_WORDS.has(token)) return 'Send one command per message.';
    if (/\d/.test(token) || DATE_WORDS.has(token) || RELATIVE_WORDS.has(token)) {
      return `"${token}" refers to a date outside the simulated data. Only the fixed historic week, Monday to Sunday, is available.`;
    }
    return `Unknown day or word "${token}". Use Monday to Sunday (or Mon, Tue, ...), "weekdays", "weekend" or "the full week".`;
  }

  function expandBetween(tokens) {
    const at = tokens.indexOf('between');
    if (at < 0) return tokens;
    if (at !== 0 || tokens.length !== 4 || tokens[2] !== 'and') fail('Use "between" as in "between Monday and Thursday".');
    return [tokens[1], 'to', tokens[3]];
  }

  function splitItems(tokens) {
    const items = [[]];
    tokens.forEach((token) => (token === 'and' ? items.push([]) : items[items.length - 1].push(token)));
    if (items.some((item) => item.length === 0)) fail('The list has a missing day next to "and" or a comma.');
    return items;
  }

  function itemDays(item) {
    if (item.length === 1) return singleDays(item[0]);
    if (item.length === 3 && RANGE_WORDS.has(item[1])) return spanDays(item[0], item[2]);
    return fail(`Could not read "${item.join(' ')}". Use one day, a span such as "Monday to Thursday", or a list such as "Mon, Wed and Fri".`);
  }

  function singleDays(token) {
    if (GROUPS.has(token)) return GROUPS.get(token);
    if (dayIndex(token) >= 0) return [dayIndex(token)];
    return fail(`"${token}" needs a day on each side, e.g. "Monday to Thursday".`);
  }

  function spanDays(first, last) {
    const start = dayIndex(first);
    const end = dayIndex(last);
    if (start < 0 || end < 0) fail('A span needs a single day at each end, e.g. "Monday to Thursday".');
    if (start > end) fail(reversedMessage(start, end));
    return Array.from({ length: end - start + 1 }, (_, offset) => start + offset);
  }

  function reversedMessage(start, end) {
    return `The span ${DAY_NAMES[start]} to ${DAY_NAMES[end]} runs backwards, and the week does not wrap around. ` +
      `Did you mean ${DAY_NAMES[end]} to ${DAY_NAMES[start]}?`;
  }

  function uniqueSorted(days) {
    return Array.from(new Set(days)).sort((a, b) => a - b);
  }

  /* ---------- reply ---------- */

  function reply(result, protectedDay, threshold) {
    if (!result || typeof result !== 'object' || !Array.isArray(result.days)) return 'No request result to report.';
    const risk = riskSentence(result.risk, protectedDay, threshold);
    return result.approved ? approvedReply(result, risk) : refusedReply(result, risk);
  }

  function approvedReply(result, risk) {
    const label = daysLabel(result.days);
    if (!Number.isFinite(result.average)) return `Approved for ${label}, but no average value was returned. ${risk}`;
    return `Approved · ${label}. ${result.sum}/${result.days.length} bpm (about ${result.average.toFixed(2)} bpm). ${risk}`;
  }

  function refusedReply(result, risk) {
    return `Refused · ${daysLabel(result.days)}. ${risk} ${alternativeSentence(result.alternative)}`;
  }

  function riskSentence(risk, protectedDay, threshold) {
    const subject = isDay(protectedDay) ? `Guessing risk for ${DAY_NAMES[protectedDay]}` : 'Guessing risk';
    if (!Number.isFinite(risk)) return `${subject} was not reported.`;
    if (!Number.isFinite(threshold)) return `${subject} is ${percent(risk)}.`;
    return `${subject}: ${percent(risk)}, ${risk < threshold ? 'below' : 'at or above'} your ${percent(threshold)} limit.`;
  }

  function alternativeSentence(alternative) {
    const days = Array.isArray(alternative) ? validDays(alternative) : [];
    if (days.length === 0) return 'No shorter window qualifies.';
    return `Try ${daysLabel(days)}.`;
  }

  function percent(probability) {
    const value = probability * 100;
    return `${Number(value.toFixed(value !== 0 && Math.abs(value) < 1 ? 2 : 1))}%`;
  }

  function isDay(day) {
    return Number.isInteger(day) && day >= 0 && day <= 6;
  }

  function validDays(days) {
    return uniqueSorted(days.filter(isDay));
  }

  function daysLabel(days) {
    const valid = validDays(days);
    if (valid.length === 0) return 'no valid days';
    if (valid.length === 7) return 'the full week';
    return joinList(dayRuns(valid).reduce((labels, run) => labels.concat(runLabels(run)), []));
  }

  function dayRuns(days) {
    return days.reduce((runs, day) => {
      const last = runs[runs.length - 1];
      if (last && day === last[last.length - 1] + 1) last.push(day); else runs.push([day]);
      return runs;
    }, []);
  }

  function runLabels(run) {
    if (run.length >= 3) return [`${DAY_NAMES[run[0]]} to ${DAY_NAMES[run[run.length - 1]]}`];
    return run.map((day) => DAY_NAMES[day]);
  }

  function joinList(items) {
    if (items.length <= 1) return items.join('');
    return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
  }

  function containsDays(larger, smaller) {
    return smaller.every(day => larger.includes(day));
  }

  function differenceExplanation(larger, smaller, protectedDay, earlierIsLarger) {
    const remaining = larger.filter(day => !smaller.includes(day));
    if (!remaining.includes(protectedDay)) return '';
    const earlier = earlierIsLarger ? 'earlier' : 'requested';
    const other = earlierIsLarger ? 'requested' : 'earlier';
    return `Subtracting the ${other} total (${daysLabel(smaller)}) from the ${earlier} total (${daysLabel(larger)}) leaves ${remaining.length === 1 ? DAY_NAMES[protectedDay] + ' alone' : 'one total for ' + joinList(remaining.map(day => DAY_NAMES[day]))}.`;
  }

  function compareWindows(previous, proposed, day) {
    if (containsDays(previous, proposed)) return differenceExplanation(previous, proposed, day, true);
    if (containsDays(proposed, previous)) return differenceExplanation(proposed, previous, day, false);
    return '';
  }

  function singleWindowReason(proposed, day) {
    if (!proposed.includes(day)) return `The requested days exclude ${DAY_NAMES[day]}. Under the model, daily readings are independent.`;
    return `This average combines ${DAY_NAMES[day]} with ${daysLabel(proposed.filter(value => value !== day))}.`;
  }

  function reasonForWindow(proposed, day, history, exact) {
    if (proposed.length === 1 && proposed[0] === day) return `A one-day average gives ${DAY_NAMES[day]}’s reading directly.`;
    if (history.some(row => row.join() === proposed.join())) return 'This window repeats an approved average and adds no information.';
    const difference = history.map(row => compareWindows(row, proposed, day)).find(Boolean);
    if (difference) return difference;
    return history.length ? `Across the earlier answers and this window (${daysLabel(proposed)}), ${DAY_NAMES[day]}’s reading ${exact ? 'can be calculated exactly' : 'remains uncertain'}.` : singleWindowReason(proposed, day);
  }

  function explanationInputs(result, day, limit) {
    return Array.isArray(result?.days) && result.days.length && result.days.every(isDay) &&
      isDay(day) && Number.isFinite(result.risk) && Number.isFinite(limit);
  }

  function explainDecision(result, protectedDay, threshold, exact, previousReleases) {
    if (!explanationInputs(result, protectedDay, threshold)) return 'Request an average to see the decision.';
    const history = Array.isArray(previousReleases) ? previousReleases.filter(row => Array.isArray(row) && row.length && row.every(isDay)).map(validDays) : [];
    const reason = reasonForWindow(validDays(result.days), protectedDay, history, exact);
    const comparison = result.risk < threshold ? 'below' : 'at or above';
    return `${reason} Chance of guessing ${DAY_NAMES[protectedDay]}’s reading within ±2 bpm: ${percent(result.risk)}, ${comparison} the ${percent(threshold)} limit.`;
  }

  /* ---------- help ---------- */

  function help(role) {
    if (ROLES.has(role)) return HELP_TEXT[role];
    return `${HELP_TEXT.patient} ${HELP_TEXT.clinician}`;
  }

  /* ---------- export ---------- */

  const TwinAssistant = Object.freeze({ parse, reply, help, daysLabel, percent, explainDecision });
  root.TwinAssistant = TwinAssistant;
  if (typeof module === 'object' && module && module.exports) module.exports = TwinAssistant;
})(typeof globalThis !== 'undefined' ? globalThis : this);
