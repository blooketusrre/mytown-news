/**
 * Correct the weekday names in an event's display date.
 *
 * The research model writes the display string itself — "Wednesday,
 * December 17" — and works the weekday out in its head. It is often wrong:
 * in the issues published up to December 2026, roughly one weekday in ten
 * named the wrong day (December 17, 2026 is a Thursday; the Castro & Noe
 * Valley newsletter of 11 December said Wednesday). The month and day are
 * copied from the source and are reliable; the weekday is arithmetic, so it
 * is recomputed here rather than trusted.
 *
 * Handles the forms the pipeline produces:
 *   "Thursday, December 17"            → one day
 *   "Thursday–Saturday, December 17–19" and "Thu–Sat, Dec 17–19"
 *   "Friday, December 18 – Sunday, January 3"
 * keeping each name's own style (full or abbreviated). Text it cannot read
 * is returned unchanged; "Ongoing", "Through January 4" and so on have no
 * weekday to fix.
 *
 * The year comes from the event's startDate when there is one, otherwise from
 * the issue's week: a "January 3" in an issue dated in December is next year.
 */
"use strict";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7,
  september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
};
const DAY_RE = "(Sun(?:day)?|Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?)\\.?";
const MON_RE = "(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\.?";
const DASH = "\\s*(?:–|—|-|to|through)\\s*";

// "Thu–Sat, Dec 17–19" (a range of days within one month)
const RANGE = new RegExp(`\\b${DAY_RE}${DASH}${DAY_RE},?\\s+${MON_RE}\\s+(\\d{1,2})${DASH}(\\d{1,2})\\b`, "gi");
// What comes just before the second weekday of such a range: "Thu–"
const RANGE_HEAD = new RegExp(`\\b${DAY_RE}${DASH}$`, "i");
// "Thursday, December 17"
const SINGLE = new RegExp(`\\b${DAY_RE},?\\s+${MON_RE}\\s+(\\d{1,2})\\b`, "gi");

/** The weekday name for a date, in the same style as `like`. */
function nameLike(like, dayIndex) {
  const full = DAYS[dayIndex];
  const bare = like.replace(/\.$/, "");
  let out = bare.length >= 6 ? full : full.slice(0, Math.max(3, bare.length));
  if (/^[A-Z]+$/.test(bare)) out = out.toUpperCase();
  else out = out[0].toUpperCase() + out.slice(1);
  return like.endsWith(".") ? out + "." : out;
}

function yearFor(month, day, ref) {
  // The occurrence of month/day nearest the reference date.
  const r = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate());
  let best = null;
  for (const y of [ref.getUTCFullYear() - 1, ref.getUTCFullYear(), ref.getUTCFullYear() + 1]) {
    const t = Date.UTC(y, month, day);
    if (best === null || Math.abs(t - r) < Math.abs(best.t - r)) best = { y, t };
  }
  return best.y;
}

function weekday(y, month, day) {
  const d = new Date(Date.UTC(y, month, day));
  return d.getUTCMonth() === month ? d.getUTCDay() : null;   // null for "February 30"
}

/**
 * @param {string} text   the event's display date
 * @param {string} refIso the event's startDate, or the issue's weekOf
 * @returns {{ text: string, changed: boolean }}
 */
function fixWeekdays(text, refIso) {
  const src = String(text || "");
  const ref = new Date(`${String(refIso || "").slice(0, 10)}T12:00:00Z`);
  if (!src || Number.isNaN(ref.getTime())) return { text: src, changed: false };

  let out = src.replace(RANGE, (all, d1, d2, mon, n1, n2) => {
    const m = MONTHS[mon.toLowerCase().replace(/\.$/, "")];
    if (m === undefined) return all;
    const y = yearFor(m, Number(n1), ref);
    const w1 = weekday(y, m, Number(n1)), w2 = weekday(y, m, Number(n2));
    if (w1 === null || w2 === null) return all;
    return all.replace(d1, nameLike(d1, w1)).replace(new RegExp(`(${DASH})${d2.replace(".", "\\.")}`, "i"), (s, dash) => dash + nameLike(d2, w2));
  });
  out = out.replace(SINGLE, (all, d, mon, n, offset, str) => {
    // The second day of a range ("Fri–Sun, Dec 11–13") is not a date of its
    // own: it was handled above.
    if (RANGE_HEAD.test(str.slice(0, offset))) return all;
    const m = MONTHS[mon.toLowerCase().replace(/\.$/, "")];
    if (m === undefined) return all;
    const w = weekday(yearFor(m, Number(n), ref), m, Number(n));
    return w === null ? all : all.replace(d, nameLike(d, w));
  });
  return { text: out, changed: out !== src };
}

/** Fix every event in an issue in place; returns a list of what changed. */
function fixEventWeekdays(issue) {
  const log = [];
  for (const ev of (issue && issue.events) || []) {
    if (!ev || !ev.date) continue;
    const { text, changed } = fixWeekdays(ev.date, ev.startDate || issue.weekOf);
    if (changed) { log.push(`${ev.title}: "${ev.date}" → "${text}"`); ev.date = text; }
  }
  return log;
}

module.exports = { fixWeekdays, fixEventWeekdays };
