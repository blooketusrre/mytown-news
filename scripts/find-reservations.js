#!/usr/bin/env node
/**
 * Fill in each restaurant's reservations link from its own website
 * (December 2026).
 *
 *   node scripts/find-reservations.js                  # every edition
 *   node scripts/find-reservations.js --edition the-sunset
 *   node scripts/find-reservations.js --dry-run        # report, write nothing
 *   node scripts/find-reservations.js --recheck        # also re-read restaurants that already have one
 *
 * For every restaurant in each edition's latest issue that has a website and
 * no reservations link, it reads the home page (and the site's own
 * "Reservations" page, if the home page links to one) for a booking page on
 * OpenTable, Resy, Tock, SevenRooms or Yelp Reservations. Exactly one found:
 * it is saved as the restaurant's 'reservations', and the edition page shows
 * the calendar icon. None, or several (usually a group's site listing all its
 * restaurants): nothing is saved, and the run says so.
 *
 * No model and no web search: one ordinary page request per restaurant, so it
 * costs nothing against the API cap. The weekly run carries the directory
 * forward as it is, so a link found once stays until the next refresh.
 *
 * Runs in GitHub Actions (.github/workflows/find-reservations.yml, by hand,
 * and after every quarterly refresh), where restaurant websites are
 * reachable.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { bookingUrl } = require("../lib/booking-url");
const { bookingLinksIn, reservationsPageIn, chooseBookingLink } = require("../lib/find-booking-link");

const ROOT = path.resolve(__dirname, "..");
const CONTENT = path.join(ROOT, "src", "content");
const args = process.argv.slice(2);
const DRY = args.includes("--dry-run") || /^(1|true|yes)$/i.test(process.env.DRY_RUN || "");
const RECHECK = args.includes("--recheck");
const only = (() => { const i = args.indexOf("--edition"); return i >= 0 ? args[i + 1] : (process.env.EDITION || ""); })();

const TIMEOUT_MS = 12000;
const CONCURRENCY = 6;
// An honest name, with a page that says who we are, rather than posing as a
// browser. A site that refuses it simply gets no icon.
const UA = "Mozilla/5.0 (compatible; MyTownNewsBot/1.0; +https://mytown.news/about/)";

async function getPage(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: "follow", signal: ctl.signal,
      headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get("content-type") || "";
    if (type && !/html/i.test(type)) throw new Error(`not a web page (${type.split(";")[0]})`);
    return { html: (await res.text()).slice(0, 2_000_000), finalUrl: res.url || url };
  } finally { clearTimeout(t); }
}

async function findFor(venue) {
  const site = String(venue.website || "").trim();
  // Some listings give the booking page itself as the website.
  const direct = bookingUrl(site.replace(/^http:\/\//i, "https://"));
  if (direct) return { url: direct, from: "website" };

  const home = await getPage(site);
  let links = bookingLinksIn(home.html);
  if (!links.length) {
    const page = reservationsPageIn(home.html, home.finalUrl);
    if (page) {
      try { links = bookingLinksIn((await getPage(page)).html); } catch { /* keep none */ }
    }
  }
  return chooseBookingLink(links);
}

function latestIssueFile(slug) {
  const dir = path.join(CONTENT, slug);
  const files = fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  return files.length ? path.join(dir, files[files.length - 1]) : "";
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; await fn(items[k]); }
  }));
}

async function main() {
  const slugs = fs.readdirSync(CONTENT)
    .filter((d) => fs.statSync(path.join(CONTENT, d)).isDirectory())
    .filter((d) => !only || d === only);
  if (only && !slugs.length) { console.error(`No edition called "${only}"`); process.exit(1); }

  const totals = { checked: 0, found: 0, none: 0, several: 0, failed: 0 };
  const lines = [];

  for (const slug of slugs) {
    const file = latestIssueFile(slug);
    if (!file) continue;
    const raw = fs.readFileSync(file, "utf8");
    const issue = JSON.parse(raw);
    const list = (issue.directory && issue.directory.restaurants) || [];
    const todo = list.filter((v) => v && v.website && (RECHECK || !v.reservations));
    if (!todo.length) continue;

    let changed = 0;
    await pool(todo, CONCURRENCY, async (v) => {
      totals.checked++;
      try {
        const r = await findFor(v);
        if (r.url) {
          totals.found++;
          if (v.reservations !== r.url) { v.reservations = r.url; changed++; }
          lines.push(`  ✓ ${slug}: ${v.name} → ${r.url}`);
        } else if (r.reason === "several") {
          totals.several++;
          lines.push(`  ? ${slug}: ${v.name}: ${r.links.length} booking links on its site, none saved (${r.links.join(", ")})`);
        } else {
          totals.none++;
        }
      } catch (e) {
        totals.failed++;
        lines.push(`  ✗ ${slug}: ${v.name}: could not read ${v.website} (${e.name === "AbortError" ? "timed out" : e.message})`);
      }
    });

    if (changed && !DRY) {
      // Same form as the weekly run writes (2 spaces, no final newline), so
      // the diff shows only the added links.
      fs.writeFileSync(file, JSON.stringify(issue, null, 2) + (raw.endsWith("\n") ? "\n" : ""), "utf8");
    }
    console.log(`${slug}: ${changed} link${changed === 1 ? "" : "s"} ${DRY ? "would be " : ""}added (${path.relative(ROOT, file)})`);
  }

  lines.sort().forEach((l) => console.log(l));
  const summary = `Restaurants checked: ${totals.checked}. Booking link found: ${totals.found}. ` +
    `None on their site: ${totals.none}. Several (left out): ${totals.several}. Site unreadable: ${totals.failed}.` +
    (DRY ? " Dry run: nothing written." : "");
  console.log(`\n${summary}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `## Reservations links\n\n${summary}\n\n\`\`\`\n${lines.join("\n")}\n\`\`\`\n`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
