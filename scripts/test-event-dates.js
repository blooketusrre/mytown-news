#!/usr/bin/env node
/* Tests for lib/event-dates.js. Run on every production build. */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { fixWeekdays } = require("../lib/event-dates");
let n = 0; const ok = (m) => { n++; console.log(`  ✓ ${m}`); };
const f = (t, ref = "2026-12-11") => fixWeekdays(t, ref).text;

assert.strictEqual(f("Wednesday, December 17", "2026-12-17"), "Thursday, December 17");
ok('the Castro Wine Walk: "Wednesday, December 17" becomes Thursday');
assert.strictEqual(f("Thursday, December 17"), "Thursday, December 17");
assert.strictEqual(fixWeekdays("Thursday, December 17", "2026-12-11").changed, false);
ok("a correct weekday is left alone");
assert.strictEqual(f("Thursday–Saturday, December 11–13"), "Friday–Sunday, December 11–13");
assert.strictEqual(f("Thu–Sat, Dec 11–13"), "Fri–Sun, Dec 11–13");
ok("both ends of a range are fixed, in the same style");
assert.strictEqual(f("Friday, December 18 – Monday, January 3", "2026-12-18"), "Friday, December 18 – Sunday, January 3");
ok("a range across the new year takes next year for January");
for (const t of ["Ongoing", "Through January 4", "Every Tuesday", "December 17", ""]) assert.strictEqual(f(t), t);
ok("text with no weekday to check is unchanged");
assert.strictEqual(f("THURSDAY, DECEMBER 12", "2026-12-12"), "SATURDAY, DECEMBER 12");
ok("capitals are kept");

// Every published event date, once corrected, names the right day.
const ROOT = path.resolve(__dirname, "..");
const MON = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
let checked = 0;
for (const slug of fs.readdirSync(path.join(ROOT, "src/content"))) {
  const dir = path.join(ROOT, "src/content", slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const file of fs.readdirSync(dir).filter((x) => /^\d{4}-\d\d-\d\d\.json$/.test(x))) {
    const issue = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    for (const ev of issue.events || []) {
      const ref = ev.startDate || issue.weekOf;
      const t = fixWeekdays(ev.date, ref).text;
      const m = /^(\w+), (\w+) (\d{1,2})$/.exec(t);
      if (!m || MON[m[2].toLowerCase()] === undefined || !ev.startDate) continue;
      const d = new Date(`${ev.startDate}T12:00:00Z`);
      if (d.getUTCMonth() !== MON[m[2].toLowerCase()] || d.getUTCDate() !== Number(m[3])) continue;
      assert.strictEqual(m[1], d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }), `${slug}/${file}: ${ev.date}`);
      checked++;
    }
  }
}
assert.ok(checked > 500, `only ${checked} event dates checked`);
ok(`${checked} published single-day event dates all name the right weekday once corrected`);
console.log(`Event dates: ${n} tests passed`);
