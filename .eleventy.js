const fs   = require("fs");
const path = require("path");
const { globSync } = require("glob");

module.exports = function (eleventyConfig) {

  // ── Passthrough copies ──────────────────────────────────────────────
  eleventyConfig.addPassthroughCopy("src/assets");

  // ── Shortcodes ──────────────────────────────────────────────────────
  // Inline the brand mark straight from the asset file rather than pasting a
  // second copy of the paths into a template. Duplicated artwork is how the
  // share card ended up still showing the old logo after the mark changed —
  // there is exactly one source of this shape and this reads from it.
  // The wordmark, "MyTown.news™", from one place (December 2026; it was
  // "My Town News" with a gold "News"). The gold dot is what splits "MyTown"
  // from "news"; the ™ takes the colour of the text around it. Screen
  // readers get the name as written.
  eleventyConfig.addShortcode("wordmark", () =>
    '<span class="wordmark">MyTown<span class="wordmark__dot">.</span>news' +
    '<sup class="tm" aria-label="trademark">™</sup></span>');

  eleventyConfig.addShortcode("inlineMark", () => {
    const svg = fs.readFileSync(
      path.join(__dirname, "src/assets/img/mark-mono.svg"), "utf8");
    return svg
      .replace(/<title[\s\S]*?<\/title>\s*/g, "")   // the link carries the label
      .replace(/<desc[\s\S]*?<\/desc>\s*/g, "")
      .replace(/\s*role="img"\s*/, " ")
      .replace(/\s*aria-labelledby="[^"]*"/, "")
      .replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
  });

  // Weather icons as inline SVG rather than emoji: emoji render differently on
  // every platform and at sizes we cannot control, and a forecast row wants
  // one consistent visual weight.
  const { weatherSvg } = require("./lib/weather-icons");
  const { bookingUrl } = require("./lib/booking-url");
  // Event weekdays recomputed from the date at render time too, so issues
  // published before the pipeline did it (December 2026) are right on the
  // site as well. See lib/event-dates.js.
  const { fixWeekdays } = require("./lib/event-dates");
  eleventyConfig.addFilter("fixWeekdays", (text, ref) => fixWeekdays(text, ref).text);
  eleventyConfig.addFilter("bookingUrl", (u) => bookingUrl(u));
  eleventyConfig.addShortcode("weatherIcon", (cond) => weatherSvg(cond));
  // One-colour line icons (December 2026): event kinds, directory sections
  // and the reservations calendar. See lib/line-icons.js.
  const { lineIconSvg, eventIconKey, cuisineIconKey } = require("./lib/line-icons");
  eleventyConfig.addShortcode("lineIcon", (name, cls) =>
    lineIconSvg(name, `class="${cls || "line-icon"}" aria-hidden="true" focusable="false"`));
  eleventyConfig.addFilter("eventIconKey", (ev) => eventIconKey(ev));
  eleventyConfig.addFilter("cuisineIconKey", (g) => cuisineIconKey(g));

  // ── Filters ─────────────────────────────────────────────────────────
  eleventyConfig.addFilter("weekday_short", (iso) => {
    if (!iso) return "";
    // Parse as UTC noon so a date-only string cannot slip a day either way
    // depending on where the build runs.
    const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  });

  // Date-only strings ("2026-09-11") parse as UTC midnight, which then renders
  // as the *previous* day anywhere west of Greenwich. Every issue date on the
  // site is date-only, so a build on a Pacific machine printed "Week of
  // September 10" for an issue dated the 11th — the masthead, the nav, and now
  // the weather and police lines all read one day early. Netlify builds in UTC
  // so production was right by luck, not by design.
  //
  // Anchoring at UTC noon and formatting in UTC makes it correct wherever the
  // build runs.
  eleventyConfig.addFilter("date_short", (str) => {
    if (!str) return "";
    const raw = String(str);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? new Date(`${raw}T12:00:00Z`)
      : new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", {
      month: "long", day: "numeric", year: "numeric",
      ...(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? { timeZone: "UTC" } : {}),
    });
  });

  eleventyConfig.addFilter("slugify_simple", (str) =>
    str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  );

  // Trims story body copy to a word budget, cutting at a sentence boundary
  // where possible so the excerpt reads as finished prose rather than a
  // mid-clause snap. Paragraph breaks collapse to single spaces.
  // Tokens that end in a period without ending a sentence
  const ABBREV = new Set([
    "st", "ave", "blvd", "rd", "dr", "ln", "ct", "pl", "sq", "hwy",
    "mr", "mrs", "ms", "jr", "sr", "prof", "gov", "sen", "rep", "supt",
    "inc", "co", "corp", "ltd", "no", "vs", "approx", "est", "dept",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "a.m", "p.m", "u.s",
  ]);

  eleventyConfig.addFilter("excerpt", (str, maxWords = 60) => {
    if (!str) return "";
    const text  = String(str).replace(/\s+/g, " ").trim();
    const words = text.split(" ");
    if (words.length <= maxWords) return text;

    const clipped = words.slice(0, maxWords).join(" ");

    // Walk back for a true sentence end: terminal punctuation followed by a
    // space and a capital letter, where the preceding token isn't an
    // abbreviation ("350 Bay St. inside" must not read as a sentence break).
    const re = /([.!?])\s+(?=[A-Z"“'])/g;
    let cut = -1, m;
    while ((m = re.exec(clipped)) !== null) {
      const head = clipped.slice(0, m.index);
      const prev = (head.split(/[\s(]/).pop() || "").toLowerCase();
      if (ABBREV.has(prev) || /^[a-z]$/.test(prev)) continue; // initials too
      cut = m.index;
    }

    // Only honour it if we keep most of the budget; otherwise clip and ellipse
    if (cut > clipped.length * 0.55) return clipped.slice(0, cut + 1);
    return clipped.replace(/[,;:\s]+$/, "") + "…";
  });

  // Maps a directory entry's "notable" label to a CSS modifier class
  eleventyConfig.addFilter("badgeClass", (notable) => {
    if (!notable) return "";
    if (notable === "New") return "new";
    if (notable === "Coming Soon") return "coming";
    return "landmark";
  });

  // Edition and city URLs come from lib/edition-path.js, which the pipeline
  // also imports. One implementation means a newsletter link cannot point at a
  // URL the site does not serve.
  const { editionPath, cityPath, editionsInCity } = require("./lib/edition-path");
  eleventyConfig.addFilter("editionPath", (edition, editions) => editionPath(edition, editions));
  eleventyConfig.addFilter("cityPath", (slug) => cityPath(slug));
  // Every edition in a city, live or not — the homepage shows unlaunched ones
  // as "Soon", so it cannot use the live-only editionsInCity.
  eleventyConfig.addFilter("inCity", (editions, citySlug) =>
    (editions || []).filter((e) => e && e.citySlug === citySlug));
  eleventyConfig.addFilter("editionsInCity", (editions, citySlug) => editionsInCity(editions, citySlug));

  // The story to show for a city on the national homepage: the lead story
  // from whichever of its editions published most recently.
  //
  // Returns null rather than throwing when a city has no issue yet — a town
  // in its first week has live editions and no content, and the homepage
  // should show the town without a story rather than fail to build. That is
  // not hypothetical: it is the state every new city is in on launch day.
  eleventyConfig.addFilter("cityLead", (citySlug, editions) => {
    const issues = require("./src/_data/issues.js")();
    const mine = (editions || []).filter((e) => e && e.live && e.citySlug === citySlug);

    let best = null;
    for (const edition of mine) {
      const issue = issues[edition.slug];
      const story = issue && issue.topStories && issue.topStories[0];
      if (!story || !story.headline) continue;
      // String compare is correct here: weekOf is always YYYY-MM-DD.
      if (!best || String(issue.weekOf || "") > String(best.issue.weekOf || "")) {
        best = { edition, issue, story };
      }
    }
    return best;
  });

  // Places a city on the national map, as percentages of the outline's own
  // viewBox. Percentages rather than pixels because the map is a
  // fixed-aspect-ratio box: the dots then stay put at every width with no
  // JavaScript measuring anything — which is the failure mode the Leaflet
  // neighborhood map below it has already hit twice.
  //
  // Returns null for a city outside the United States, which the template
  // treats as "do not draw" rather than writing NaN% into a style attribute.
  const { projectPercent } = require("./lib/us-projection");
  // One field from each item: editions | pluck("name"). Nunjucks has no map().
  eleventyConfig.addFilter("pluck", (list, field) =>
    (Array.isArray(list) ? list : []).map((x) => x && x[field]).filter((v) => v != null && v !== ""));

  eleventyConfig.addFilter("usPoint", (city) => {
    if (!city || !city.map) return null;
    const { lat, lng } = city.map;
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    return projectPercent(lng, lat);
  });

  // Events come back from research in the order sources were read, which on
  // the page looked arbitrary. Sorted here rather than only in the pipeline so
  // that issues published before the fix also read correctly.
  const { sortEvents } = require("./lib/event-order");
  eleventyConfig.addFilter("sortEvents", (events, weekOf) => sortEvents(events, weekOf));

  // Looks up one edition in clusters.json by slug. Nunjucks cannot assign a
  // variable from inside a {% for %} in a way that survives the loop, so a
  // filter is the practical way to reach the edition record from a template.
  eleventyConfig.addFilter("bySlug", (list, slug) => {
    if (!Array.isArray(list) || !slug) return null;
    return list.find((c) => c && c.slug === slug) || null;
  });

  // Groups an array of objects by a named key → { groupName: [items, …] }
  eleventyConfig.addFilter("groupBy", (arr, key) => {
    if (!Array.isArray(arr)) return {};
    return arr.reduce((acc, item) => {
      const group = (item && item[key]) ? String(item[key]).trim() : "Other";
      if (!acc[group]) acc[group] = [];
      acc[group].push(item);
      return acc;
    }, {});
  });

  // ── Global data ─────────────────────────────────────────────────────
  // Twelve hardcoded per-edition globals used to live here, one line each,
  // of which exactly one was ever read by a template — and one of those
  // twelve pointed at "civic-center-hayes-valley", an edition that was split
  // in two on 2026-08-21 and has not existed since. Dead code that looks like
  // configuration is how a reader ends up on a page nobody meant to ship.
  //
  // src/_data/issues.js now loads every edition's latest issue in one pass,
  // keyed by slug. The homepage's featured story reads from it by name.
  eleventyConfig.addGlobalData("featuredIssue", () => {
    const issues = require("./src/_data/issues.js")();
    return issues["north-waterfront"] || null;
  });

  // ── Collection: all cluster issues for archive ───────────────────────
  eleventyConfig.addCollection("allIssues", () => {
    const pattern = path.join(__dirname, "src/content/**/*.json");
    const files = globSync(pattern).sort().reverse();
    return files.map((f) => {
      const data = require(f);
      const parts = f.split(path.sep);
      const cluster = parts[parts.length - 2];
      const filename = parts[parts.length - 1].replace(".json", "");
      return { ...data, clusterSlug: cluster, weekOf: filename, filePath: f };
    });
  });

  // ── Config ───────────────────────────────────────────────────────────
  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    templateFormats: ["njk", "html", "md"],
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
};
