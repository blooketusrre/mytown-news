#!/usr/bin/env node
/**
 * MyTown.news — post-build verification
 *
 * Eleventy v3 skips a template when it throws and still exits 0, so a broken
 * page ships as a "successful" deploy. That is exactly how the homepage went
 * missing on 2026-08-06: the build log read "Wrote 17 files" instead of 18 and
 * nothing flagged it.
 *
 * This script asserts every page we expect actually exists and has real
 * content, then exits non-zero so Netlify fails the deploy loudly.
 *
 * Usage:  node scripts/verify-build.js [outputDir]
 */

"use strict";

const fs   = require("fs");
const path = require("path");

const ROOT     = path.resolve(__dirname, "..");
const { editionPath } = require("../lib/edition-path");
const OUT      = path.resolve(ROOT, process.argv[2] || "_site");
const CLUSTERS = path.join(ROOT, "src", "_data", "clusters.json");

/* Pages that must exist on every build, independent of cluster config. */
const STATIC_PAGES = [
  "index.html",
  "about/index.html",
  "advertise/index.html",
  "privacy/index.html",
  "submit-tip/index.html",
  "subscribe/index.html",
  "subscribed/index.html",
  "confirmed/index.html",   // Buttondown's confirmation redirect points here
];

/* Assets that must have been copied through. */
const ASSETS = [
  "assets/css/main.css",
];

/* A rendered page shorter than this is almost certainly a broken shell. */
const MIN_BYTES = 500;


/* ── Contrast (WCAG relative luminance) ────────────────────────────────── */
function srgb(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function luminance(hex) {
  const h = String(hex || "").replace("#", "");
  if (h.length !== 6) return null;
  const [r, g, b] = [0, 2, 4].map((i) => srgb(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const NAVY = "#1a2744";
const AA = 4.5;

const errors   = [];
const warnings = [];

function check(relPath, label) {
  const abs = path.join(OUT, relPath);
  if (!fs.existsSync(abs)) {
    errors.push(`MISSING  ${relPath}${label ? `  (${label})` : ""}`);
    return;
  }
  const size = fs.statSync(abs).size;
  if (size < MIN_BYTES) {
    errors.push(`TOO SMALL  ${relPath} — ${size} bytes${label ? `  (${label})` : ""}`);
  }
}

/* ── Run ──────────────────────────────────────────────────────────────── */

if (!fs.existsSync(OUT)) {
  console.error(`\n✗ Build verification failed: output directory not found: ${OUT}\n`);
  process.exit(1);
}

STATIC_PAGES.forEach((p) => check(p));
ASSETS.forEach((p) => check(p));

let liveCount = 0;
try {
  const clusters = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"));
  clusters.forEach((c) => {
    if (!c.live) return;
    liveCount++;
    check(path.join(editionPath(c, clusters), "index.html"), c.name);
  });
} catch (e) {
  errors.push(`Could not read or parse ${path.relative(ROOT, CLUSTERS)}: ${e.message}`);
}

const liveCityCount = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8"))
      .filter((c) => c.live).length;
  } catch { return 0; }
})();

/* The homepage is the page that broke before — sanity-check its guts, not
   just its size, so an empty-but-large shell still trips the guard. */
const homepage = path.join(OUT, "index.html");
if (fs.existsSync(homepage)) {
  const html = fs.readFileSync(homepage, "utf8");
  // Was '#neighborhoods', San Francisco's map section, until the homepage
  // became national. '#editions' is the section the nav points at and the one
  // that answers "is there one for me?".
  if (!/id="editions"/.test(html)) {
    errors.push('index.html is missing the "#editions" section');
  }
  // The per-city "Editor's Picks" cards were removed in the November 2026
  // redesign (a Heber City reader has no use for a San Francisco lead story),
  // so there is no longer a card count to check. The map, below, is what
  // lists every live city now, and its own checks cover that.
  if (/class="city-pick"/.test(html)) {
    errors.push("the per-city Editor's Picks cards are back on the homepage — removed in the November 2026 redesign");
  }
}

/* ── Every edition page must name the neighborhoods it covers ─────────────
 * A reader arriving from search knows their own neighborhood, not our name
 * for the group it belongs to. Someone in Telegraph Hill has no way to guess
 * they want "North Waterfront".
 *
 * The masthead had a line for this from the start, but it rendered
 * issue.neighborhoods — a field the pipeline's JSON schema never asked for.
 * It was empty on all thirteen editions for months. An empty <p> looks
 * exactly like a design choice, so nothing surfaced it.
 *
 * Checking the rendered page for the actual neighborhood names is the only
 * version of this check that would have caught that: the element existed,
 * the template was "correct", and only the output was wrong.
 */
try {
  const all      = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"));
  const editions = all.filter((c) => c.live);
  let checked = 0;
  editions.forEach((c) => {
    const f = path.join(OUT, editionPath(c, all), "index.html");
    if (!fs.existsSync(f)) return;              // already reported as MISSING
    // Compare on decoded text: Nunjucks escapes the apostrophe in
    // "Fisherman's Wharf" to &#39;, and curly vs straight quotes differ
    // between the data file and the rendered page.
    const norm = (s) => s
      .replace(/&amp;/g, "&")
      .replace(/&#0*39;|&#x0*27;|&apos;|[’‘]/gi, "'")
      .replace(/&quot;|[“”]/g, '"');
    const html = norm(fs.readFileSync(f, "utf8"));
    const missing = (c.neighborhoods || []).filter((n) => !html.includes(norm(n)));
    if (missing.length) {
      errors.push(
        `${c.slug}/index.html never names ${missing.join(", ")} — ` +
        `a reader who lives there cannot tell this is their edition`
      );
    } else {
      checked++;
    }
  });
  if (checked) console.log(`  Coverage: ${checked} edition pages name their neighborhoods`);
} catch (e) {
  errors.push(`Could not check edition coverage lines: ${e.message}`);
}

// Hub pages count too: a multi-edition city adds one page that is not an
// edition and not a static page.
const hubCount = (() => {
  try {
    const { citiesNeedingHub } = require("../lib/edition-path");
    return citiesNeedingHub(
      JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8")),
      JSON.parse(fs.readFileSync(CLUSTERS, "utf8"))
    ).length;
  } catch { return 0; }
})();
const expected = STATIC_PAGES.length + liveCount + hubCount;
const actual   = expected - errors.filter((e) => e.startsWith("MISSING")).length;


/* ── Single source of truth for edition data ───────────────────────────── */
// pipeline/clusters/*.json used to define editions a second time, with
// different key names. The two drifted, and a colour changed in one place
// silently disagreed with the other for a week. Fail loudly if it returns.
if (fs.existsSync(path.join(ROOT, "pipeline", "clusters"))) {
  errors.push(
    "pipeline/clusters/ exists again — edition data must live only in " +
    "src/_data/clusters.json. Two definition files drift silently."
  );
}

const cssPath = path.join(OUT, "assets", "css", "main.css");
if (fs.existsSync(cssPath) && /\[data-cluster="[\w-]+"\]\s*\{[^}]*--accent:/.test(fs.readFileSync(cssPath, "utf8"))) {
  errors.push(
    "main.css hardcodes [data-cluster] accent tokens — they are generated " +
    "into base.njk from clusters.json. Two sources of colour will drift."
  );
}

/* ── Accent contrast, per edition ──────────────────────────────────────── */
// A single hue cannot stay legible on both a white card and the navy band.
// Ten of the original twelve editions failed AA here before anyone looked.
try {
  const editions = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"));
  editions.filter((c) => c.live).forEach((c) => {
    const need = ["accent", "accentOnDark", "accentBtn", "accentInk"];
    const gaps = need.filter((k) => !/^#[0-9a-fA-F]{6}$/.test(c[k] || ""));
    if (gaps.length) {
      errors.push(`${c.slug}: missing or malformed ${gaps.join(", ")}`);
      return;
    }
    const onDark = contrast(c.accentOnDark, NAVY);
    const onBtn  = contrast(c.accentInk, c.accentBtn);
    if (onDark < AA) {
      errors.push(`${c.slug}: accentOnDark ${c.accentOnDark} is ${onDark.toFixed(2)}:1 on navy — needs ${AA}:1`);
    }
    if (onBtn < AA) {
      errors.push(`${c.slug}: accentInk on accentBtn is ${onBtn.toFixed(2)}:1 — needs ${AA}:1`);
    }
    if (!c.map || typeof c.map.lat !== "number" || typeof c.map.lng !== "number") {
      errors.push(`${c.slug}: missing map coordinates — the maps are built from these`);
    }
  });
  console.log(`  Contrast: ${editions.filter((c) => c.live).length} live editions checked against WCAG AA`);
} catch (e) {
  errors.push(`Could not check edition data: ${e.message}`);
}

/* ── "Cluster" is an internal word ────────────────────────────────────────
 * We group neighborhoods into editions and call them clusters in the code.
 * Readers have never heard the term. It leaked into the subscribe page, the
 * about page, the homepage, the empty-edition state, and nine published
 * story bodies before anyone noticed — the last of those because the word
 * sat in the pipeline's system prompt, so Claude reasonably wrote it into
 * prose ("the Marina cluster", "two of the cluster's biggest venues").
 *
 * The ordinary English sense is fine — "a cluster of galleries" is good
 * writing. What we ban is using it as a label for one of our own coverage
 * areas, which in practice always looks like "the/this <something> cluster".
 * Matching that shape keeps the innocent usage legal.
 *
 * Templates are an error: we write them once and control every word.
 * Generated content is a warning: a Friday deploy should not fail because a
 * story legitimately described a cluster of restaurants, and the real
 * defence there is the prompt rule, not this check.
 */
{
  /* Our jargon has a specific grammatical shape: "cluster" is the head noun,
   * introduced by a determiner and modified by at most a few words naming the
   * place — "the Marina cluster", "this cluster", "the Bayview and Excelsior
   * cluster", "the city's neighborhood clusters".
   *
   * The innocent sense looks different: "a cluster of galleries" takes the
   * article "a" and is followed by "of". Excluding those two, and refusing to
   * cross punctuation, separates the cases. An earlier, looser version
   * flagged "walked through the North Waterfront, past a cluster of
   * galleries", which is perfectly good writing.
   */
  const JARGON = /\b(?:this|that|these|those|the|our|each|every)\s+(?:(?!an?\b)[\w'’&.-]+\s+){0,3}clusters?\b(?!\s+of\b)/i;

  const templates = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "content") walk(p); }
      else if (e.name.endsWith(".njk")) templates.push(p);
    }
  })(path.join(ROOT, "src"));
  templates.push(path.join(ROOT, "pipeline", "generate-issue.js"));

  // Blank out a region while preserving newlines, so reported line numbers
  // still point at the right place in the real file.
  const blank = (src, re) => src.replace(re, (m) => m.replace(/[^\n]/g, " "));

  templates.forEach((f) => {
    let src = fs.readFileSync(f, "utf8");
    // Comments and developer-facing notes may say "cluster" freely — the
    // concept still exists in the code, it just never reaches a reader.
    src = blank(src, /wording-check:\s*off[\s\S]*?wording-check:\s*on/g);
    src = blank(src, /\{#[\s\S]*?#\}/g);      // Nunjucks comments
    src = blank(src, /\/\*[\s\S]*?\*\//g);    // JS block comments
    src = blank(src, /^\s*\/\/.*$/gm);        // JS line comments

    src.split("\n").forEach((line, i) => {
      if (line.includes("${")) return;        // template interpolation is code
      const m = line.match(JARGON);
      if (m) {
        errors.push(`${path.relative(ROOT, f)}:${i + 1} says "${m[0].trim()}" — "cluster" is internal jargon, say "edition" or name the neighborhoods`);
      }
    });
  });

  const contentDir = path.join(ROOT, "src", "content");
  if (fs.existsSync(contentDir)) {
    let hits = 0;
    fs.readdirSync(contentDir).forEach((slug) => {
      const d = path.join(contentDir, slug);
      if (!fs.statSync(d).isDirectory()) return;
      fs.readdirSync(d).filter((f) => f.endsWith(".json")).forEach((f) => {
        const m = fs.readFileSync(path.join(d, f), "utf8").match(JARGON);
        if (m) { hits++; warnings.push(`${slug}/${f} says "${m[0].trim()}" — reader-facing jargon`); }
      });
    });
    if (!hits) console.log("  Wording: no reader-facing use of \"cluster\"");
  }
}

/* ── The map must not depend on a tile server that can turn itself off ────
 * On 2026-08-29 CARTO began requiring an API key for raster basemaps and
 * watermarked unauthenticated tiles with "API KEY REQUIRED". The homepage map
 * broke across every device with no change on our side and no warning — a
 * third party's pricing decision defacing the front page.
 *
 * This checks the built output rather than the template, because the failure
 * was in what shipped, and lists providers deliberately rather than by
 * pattern: adding one should be a decision, not a typo.
 */
try {
  // The Leaflet map lives on the city hub, not the homepage. It moved there on
  // 2026-09-12 when the homepage became national: a city's own map belongs on
  // the city's own page, and the homepage now carries the keyless US outline
  // instead. These guards followed it rather than being deleted — every one of
  // them describes a failure that actually happened.
  const hubPath = (() => {
    try {
      const { citiesNeedingHub } = require("../lib/edition-path");
      const hubs = citiesNeedingHub(
        JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8")),
        JSON.parse(fs.readFileSync(CLUSTERS, "utf8")));
      return hubs.length ? path.join(OUT, hubs[0].slug, "index.html") : null;
    } catch { return null; }
  })();
  const home = hubPath && fs.existsSync(hubPath) ? fs.readFileSync(hubPath, "utf8") : "";
  if (home) {
    const BANNED = [
      ["cartocdn.com", "CARTO now watermarks keyless raster tiles and is retiring them"],
      ["api.mapbox.com", "Mapbox requires a token and bills per load"],
      ["tiles.stadiamaps.com", "Stadia requires a registered domain"],
      ["maps.googleapis.com", "Google Maps requires a billed API key"],
    ];
    BANNED.forEach(([host, why]) => {
      if (home.includes(host)) {
        errors.push(`city hub map loads tiles from ${host} — ${why}`);
      }
    });
    const tile = home.match(/L\.tileLayer\('([^']+)'/);
    if (!tile) {
      errors.push("the city hub has no tileLayer — the neighborhood map would render blank");
    } else if (!/tile\.openstreetmap\.org/.test(tile[1])) {
      warnings.push(`city hub map uses an unreviewed tile source: ${tile[1]}`);
    }
    // Leaflet must be served by us. On a third-party CDN, a content blocker
    // or an outage that drops only leaflet.css leaves the map "working" while
    // every tile becomes a static block image: the container's scrollHeight
    // goes from 670px to 2,173px and the map appears to run southward off the
    // city into open ocean. A friend of Brian's hit exactly this on a phone on
    // 3 September 2026.
    if (/unpkg\.com|cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet|cdn\.jsdelivr\.net.*leaflet/.test(home)) {
      errors.push("the city hub loads Leaflet from a CDN — serve it from /assets/vendor/leaflet/ so a blocked stylesheet cannot break the map");
    }
    ["assets/vendor/leaflet/leaflet.js", "assets/vendor/leaflet/leaflet.css"].forEach((f) => {
      if (!fs.existsSync(path.join(OUT, f))) errors.push(`MISSING  ${f} — the city hub map has no script or stylesheet to load`);
    });
    // A broken map must remove itself rather than sit between the reader and
    // the neighborhood list, which is the actual navigation.
    if (!/typeof L === 'undefined'/.test(home)) {
      errors.push("the city hub does not check that Leaflet loaded — a failed script would leave an empty bordered box");
    }
    /* The view must be computed from the markers, not hardcoded.
   *
   * It opened at a fixed zoom 12 on the city's own coordinates. For San
   * Francisco that happened to work; for Ellis County, whose three editions
   * span 25.7 km against the ~22.5 km that zoom shows, two of the three dots
   * fell outside the frame — and the centre was the county seat rather than
   * the middle of the markers, so the one dot that was visible sat dead
   * centre while the others hid off the edges.
   *
   * A fixed zoom is wrong for every city that is not the one it was tuned
   * for, and silently: the map renders, the guard passes, and a reader
   * concludes there is one edition. */
  if (!/fitBounds/.test(home)) {
    errors.push(
      "the city hub map no longer fits its view to the editions — a fixed zoom " +
      "leaves markers outside the frame on any city wider than the one it was tuned for"
    );
  }
  // A bounds computed against the wrong container size yields the wrong zoom,
  // so the fit has to follow every re-measure.
  if (/invalidateSize/.test(home) && !/invalidateSize\(\);\s*fitToEditions\(\)/.test(home)) {
    errors.push(
      "the city hub re-measures the map without re-fitting it — the zoom would " +
      "be computed against a stale container size"
    );
  }

  // A check that deletes the map must test the failure it names. It used to
  // infer a missing stylesheet from the container being >1.5× its height,
  // which whole-tile overhang trips on ~41% of loads at phone height — the
  // map flashed up and was removed on 26 September.
  if (!/getComputedStyle\(pane\)\.position\s*!==\s*'absolute'/.test(home)) {
    errors.push("the city hub does not detect an unstyled map — stacked tiles would render as a map running off southward");
  }
  if (/scrollHeight\s*>\s*el\.clientHeight/.test(home)) {
    errors.push(
      "the city hub infers a missing stylesheet from the map's height again — whole-tile " +
      "overhang trips that on a healthy map and the check deletes it"
    );
  }
    if (!/openstreetmap\.org\/copyright/.test(home)) {
      errors.push("the city hub map is missing OpenStreetMap attribution, which their licence requires");
    }
  }
  // The list is the navigation; the map is the illustration. On one column the
  // list must come first, or a phone reader scrolls a screen and a half of
  // picture before reaching anything tappable.
  const css = fs.existsSync(path.join(OUT, "assets", "css", "main.css"))
    ? fs.readFileSync(path.join(OUT, "assets", "css", "main.css"), "utf8") : "";
  /* ── Maps on a phone ───────────────────────────────────────────────────
   * Until 2026-09-26 the rule here was the opposite: list above map on one
   * column. It was reversed on purpose, because the ZIP lookup now sits above
   * both, and the old order put San Francisco's map below fourteen cards
   * where no phone reader ever saw it. What must hold now is the order the
   * reader meets them in — ZIP, then map, then list — and that the map is
   * sized and behaves like something on a phone.
   */
  if (css && !/\.cluster-map-wrap__map\s*\{\s*order:\s*1/.test(css)) {
    errors.push("on one column the city map is no longer ordered above the edition list — on San Francisco's hub it sinks below fourteen cards");
  }
  // The phone height rule once pointed at #sf-map for two weeks after that id
  // stopped existing, and nothing noticed: it matched nothing and the map
  // stayed 480px. Check the selector names an id the hub actually renders.
  {
    const phoneRule = (css || "").match(/@media\s*\(max-width:\s*620px\)\s*\{\s*#([a-z-]+)\s*\{\s*height/);
    if (!phoneRule) {
      errors.push("there is no phone height rule for the city map — it renders at its full 480px on a phone");
    } else if (home && !home.includes(`id="${phoneRule[1]}"`)) {
      errors.push(`the phone map height rule targets #${phoneRule[1]}, which the city hub does not render — the rule matches nothing`);
    }
  }
  if (home && !/dragging:\s*!L\.Browser\.mobile/.test(home)) {
    errors.push("the city map pans on one finger on touch screens — a reader swiping past it gets stuck on the map");
  }
  // The national map on a phone: shown, with labels cut to the state.
  if (css && /@media\s*\(max-width:\s*700px\)\s*\{[^}]*\.us-map\s*\{\s*display:\s*none/.test(css)) {
    errors.push("the national map is hidden on phones again");
  }
  if (css && !/\.us-map__name\s*\{\s*display:\s*none/.test(css)) {
    errors.push("the national map keeps full city names on a phone — measured at 343px they collide and San Francisco's runs off the edge");
  }

  console.log("  Map:      self-hosted, keyless tiles; on a phone ZIP, then map, then list");
} catch (e) {
  errors.push(`Could not verify the map tiles: ${e.message}`);
}

/* ── Events must be ordered, and the nav must track the right section ─────
 * Both were reader-visible bugs found by looking at the page rather than by
 * any test: events appeared in the order research happened to produce them,
 * and clicking a nav item highlighted the previous section because the
 * scrollspy band began above where anchor jumps actually land.
 *
 * Neither has a natural output assertion — sorted output is tautological
 * once the sort is applied, and scroll position does not exist at build
 * time — so what is checked is that the fixes are still wired in.
 */
try {
  const layout = fs.readFileSync(
    path.join(ROOT, "src", "_includes", "cluster-layout.njk"), "utf8");
  const base = fs.readFileSync(
    path.join(ROOT, "src", "_includes", "base.njk"), "utf8");
  const gen = fs.readFileSync(
    path.join(ROOT, "pipeline", "generate-issue.js"), "utf8");

  if (!/issue\.events\s*\|\s*sortEvents/.test(layout)) {
    errors.push("cluster-layout.njk renders events unsorted — they arrive in research order, not date order");
  }
  // The salvage retry must declare the web_search tool. The conversation it
  // continues contains server_tool_use blocks, and the API rejects a request
  // whose history references a tool the request does not define — so calling
  // it without tools made every salvage fail on a malformed request.
  if (!/callClaude\(systemPrompt, salvageMessages, \[webSearchTool\]\)/.test(gen)) {
    errors.push(
      "the JSON salvage retry no longer declares webSearchTool — the API " +
      "rejects a continuation whose history references an undeclared tool"
    );
  }
  if (/throw err;\s*\n\s*\}\s*\n\s*\}/.test(gen) && !/Salvage attempt also failed/.test(gen)) {
    errors.push("the salvage failure is swallowed again — err2 must be reported or the real cause stays hidden");
  }
  if (!/sortEvents\(issue\.events/.test(gen)) {
    errors.push("the newsletter renders events unsorted — it would disagree with the web page");
  }
  if (/new IntersectionObserver/.test(base)) {
    errors.push(
      "base.njk is back on IntersectionObserver for scrollspy — the band " +
      "started above where anchor jumps land, so every click highlighted " +
      "the previous section"
    );
  }
  if (!/navH \+ 28/.test(base)) {
    errors.push("scrollspy reading line no longer matches scroll-padding-top (--nav-h + 28px)");
  }
  /* ── One word for the place, everywhere ────────────────────────────────
   * These checks used to require the opposite: that the headings came from
   * each city's areaNoun, and that every live city defined one. That was the
   * right instinct aimed at the wrong noun — the unit that needs a word is
   * the edition, not the city, so "in the Town" was wrong for an edition
   * covering Midlothian and Red Oak and no per-city value could fix it.
   *
   * Since 2026-09-12 both headings are the fixed word "Community". What now
   * needs guarding is that they stay fixed, that the email and the web page
   * say the same thing, and that the abandoned mechanism does not come back
   * as data nobody reads.
   */
  ["More from the Community", "Ongoing in the Community"].forEach((phrase) => {
    if (!layout.includes(phrase)) {
      errors.push(`cluster-layout.njk no longer says "${phrase}" — the section headings are fixed copy`);
    }
  });
  if (!/const areaTitle = "Community"/.test(gen)) {
    errors.push(
      'the newsletter no longer fixes its heading to "Community" — the email and ' +
      'the web page are rendered by different code and would drift apart'
    );
  }
  // Property access, not the bare word: the comments in both files explain
  // why this mechanism was removed, and a guard that forbids naming the thing
  // it is about would force those comments to be vague.
  if (/\.areaNoun\b/.test(layout) || /\.areaNoun\b/.test(gen)) {
    errors.push(
      "a per-city areaNoun is being read again — it was removed because no " +
      "single value is right for an edition spanning two towns"
    );
  }
  try {
    const cities = JSON.parse(fs.readFileSync(
      path.join(ROOT, "src", "_data", "cities.json"), "utf8"));
    // Dead configuration is worse than none: it looks like a setting that
    // does something, so the next town copies it and nobody notices it is
    // read by nothing.
    const stale = cities.filter((c) => c.areaNoun || c.areaNounPlural);
    if (stale.length) {
      errors.push(
        `cities.json still defines areaNoun/areaNounPlural for ${stale.map((c) => c.slug).join(", ")} — ` +
        `nothing reads them, and config that looks live but is not gets copied into the next town`
      );
    }
  } catch (e) {
    errors.push(`Could not check city vocabulary: ${e.message}`);
  }
  /* ── The audience is checked before the content is paid for ─────────────
   * The tag map is fetched before the generation loop and nothing between
   * there and delivery uses it, so a missing tag is knowable in the first
   * second. It was not reported until delivery — seven minutes and a full
   * edition's API spend later, on 2026-09-12.
   *
   * This asserts the check is still upstream of generateCluster. A guard on
   * the text alone would pass if someone moved it back below the loop, which
   * is the only way it can break.
   */
  {
    const checkAt = gen.indexOf("No Buttondown tag for:");
    const genAt   = gen.indexOf("await generateCluster(cluster)");
    if (checkAt === -1) {
      errors.push(
        "generate-issue.js no longer verifies Buttondown tags before generating — " +
        "a missing tag would cost a full edition of API spend to discover"
      );
    } else if (genAt !== -1 && checkAt > genAt) {
      errors.push(
        "the Buttondown tag check runs after generateCluster — it must run before, " +
        "or an untagged edition is researched in full before anyone is told"
      );
    }
    // Dropping the untagged editions rather than aborting: thirteen editions
    // that can be delivered should not be held back by one that cannot.
    if (checkAt !== -1 && !/targets = targets\.filter\(\(c\) => tagMap\[c\.slug\]\)/.test(gen)) {
      errors.push(
        "an untagged edition no longer drops out of the run — either it aborts " +
        "every edition, or it proceeds and mails the whole list"
      );
    }
  }

  /* ── The newsletter's links out ─────────────────────────────────────────
   * The email and the page are built by different code, and every link
   * between them is a hardcoded string on both sides. None of these failures
   * would break a build, a test or a send: the newsletter would simply carry
   * a link that lands nowhere, and only a reader would find out.
   */

  // Each directory anchor in the email must be a real section id on the page.
  {
    const anchors = [...gen.matchAll(/"(dir-[a-z]+)"/g)].map((m) => m[1]);
    const ids = new Set([...layout.matchAll(/dir-section--collapsible"\s+id="(dir-[a-z]+)"/g)].map((m) => m[1]));
    if (!anchors.length) {
      errors.push(
        "the newsletter no longer links to the community directory — the listings " +
        "are the basis of the marketing plan and a reader who never sees them " +
        "cannot mention them to anyone"
      );
    }
    const dangling = [...new Set(anchors)].filter((a) => !ids.has(a));
    if (dangling.length) {
      errors.push(
        `the newsletter links to ${dangling.join(", ")}, which ${dangling.length === 1 ? "is not a section" : "are not sections"} ` +
        `on the edition page — the link would land at the top and look broken`
      );
    }
  }

  // Directory sections start collapsed, so a link to one has to open it.
  if (!/openFromHash/.test(layout)) {
    errors.push(
      "the edition page no longer opens a directory section from the URL hash — " +
      "every link in the newsletter would land on a closed accordion"
    );
  }

  // Events carry sourceUrl and sourceName; the email threw both away until
  // 2026-09-12. A listing nobody can check is the one most likely to send a
  // reader to a shut door.
  if (!/>Verify/.test(gen)) {
    errors.push("the newsletter no longer offers a way to verify an event against its source");
  }

  // Every URL in an issue came from a language model reading the open web.
  if (!/function safeUrl/.test(gen)) {
    errors.push("safeUrl is gone — model-supplied URLs would reach an href unchecked");
  }
  if (/href="\$\{(?:s|ev)\.sourceUrl/.test(gen)) {
    errors.push(
      "a raw sourceUrl is interpolated into an href — it must go through safeUrl, " +
      "which is what keeps javascript: and data: out of a mailed link"
    );
  }

  /* ── Things a reader has to be able to find ─────────────────────────────
   * Each of these was reported by Brian after looking at the live site, and
   * none of them would fail a build on its own: the page renders, the guard
   * passes, and the reader simply cannot see the thing.
   */

  // The directory opened as five grey bars with nothing under them, which
  // reads as an empty section rather than a closed one.
  if (!/aria-expanded="true"\s*\n?\s*aria-controls="dir-restaurants-body"/.test(layout)) {
    errors.push(
      "the first directory section no longer opens by default — the Community " +
      "Directory renders as five collapsed bars and looks empty"
    );
  }
  // flex:1 on the title is what pushed the count and caret to the far margin.
  const mainCss = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
  if (/\.dir-section__title\s*\{[^}]*flex:\s*1\s*;/.test(mainCss)) {
    errors.push(
      ".dir-section__title is flex:1 again — that pushes the listing count and " +
      "the caret to the right margin, away from the words they belong to"
    );
  }

  // The submit used to sit below twenty edition cards.
  {
    const sub = fs.existsSync(path.join(OUT, "subscribe", "index.html"))
      ? fs.readFileSync(path.join(OUT, "subscribe", "index.html"), "utf8") : "";
    if (sub) {
      const emailAt  = sub.indexOf('id="sub-email"');
      const submitAt = sub.indexOf('id="sub-submit"');
      const firstCard = sub.indexOf('class="sub-card"');
      if (emailAt === -1 || submitAt === -1) {
        errors.push("the subscribe page is missing its email input or its submit button");
      } else if (firstCard !== -1 && submitAt > firstCard) {
        errors.push(
          "the subscribe button renders below the edition cards — at twenty " +
          "editions it is two screens down on a phone and effectively hidden"
        );
      }
    }
  }

  /* No search-citation markup in any published issue. Between August and
   * October 2026 the model's (cite index="…"> tags reached readers 381 times,
   * as literal text on the site and in the email. The pipeline now strips
   * them (lib/strip-citations.js); this catches anything that gets past it,
   * including an issue file edited or committed by hand. */
  {
    const contentDir = path.join(ROOT, "src", "content");
    const tagged = [];
    if (fs.existsSync(contentDir)) {
      for (const slug of fs.readdirSync(contentDir)) {
        const dir = path.join(contentDir, slug);
        if (!fs.statSync(dir).isDirectory()) continue;
        for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".json"))) {
          if (/<\/?cite\b/i.test(fs.readFileSync(path.join(dir, f), "utf8"))) tagged.push(`${slug}/${f}`);
        }
      }
    }
    if (tagged.length) {
      errors.push(
        `citation markup (<cite …>) in ${tagged.length} issue file(s): ${tagged.slice(0, 5).join(", ")}` +
        `${tagged.length > 5 ? "…" : ""} — readers would see the tags as text. ` +
        `Clean with lib/strip-citations.js`
      );
    }
  }

  /* The homepage slide show. Every photo must exist, and carry the credit and
   * licence the caption shows: the Creative Commons ones are only ours to use
   * with that credit visible. A photo added without them is a licence breach
   * waiting to happen, so it fails the build. */
  {
    let slides = [];
    try { slides = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "heroSlides.json"), "utf8")); }
    catch (e) { errors.push(`heroSlides.json is unreadable: ${e.message}`); }
    slides.forEach((s, i) => {
      const where = `heroSlides.json #${i + 1} (${s.place || s.file || "?"})`;
      if (!s.file || !fs.existsSync(path.join(OUT, "assets", "img", "slides", s.file))) errors.push(`${where}: image ${s.file} is not in the built site`);
      ["place", "photographer", "license", "source"].forEach((k) => { if (!s[k]) errors.push(`${where}: missing ${k}`); });
      if (/^CC BY/i.test(s.license || "") && !/^https:\/\/creativecommons\.org\/licenses\//.test(s.licenseUrl || "")) {
        errors.push(`${where}: ${s.license} needs a link to the licence`);
      }
    });
    const home = fs.existsSync(path.join(OUT, "index.html")) ? fs.readFileSync(path.join(OUT, "index.html"), "utf8") : "";
    if (slides.length && (home.match(/class="home-banner__credit/g) || []).length !== slides.length) {
      errors.push("the homepage banner does not show a credit line for every slide");
    }
    // Every Creative Commons licence must actually appear in its caption.
    slides.filter((s) => /^CC BY/i.test(s.license || "")).forEach((s) => {
      if (!home.includes(`>${s.license}</a>`)) errors.push(`the ${s.place} caption does not name its licence (${s.license}) — the licence requires it`);
    });
    if (slides.length > 1 && !/home-banner__pause/.test(home)) {
      errors.push("the homepage slide show has no pause button — moving content needs a way to stop it (WCAG 2.2.2)");
    }
  }

  /* Edition banner photos (November 2026). Each must exist and carry the
   * credit its licence needs, and the page must show it. And the date bar
   * must name the edition's own city: it said "San Francisco, CA" on every
   * edition in Utah, Virginia, Ohio and Texas until this check existed. */
  {
    let photos = {};
    try { photos = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "editionPhotos.json"), "utf8")); }
    catch (e) { errors.push(`editionPhotos.json is unreadable: ${e.message}`); }
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "clusters.json"), "utf8"));
    const cityList = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8"));
    const pageFor = (c) => {
      for (const rel of [`${c.citySlug}/${c.slug}`, c.slug, c.citySlug]) {
        const f = path.join(OUT, rel || "", "index.html");
        if (rel && fs.existsSync(f)) { const h = fs.readFileSync(f, "utf8"); if (h.includes("masthead--edition")) return h; }
      }
      return "";
    };
    Object.entries(photos).forEach(([slug, p]) => {
      const where = `editionPhotos.json "${slug}"`;
      if (!all.some((c) => c.slug === slug)) errors.push(`${where}: no edition has that slug`);
      if (!p.file || !fs.existsSync(path.join(OUT, "assets", "img", "editions", p.file))) errors.push(`${where}: image ${p.file} is not in the built site`);
      ["subject", "photographer", "license", "source"].forEach((k) => { if (!p[k]) errors.push(`${where}: missing ${k}`); });
      if (/^CC BY/i.test(p.license || "") && !/^https:\/\/creativecommons\.org\/licenses\//.test(p.licenseUrl || "")) {
        errors.push(`${where}: ${p.license} needs a link to the licence`);
      }
    });
    all.filter((c) => c.live).forEach((c) => {
      const h = pageFor(c);
      if (!h) return;
      const p = photos[c.slug];
      if (p && !h.includes(`/assets/img/editions/${p.file}`)) errors.push(`${c.name}: its banner photo is not on the page`);
      if (p && /^CC BY/i.test(p.license) && !h.includes(`>${p.license}</a>`)) errors.push(`${c.name}: the banner credit does not name its licence (${p.license})`);
      const city = cityList.find((x) => x.slug === c.citySlug);
      if (city && !h.includes(`${city.name}, ${city.state} &nbsp;·&nbsp; Free`)) {
        errors.push(`${c.name}: the date bar does not name ${city.name}, ${city.state}`);
      }
    });
  }

  // "Buttondown" means nothing to a reader; the address they will see does.
  {
    const done = fs.existsSync(path.join(OUT, "subscribed", "index.html"))
      ? fs.readFileSync(path.join(OUT, "subscribed", "index.html"), "utf8") : "";
    const doneBody = done.replace(/<script\b[\s\S]*?<\/script>/gi, "");
    if (doneBody && /Buttondown/.test(doneBody)) {
      errors.push('the subscribed page names "Buttondown" — readers have never heard of it; name the from address instead');
    }
    /* Two addresses, and the subscribed page needs the one a reader will see
     * in their From line — not the one they write to us at.
     *
     * Buttondown requires the sender to match the verified sending domain,
     * which is mail.mytown.news, so the From line can never equal the contact
     * address. This page told readers to watch for hello@mytown.news while
     * the email arrived from hello@mail.mytown.news: a reader searching their
     * inbox for the wrong string concludes it never came.
     */
    if (done) {
      const site = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "site.json"), "utf8"));
      if (!site.senderEmail) {
        errors.push("site.json has no senderEmail — the subscribed page cannot name the address mail actually arrives from");
      } else {
        if (!doneBody.includes(site.senderEmail)) {
          errors.push(
            `the subscribed page does not name ${site.senderEmail}, the address the ` +
            `confirmation email actually comes from — a reader would search for the wrong sender`
          );
        }
        if (site.email !== site.senderEmail && doneBody.includes(site.email)) {
          errors.push(
            `the subscribed page names the contact address ${site.email} where it means ` +
            `the sender address ${site.senderEmail}`
          );
        }
      }
    }
    /* A signup is not a subscription until the reader clicks the link in the
     * confirmation email; unconfirmed addresses are sent nothing. This page
     * once said "You're Subscribed", and a reader who believed it never
     * confirmed and never got an issue. It must say the step is still to do,
     * and name the spam folder, where that email most often goes. */
    if (doneBody) {
      const text = doneBody.replace(/<[^>]+>/g, " ").replace(/&rsquo;|&#39;/g, "'");
      if (/you'?re\s+subscribed/i.test(text) && !/not subscribed yet/i.test(text)) {
        errors.push(`the subscribed page tells readers "You're subscribed" — they are not until they click the confirmation link`);
      }
      if (!/confirm/i.test(text)) {
        errors.push("the subscribed page does not tell readers to confirm their email — unconfirmed signups receive nothing");
      }
      if (!/spam/i.test(text)) {
        errors.push("the subscribed page does not mention the spam folder — where most unconfirmed readers' confirmation email is sitting");
      }
    }
    /* Both signup landing pages are reached from Buttondown, often from an
     * email in a fresh tab. Without the logo linking home there is no sign
     * which site this is, or how to reach the other editions. */
    for (const page of ["subscribed", "confirmed"]) {
      const f = path.join(OUT, page, "index.html");
      const html = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
      if (html && !/<a class="site-nav__logo" href="\/"/.test(html)) {
        errors.push(`/${page}/ has no logo linking home — a reader arriving from an email cannot tell which site this is`);
      }
    }
    if (done && !/sub-onward/.test(done)) {
      errors.push("the subscribed page has no way onward — the browser back button is not navigation");
    }
  }

  // Every city hub needs the lookup, the mark and a way back to the country.
  const hubs = (() => {
    try {
      const { citiesNeedingHub } = require("../lib/edition-path");
      return citiesNeedingHub(
        JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8")),
        JSON.parse(fs.readFileSync(CLUSTERS, "utf8")));
    } catch { return []; }
  })();
  hubs.forEach((city) => {
    const f = path.join(OUT, city.slug, "index.html");
    if (!fs.existsSync(f)) return;
    const html = fs.readFileSync(f, "utf8");
    // Since November 2026 the ZIP lookup sits under the edition list, as a
    // smaller "Find by ZIP code", with the map on the left.
    const zipAt = html.indexOf('id="zip-input"');
    const listAt = html.indexOf('class="cluster-list"');
    if (zipAt === -1) {
      errors.push(`the ${city.name} hub has no ZIP lookup — it is the fastest route to an edition`);
    } else if (listAt === -1 || zipAt < listAt) {
      errors.push(`the ${city.name} hub must show the ZIP lookup under the edition list`);
    } else if (!/Find by ZIP code/.test(html)) {
      errors.push(`the ${city.name} hub's ZIP lookup should be the compact "Find by ZIP code"`);
    }
    if (!/site-nav__logo/.test(html)) {
      errors.push(`the ${city.name} hub has no brand mark or link home — nothing says it belongs to this publication`);
    }
  });

  if (/Neighborhood Directory/.test(layout) || /Neighborhood Directory/.test(gen)) {
    errors.push('"Neighborhood Directory" is back — it is the Community Directory everywhere');
  }

  /* ── Reaching the edition from the top of the email ─────────────────────
   * The only link to the full edition used to be the button at the very
   * bottom, which assumes a reader scrolls the whole newsletter before
   * deciding to. Many treat the email as a reminder to go and read.
   */
  {
    const masthead = gen.slice(gen.indexOf("<!-- Masthead -->"), gen.indexOf("<!-- Top Stories -->"));
    if (!masthead) {
      errors.push("could not find the email masthead to check its links");
    } else {
      const links = (masthead.match(/href="\$\{issueUrl\}"/g) || []).length;
      if (links < 2) {
        errors.push(
          `the email masthead has ${links} link(s) to the full edition — the logo, ` +
          `the wordmark and an explicit link should all reach it above the fold`
        );
      }
      if (!/See the full edition/.test(masthead)) {
        errors.push(
          "the email masthead has no explicit 'See the full edition' link — a linked " +
          "logo and wordmark are invisible affordances, nobody hovers a masthead"
        );
      }
      if (!/mark-email\.png/.test(masthead)) {
        errors.push("the email masthead no longer carries the brand mark");
      }
      // Images are blocked by default in most clients. The mark must never be
      // the only thing carrying the name.
      if (!/alt="MyTown.news"/.test(masthead)) {
        errors.push("the email's brand mark has no alt text — with images blocked it would be a silent gap");
      }
      // "MyTown.news" since December 2026, with only the dot in a span.
      if (!/MyTown<span[^>]*>\.<\/span>news/.test(masthead)) {
        errors.push(
          "the email wordmark is no longer live text — if it became part of the image, " +
          "a client with images off would show a masthead with no name on it"
        );
      }
      if (/<svg/.test(masthead)) {
        errors.push("inline SVG in the email masthead — no email client renders it reliably; use the hosted PNG");
      }
      // The masthead printed the raw ISO string: "Week of 2026-09-18".
      // formatWeek also anchors the date at UTC noon, which is what stops a
      // date-only string rendering as the previous day when generated
      // anywhere west of Greenwich — correct on a UTC runner by luck, wrong
      // the first time anyone runs the pipeline from a laptop.
      if (/Week of \$\{esc\(issue\.weekOf/.test(masthead)) {
        errors.push(
          "the email masthead prints the raw ISO week date — it must go through " +
          "formatWeek, which both formats it and fixes the timezone off-by-one"
        );
      }
      if (!/formatWeek/.test(gen) || !/function formatWeek/.test(fs.readFileSync(path.join(ROOT, "lib", "week.js"), "utf8"))) {
        errors.push("formatWeek is gone — the newsletter would print an unformatted date");
      }
    }

    // The mark is referenced by absolute URL, so the file has to be served.
    if (/mark-email\.png/.test(gen) && !fs.existsSync(path.join(OUT, "assets", "img", "mark-email.png"))) {
      errors.push(
        "the newsletter links to assets/img/mark-email.png but the build does not " +
        "produce it — every subscriber would see a broken image"
      );
    }

    // The footer's wordmark links to the home page. It was the text
    // "mytown.news" until December 2026; now it is the navy bar with
    // "MyTown.news™", whose dot sits in a span.
    if (!/<a href="\$\{SITE_URL\}\/"[^>]*>MyTown<span[^>]*>\.<\/span>news/.test(gen)) {
      errors.push("the wordmark in the email footer is no longer a link to mytown.news");
    }
    // Sent in Buttondown's "naked" mode (December 2026), so the email carries
    // no Buttondown footer: the unsubscribe link is ours, and without it
    // Buttondown refuses the email. scripts/test-email-links.js checks the
    // built HTML of every edition for it too.
    if (!/template: "naked"/.test(gen)) {
      errors.push("the email is no longer sent in Buttondown's naked mode — its header would repeat the edition above our masthead");
    }
    if (!/\{\{ unsubscribe_url \}\}/.test(gen) || !/You can <a href="\$\{UNSUBSCRIBE_MARK\}"/.test(gen)) {
      errors.push("the email footer has lost its unsubscribe link — required in naked mode, and by law");
    }
  }

  // The subject line duplicated the city for every town whose edition is the
  // city — "MyTown.news — Heber City Heber City".
  if (/MyTown.news — \$\{cluster\.name\} \$\{cluster\.city/.test(gen)) {
    errors.push("emailSubject concatenates name and city unconditionally — single-edition towns get their name twice");
  }
  // Two failures the first live dry run exposed, both of which looked fine.
  if (!/2 \* Math\.sqrt\(priorAvg\)/.test(
        fs.readFileSync(path.join(ROOT, "pipeline", "blotter.js"), "utf8"))) {
    errors.push("the police trend is back on a percentage threshold — at these volumes that reports noise as a fall in crime");
  }
  if (!/list\[existing\]\._added/.test(gen)) {
    errors.push("addPendingVenues can no longer tell its own carried-forward entries from research finds — a queued opening would freeze at Coming Soon");
  }
  if (!/function tidyBriefs\(/.test(gen)) {
    errors.push("tidyBriefs is gone — briefs could repeat a top story or arrive undated with nothing to catch it");
  }
  console.log("  Reading:  events sorted, scrollspy measured, headings city-aware, briefs tidied");
} catch (e) {
  errors.push(`Could not verify reading-experience fixes: ${e.message}`);
}

/* ── Phase 2: city paths, the collapse rule, and legacy redirects ─────────
 * Editions live under their city. A city with several editions gets a hub;
 * a city with one serves that edition directly at /<city>/, because a hub
 * page listing a single link is a dead click and most towns will have one
 * edition.
 *
 * The redirect check is the one that protects readers rather than tidiness:
 * every issue already mailed links to a pre-migration URL, so a missing rule
 * 404s a newsletter that is already in somebody's inbox and cannot be edited.
 */
try {
  const editions = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"));
  const cities   = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8"));
  const toml     = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  const { editionPath, isSingleEditionCity, citiesNeedingHub } = require("../lib/edition-path");

  const live = editions.filter((e) => e.live);

  live.forEach((e) => {
    if (!e.citySlug) {
      errors.push(`${e.slug}: no citySlug — every edition must belong to a city`);
      return;
    }
    if (!cities.some((c) => c.slug === e.citySlug)) {
      errors.push(`${e.slug}: citySlug "${e.citySlug}" is not in cities.json`);
      return;
    }

    const rel = editionPath(e, editions);
    if (!fs.existsSync(path.join(OUT, rel, "index.html"))) {
      errors.push(`MISSING ${rel} — ${e.slug} has no page at its city path`);
    }

    // The pre-Phase-2 URL must still resolve, forever — but only for the
    // editions that ever had one. A town launched after the migration never
    // lived at /<slug>/, so demanding a redirect for it would be noise, and
    // noise is how a real missing redirect gets waved through.
    if (!e.legacyTopLevelUrl) return;
    const legacy = new RegExp(`from\\s*=\\s*"/${e.slug}/\\*"`);
    if (!legacy.test(toml)) {
      errors.push(
        `netlify.toml has no redirect for the old /${e.slug}/ URL — ` +
        `every issue already mailed links there`
      );
    }
  });

  // Single-edition cities must not emit a redundant second level.
  cities.filter((c) => c.live).forEach((c) => {
    if (isSingleEditionCity(editions, c.slug)) {
      const only = live.find((e) => e.citySlug === c.slug);
      const redundant = path.join(OUT, c.slug, only.slug, "index.html");
      if (fs.existsSync(redundant)) {
        errors.push(
          `/${c.slug}/${only.slug}/ exists but ${c.slug} has one edition — ` +
          `it should collapse to /${c.slug}/`
        );
      }
    }
  });

  // Multi-edition cities must have a hub, and it must list every edition.
  citiesNeedingHub(cities, editions).forEach((c) => {
    const hub = path.join(OUT, c.slug, "index.html");
    if (!fs.existsSync(hub)) {
      errors.push(`MISSING /${c.slug}/ — a city with several editions needs a hub page`);
      return;
    }
    const html = fs.readFileSync(hub, "utf8");
    live.filter((e) => e.citySlug === c.slug).forEach((e) => {
      if (!html.includes(editionPath(e, editions))) {
        errors.push(`/${c.slug}/ hub does not link to ${e.slug}`);
      }
    });
  });

  const citiesNeedingHubList = (() => {
    try {
      const { citiesNeedingHub } = require("../lib/edition-path");
      return citiesNeedingHub(
        JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8")),
        JSON.parse(fs.readFileSync(CLUSTERS, "utf8")));
    } catch { return []; }
  })();

  // Buttondown tags collide within a newsletter, not across the whole product.
  const byCity = {};
  live.forEach((e) => {
    (byCity[e.citySlug] = byCity[e.citySlug] || []).push(e.slug);
  });
  Object.entries(byCity).forEach(([city, slugs]) => {
    const dupes = slugs.filter((s, i) => slugs.indexOf(s) !== i);
    if (dupes.length) errors.push(`${city}: duplicate edition slugs ${[...new Set(dupes)].join(", ")}`);
  });

  // Nothing outside a city may appear on that city's pages. The homepage and
  // the footer both looped every edition in clusters.json regardless of city,
  // so adding one Utah town put "Heber City — coming soon" on the bottom of
  // every San Francisco page and a marker on the San Francisco map.
  const homeHtml = fs.existsSync(path.join(OUT, "index.html"))
    ? fs.readFileSync(path.join(OUT, "index.html"), "utf8") : "";
  // Now checked on each city hub rather than on the homepage.
  //
  // What this guard protects is a city's own map and edition list: a Utah town
  // appearing in San Francisco's sends a reader in the Sunset to a page about
  // Midway. That content lived on the homepage until 2026-09-12 and now lives
  // at /<city>/, so the check moved with it — and improved in the move, because
  // it covers every city instead of San Francisco only.
  //
  // The homepage is deliberately national now and every city belongs on it, so
  // there is nothing left there to scope. This guard was narrowed twice while
  // it lived there — first to exclude the footer, then to exclude the national
  // map — which was the signal that it was attached to the wrong page.
  citiesNeedingHubList.forEach((city) => {
    const f = path.join(OUT, city.slug, "index.html");
    if (!fs.existsSync(f)) return;                 // already reported as MISSING
    const html = fs.readFileSync(f, "utf8");
    // What this protects is what a reader sees: the map markers and the
    // edition list. Two things on the page are national on purpose and must
    // be excluded, or the guard fires on correct behaviour — the footer,
    // which groups every live city, and any <script>, because the ZIP lookup
    // builds an index of every edition in the country. That index is the
    // whole point of a national lookup.
    //
    // This is the third time this check has been narrowed. The first two were
    // a symptom of it being attached to the homepage; this one is the right
    // distinction and should be the last: rendered content, not payload.
    const body = html
      .split(/<footer\b/i)[0]
      .replace(/<script\b[\s\S]*?<\/script>/gi, "");
    const foreign = live.filter((e) => e.citySlug !== city.slug && body.includes(e.name));
    if (foreign.length) {
      errors.push(
        `the ${city.name} hub names ${foreign.map((e) => e.name).join(", ")} — ` +
        `editions from other cities must not appear on a city's own page`
      );
    }
  });

  if (homeHtml) {
    // Unlaunched editions must not be advertised anywhere.
    const dark = editions.filter((e) => !e.live && homeHtml.includes(`${e.name} — coming soon`));
    if (dark.length) {
      errors.push(`unlaunched editions announced in the footer: ${dark.map((e) => e.name).join(", ")}`);
    }
  }

  console.log(`  Cities:   ${cities.filter((c) => c.live).length} live, ${citiesNeedingHub(cities, editions).length} with hubs, ${live.length} editions placed`);
} catch (e) {
  errors.push(`Could not verify city structure: ${e.message}`);
}

/* ── The publish pipeline must stay survivable ────────────────────────────
 * On 2026-08-28 the weekly job was cancelled at GitHub's 60-minute ceiling
 * partway through the tenth of thirteen editions. Nine finished issues were
 * on disk; zero newsletters were sent, because delivery ran in a second pass
 * that the job never reached.
 *
 * Three properties now stand between that and a repeat, and every one of
 * them is a single line that a future edit could remove without any test
 * noticing:
 *
 *   1. delivery happens per edition, not in a later phase
 *   2. fail-fast is off, so one edition cannot cancel the others
 *   3. the per-job timeout stays well under the 60-minute hard ceiling
 *   4. the script measures itself against a time budget
 */
try {
  const wf  = fs.readFileSync(
    path.join(ROOT, ".github", "workflows", "weekly-publish.yml"), "utf8");
  const gen = fs.readFileSync(
    path.join(ROOT, "pipeline", "generate-issue.js"), "utf8");

  if (!/await\s+deliverCluster\(/.test(gen)) {
    errors.push(
      "generate-issue.js no longer delivers inside the generation loop — " +
      "a run that dies early would send nothing at all"
    );
  }
  if (!/timeWarnings|TOTAL_BUDGET_MIN/.test(gen)) {
    errors.push("generate-issue.js lost its time budget — the next approach to the 60-minute ceiling would be silent");
  }
  if (!/fail-fast:\s*false/.test(wf)) {
    errors.push(
      "weekly-publish.yml no longer sets fail-fast: false — one failing " +
      "edition would cancel every other edition mid-run"
    );
  }
  const timeouts = [...wf.matchAll(/timeout-minutes:\s*(\d+)/g)].map((m) => Number(m[1]));
  if (!timeouts.length) {
    errors.push("weekly-publish.yml has no timeout-minutes — jobs would inherit the 60-minute ceiling that caused the 2026-08-28 outage");
  } else if (Math.max(...timeouts) > 45) {
    errors.push(`weekly-publish.yml has a ${Math.max(...timeouts)}-minute timeout — keep jobs well under GitHub's 60-minute hard cancel`);
  }
  if (!/matrix:\s*\n\s*edition:/.test(wf)) {
    errors.push("weekly-publish.yml is no longer split by edition — thirteen serial editions is what hit the timeout");
  }

  // ── Delivery time ────────────────────────────────────────────────────────
  // The target is when the newsletter *lands*, not when the job runs. Emails
  // are created with status "scheduled" and a publish_date of SEND_AT_UTC, so
  // every edition arrives together regardless of when its job finished.
  //
  // Two ways that quietly breaks: the scheduling disappears and delivery goes
  // back to whenever generation happened, or the cron creeps forward until the
  // run starts after the send time and every email falls back to sending late.
  if (!/status: "scheduled", publish_date/.test(gen)) {
    errors.push("generate-issue.js no longer schedules the send — delivery would drift with however long research took");
  }

  const sendAt = gen.match(/SEND_AT_UTC = \(process\.env\.SEND_AT_UTC \|\| "(\d{2}):(\d{2})"\)/);
  const cron   = wf.match(/- cron: '(\d+) (\d+) \* \* 5'/);
  if (!cron) {
    errors.push("weekly-publish.yml has no Friday cron — the newsletter would never be generated on a schedule");
  } else if (!sendAt) {
    errors.push("generate-issue.js has no SEND_AT_UTC default — the delivery time is unknowable from the code");
  } else {
    const runMin  = Number(cron[2]) * 60 + Number(cron[1]);
    const sendMin = Number(sendAt[1]) * 60 + Number(sendAt[2]);
    const lead    = sendMin - runMin;
    if (lead < 30) {
      errors.push(
        `the weekly run starts ${lead} minutes before the ${sendAt[1]}:${sendAt[2]} UTC send — ` +
        `too little slack for a queued run or a retried edition, and any overrun ` +
        `makes every email fall back to sending late`
      );
    }
    if (lead > 240) {
      warnings.push(`the weekly run starts ${lead} minutes before the send — more slack than needed`);
    }
  }

  // The retry is what turns a ~20% per-edition failure rate into under 1%.
  if (!/RESEARCH_ATTEMPTS/.test(gen) || !/researchIssue\(/.test(gen)) {
    errors.push("generate-issue.js lost its research retry — one bad response would lose an edition for the week");
  }

  // ── The weekly run must not regenerate the directory ────────────────────
  // Five directory sections dominated every weekly run's research and output
  // to re-derive addresses that had not changed. The weekly job now carries
  // the last directory forward; a separate quarterly job refreshes it.
  //
  // Two ways that silently reverts: the carry-forward disappears and every
  // week pays for the directory again, or the carry-forward stays but the
  // directory is dropped rather than copied — which would publish issues with
  // an empty Directory section and look like a design change.
  if (!/Carrying forward the directory/.test(gen)) {
    errors.push("generate-issue.js no longer carries the directory forward — every weekly run would regenerate it");
  }
  if (!/issue\.directory = JSON\.parse\(JSON\.stringify\(carried\)\)/.test(gen)) {
    errors.push("generate-issue.js does not splice the carried directory back in — issues would publish with an empty Directory");
  }

  const quarterlyPath = path.join(ROOT, ".github", "workflows", "quarterly-directory.yml");
  if (!fs.existsSync(quarterlyPath)) {
    errors.push("quarterly-directory.yml is gone — nothing would ever refresh the carried-forward directory");
  } else {
    const quarterly = fs.readFileSync(quarterlyPath, "utf8");
    if (!/fail-fast:\s*false/.test(quarterly)) {
      errors.push("quarterly-directory.yml no longer sets fail-fast: false");
    }
    const t = [...quarterly.matchAll(/timeout-minutes:\s*(\d+)/g)].map((m) => Number(m[1]));
    if (!t.length || Math.max(...t) > 45) {
      errors.push("quarterly-directory.yml timeouts are missing or too close to GitHub's 60-minute cancel");
    }
    if (!/date -u \+%-d/.test(quarterly) || !/date -u \+%-m/.test(quarterly)) {
      errors.push("quarterly-directory.yml lost its calendar check — cron ORs day-of-month with day-of-week, so it would run every Friday");
    }
  }
  if (!fs.existsSync(path.join(ROOT, "pipeline", "generate-directory.js"))) {
    errors.push("pipeline/generate-directory.js is gone — the carried directory would never be refreshed");
  }

  console.log("  Pipeline: per-edition delivery, fail-fast off, timeouts under the ceiling");
  // A directory refreshed quarterly needs a way to add a venue in between, or
  // a restaurant that opens in November waits until January.
  if (!/addPendingVenues\(issue, clusterConfig\.slug\)/.test(gen)) {
    errors.push("generate-issue.js no longer merges added-venues.json — a new venue would wait up to a quarter");
  }
  const dirScript = fs.existsSync(path.join(ROOT, "pipeline", "generate-directory.js"))
    ? fs.readFileSync(path.join(ROOT, "pipeline", "generate-directory.js"), "utf8") : "";
  if (dirScript && !/addPendingVenues\(staged, cluster\.slug\)/.test(dirScript)) {
    errors.push("the quarterly refresh does not re-apply added-venues.json — it would delete every pending entry");
  }
  try {
    const added = JSON.parse(fs.readFileSync(path.join(ROOT, "pipeline", "added-venues.json"), "utf8"));
    const SECTIONS = ["restaurants", "hotels", "shops", "artEntertainment", "gymsRecreation"];
    Object.entries(added).forEach(([slug, list]) => {
      if (slug.startsWith("_")) return;
      if (!Array.isArray(list)) { errors.push(`added-venues.json: ${slug} is not a list`); return; }
      list.forEach((v) => {
        if (!v.name) errors.push(`added-venues.json: an entry under ${slug} has no name`);
        if (!SECTIONS.includes(v.section)) {
          errors.push(`added-venues.json: "${v.name}" has section "${v.section}" — must be one of ${SECTIONS.join(", ")}`);
        }
        if (v.openingFrom && !/^\d{4}-\d{2}-\d{2}$/.test(v.openingFrom)) {
          errors.push(`added-venues.json: "${v.name}" has a malformed openingFrom`);
        }
        // A venue with neither a date nor an explicit Coming Soon would be
        // published as open on the strength of nothing.
        if (!v.openingFrom && !v.notable) {
          errors.push(`added-venues.json: "${v.name}" has no openingFrom and no notable — it would publish as open`);
        }
      });
    });
  } catch (e) {
    errors.push(`Could not check added-venues.json: ${e.message}`);
  }

  // ── Police reports ──────────────────────────────────────────────────────
  // Counts and a trend only. Individual incidents are initial reports —
  // allegations, not convictions — and at street level a single unverified one
  // sits next to somebody's address. The caveat is the difference between a
  // number and a claim, so a page that shows figures without it fails.
  if (!/fetchBlotter\(clusterConfig\)/.test(gen)) {
    warnings.push("generate-issue.js no longer fetches the police summary — the section will disappear from new issues");
  }
  try {
    const all = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"));
    // San Francisco editions only. The police summary is built from DataSF's
    // SFPD incident dataset, which has no equivalent outside the city, so an
    // edition in Ellis County or the Heber Valley legitimately has no mapping
    // and fetchBlotter returns null for it — the card simply does not render.
    // Requiring the mapping everywhere would block every launch outside SF.
    const missing = all.filter(
      (c) => c.live && c.citySlug === "san-francisco" && !(c.analysisNeighborhoods || []).length
    );
    if (missing.length) {
      errors.push(
        `no SFPD neighborhood mapping for ${missing.map((c) => c.slug).join(", ")} — ` +
        `their police summary would be silently empty`
      );
    }
    // Every mapped name must be a real DataSF analysis neighborhood, or the
    // query returns nothing and the section vanishes without an error.
    const VALID = new Set(["Bayview Hunters Point","Bernal Heights","Castro/Upper Market","Chinatown","Excelsior","Financial District/South Beach","Glen Park","Golden Gate Park","Haight Ashbury","Hayes Valley","Inner Richmond","Inner Sunset","Japantown","Lakeshore","Lincoln Park","Lone Mountain/USF","Marina","McLaren Park","Mission","Mission Bay","Nob Hill","Noe Valley","North Beach","Oceanview/Merced/Ingleside","Outer Mission","Outer Richmond","Pacific Heights","Portola","Potrero Hill","Presidio","Presidio Heights","Russian Hill","Seacliff","South of Market","Sunset/Parkside","Tenderloin","Treasure Island","Twin Peaks","Visitacion Valley","West of Twin Peaks","Western Addition"]);
    const seen = new Map();
    all.filter((c) => c.live).forEach((c) => {
      (c.analysisNeighborhoods || []).forEach((n) => {
        if (!VALID.has(n)) errors.push(`${c.slug}: "${n}" is not an SFPD analysis neighborhood`);
        if (seen.has(n)) errors.push(`"${n}" is mapped to both ${seen.get(n)} and ${c.slug} — its incidents would be counted twice`);
        seen.set(n, c.slug);
      });
    });
  } catch (e) {
    errors.push(`Could not check the police-report mapping: ${e.message}`);
  }

  // Any page showing figures must carry the caveat, and must not be listing
  // incidents at street level.
  const editionPages = JSON.parse(fs.readFileSync(CLUSTERS, "utf8"))
    .filter((c) => c.live)
    .map((c) => path.join(OUT, editionPath(c, JSON.parse(fs.readFileSync(CLUSTERS, "utf8"))), "index.html"))
    .filter((f) => fs.existsSync(f));
  editionPages.forEach((f) => {
    const html = fs.readFileSync(f, "utf8");
    if (!html.includes("blotter-card")) return;
    if (!/are unverified and are not convictions/.test(html)) {
      errors.push(`${path.relative(OUT, f)} shows police figures without the "unverified, not convictions" caveat`);
    }
    if (!/data\.sfgov\.org/.test(html)) {
      errors.push(`${path.relative(OUT, f)} shows police figures with no link to the source data`);
    }
  });

  console.log("  Directory: carried weekly, refreshed quarterly, additions merged");
  // ── Weather ─────────────────────────────────────────────────────────────
  // Per edition, not citywide: the Mission and the Outer Sunset differ by
  // 10-20°F on the same afternoon. And dated, because the page persists all
  // week while the forecast does not — an undated stale forecast is wrong
  // information rather than old information.
  if (!/fetchForecast\(clusterConfig\.map\.lat, clusterConfig\.map\.lng\)/.test(gen)) {
    warnings.push("generate-issue.js no longer fetches a per-edition forecast — a citywide one would be wrong for half the editions");
  }
  editionPages.forEach((f) => {
    const html = fs.readFileSync(f, "utf8");
    if (!html.includes("weather-band")) return;
    if (!/forecast issued/.test(html)) {
      errors.push(`${path.relative(OUT, f)} shows a forecast with no issue date — by Wednesday it is wrong, not old`);
    }
  });

  console.log("  Blotter:   counts only, mapped to SFPD neighborhoods, caveat present");
  console.log("  Weather:   per edition, dated");
} catch (e) {
  errors.push(`Could not verify the publish pipeline: ${e.message}`);
}

/* ── The national map ─────────────────────────────────────────────────────
 * Three things have to agree or every dot lands beside its city: the
 * projection in lib/us-projection.js, the viewBox of the outline SVG that
 * scripts/build-us-outline.js generated from it, and the aspect ratio of the
 * .us-map box in main.css.
 *
 * They can drift silently. Nothing throws if the outline is regenerated at a
 * new scale and the CSS is not updated — the page renders, the map looks
 * roughly like the United States, and San Francisco sits in Nevada. A reader
 * would notice before we did.
 */
try {
  const proj = require("../lib/us-projection");
  const svgPath = path.join(OUT, "assets", "img", "us-outline.svg");

  if (!fs.existsSync(svgPath)) {
    errors.push("assets/img/us-outline.svg is missing — the national map has no outline to draw");
  } else {
    const svg = fs.readFileSync(svgPath, "utf8");

    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1];
    if (vb !== proj.VIEWBOX) {
      errors.push(
        `us-outline.svg declares viewBox "${vb}" but lib/us-projection.js expects ` +
        `"${proj.VIEWBOX}" — re-run scripts/build-us-outline.js, or every city dot ` +
        `is offset from its city`
      );
    }

    // The generator stamps the projection it used into the file. This catches
    // the other half of the same mistake: changing SCALE and not regenerating.
    const stamp = (svg.match(/data-projection="([^"]+)"/) || [])[1] || "";
    const expected = `albersUsa ${proj.WIDTH}x${proj.HEIGHT}@${proj.SCALE} view ${proj.VIEWBOX}`;
    if (stamp !== expected) {
      errors.push(
        `us-outline.svg was generated with "${stamp}" but lib/us-projection.js now ` +
        `says "${expected}" — re-run scripts/build-us-outline.js`
      );
    }
  }

  // The CSS box must hold the outline's aspect ratio. Percentages are taken
  // against the viewBox, so a box of a different shape stretches the outline
  // away from the dots.
  const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf8") : "";
  const ratio = (css.match(/\.us-map\s*\{[^}]*aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)/) || []).slice(1);
  if (ratio.length !== 2) {
    errors.push(".us-map has no aspect-ratio in main.css — the outline and the dots will not line up");
  } else if (Number(ratio[0]) !== proj.VIEW_W || Number(ratio[1]) !== proj.VIEW_H) {
    errors.push(
      `.us-map aspect-ratio is ${ratio[0]}/${ratio[1]} but the map's viewBox is ` +
      `${proj.VIEW_W}×${proj.VIEW_H} — the outline is stretched relative to the dots`
    );
  }

  // Golden values. Not a restatement of the arithmetic — these are the
  // published positions of two real cities a long way apart, so any change to
  // the projection or the viewBox moves at least one of them.
  const golden = [
    ["San Francisco", -122.4194, 37.7749, 12.98, 43.38],
    ["Staunton",       -79.0717, 38.1496, 80.00, 47.42],
  ];
  golden.forEach(([name, lng, lat, left, top]) => {
    const p = proj.projectPercent(lng, lat);
    if (!p) {
      errors.push(`the national map projects ${name} to nowhere — it should be on the map`);
      return;
    }
    if (Math.abs(p.left - left) > 0.05 || Math.abs(p.top - top) > 0.05) {
      errors.push(
        `the national map moved ${name} to ${p.left.toFixed(2)}%, ${p.top.toFixed(2)}% ` +
        `(was ${left}%, ${top}%) — if the projection changed on purpose, update these ` +
        `values and re-run scripts/build-us-outline.js`
      );
    }
  });

  // Live cities only. A dot is a promise, and the footer already forbids
  // advertising an edition that has not launched.
  const cities = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8"));
  const liveCities = cities.filter((c) => c.live);
  const homeHtml2 = fs.existsSync(path.join(OUT, "index.html"))
    ? fs.readFileSync(path.join(OUT, "index.html"), "utf8") : "";
  const pins = (homeHtml2.match(/class="us-map__pin"/g) || []).length;

  if (liveCities.length > 1) {
    if (pins !== liveCities.length) {
      errors.push(
        `the national map draws ${pins} pins but ${liveCities.length} cities are live`
      );
    }
    const leaked = cities.filter((c) => !c.live && homeHtml2.includes(`class="us-map__pin"`) &&
      new RegExp(`us-map__pin[^>]*>[\\s\\S]{0,200}?${c.name}<`).test(homeHtml2));
    if (leaked.length) {
      errors.push(
        `unlaunched cities pinned on the national map: ${leaked.map((c) => c.name).join(", ")}`
      );
    }
  } else if (pins) {
    errors.push(
      "the national map is drawn with fewer than two live cities — a map of the " +
      "United States with one dot argues against the point it is making"
    );
  }

  /* ── The redesign of 30 October 2026 ──────────────────────────────────
   * On design advice: the map is the navigation, with what each pin covers
   * on hover; "coming soon" towns appear on the map only, never as links and
   * never anywhere that lists editions; the footer no longer lists every
   * edition; and an edition page reads news first, signup before sources. */
  {
    if (/class="us-map-list"/.test(homeHtml2)) {
      errors.push("the city boxes under the national map are back — the map pins and their rollovers replaced them");
    }
    const tips = (homeHtml2.match(/class="us-map__tip /g) || []).length;
    if (liveCities.length > 1 && tips < liveCities.length) {
      errors.push(`only ${tips} map pins have a rollover — every live city should say what it covers`);
    }
    let soon = [];
    try { soon = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "comingSoon.json"), "utf8")); } catch {}
    const soonPins = homeHtml2.match(/<[a-z]+ class="us-map__pin us-map__pin--soon"/g) || [];
    if (soonPins.some((t) => t.startsWith("<a "))) {
      errors.push("a \"coming soon\" pin is a link — there is nothing to go to yet");
    }
    if (soon.length && soonPins.length !== soon.length) {
      errors.push(`comingSoon.json lists ${soon.length} towns but the map shows ${soonPins.length}`);
    }
    const liveNames = new Set(cities.map((c) => c.name));
    soon.filter((t) => liveNames.has(t.name)).forEach((t) =>
      errors.push(`${t.name} is in both cities.json and comingSoon.json — remove it from comingSoon.json once it launches`));

    // The footer is shared; check it on the homepage and on one edition.
    const footerOf = (h) => (h.split(/<footer\b/i)[1] || "");
    let anEdition = "";
    try {
      const eds = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "clusters.json"), "utf8")).filter((c) => c.live);
      for (const c of eds) {
        for (const rel of [`${c.citySlug}/${c.slug}`, c.slug, c.citySlug]) {
          const f = path.join(OUT, rel || "", "index.html");
          if (rel && fs.existsSync(f)) {
            const h = fs.readFileSync(f, "utf8");
            if (h.includes('id="top-stories"')) { anEdition = h; break; }
          }
        }
        if (anEdition) break;
      }
    } catch {}
    if (!anEdition) errors.push("could not find a built edition page to check its layout");
    [["the homepage", homeHtml2], ["an edition page", anEdition]].forEach(([where, h]) => {
      if (h && /site-footer__cluster-links/.test(footerOf(h))) {
        errors.push(`the footer on ${where} lists every edition again — it was removed as clutter`);
      }
    });

    if (anEdition) {
      const at = (m) => anEdition.indexOf(m);
      const order = [["top stories", 'id="top-stories"'], ["more from the community", 'id="more-news"'],
                     ["events", 'id="events"'], ["directory", 'id="directory"'],
                     ["the signup", 'class="newsletter"'], ["sources", 'id="sources"']]
        .filter(([, m]) => at(m) !== -1);
      for (let i = 1; i < order.length; i++) {
        if (at(order[i][1]) < at(order[i - 1][1])) {
          errors.push(`edition page order: ${order[i][0]} now comes before ${order[i - 1][0]}`);
          break;
        }
      }
      if (at('id="weather"') !== -1 && at('id="weather"') < at('id="more-news"')) {
        errors.push("edition page order: the weather sits between the top stories and the rest of the news");
      }
    }
  }

  /* ── The ZIP lookup ──────────────────────────────────────────────────────
   * It was San Francisco's, sitting under San Francisco's edition list. It is
   * now the first control on a national page, which changes what "correct"
   * means for it in three ways.
   */

  // 1. It must index every live city. An SF-only index at the top of a
  //    national page tells a reader in Staunton they are outside the coverage
  //    area of a paper that covers them — a wrong answer delivered
  //    confidently, which is worse than no lookup at all.
  const indexedZips = new Set(
    [...homeHtml2.matchAll(/\bzip:\s*"(\d{5})"/g)].map((m) => m[1])
  );
  const liveEditions = JSON.parse(fs.readFileSync(CLUSTERS, "utf8")).filter((c) => c.live);
  const unindexed = liveEditions.filter(
    (c) => (c.zipCodes || []).length && !(c.zipCodes || []).some((z) => indexedZips.has(z))
  );
  if (unindexed.length) {
    errors.push(
      `the ZIP lookup does not index ${unindexed.map((c) => c.slug).join(", ")} — ` +
      `readers in those editions would be told we do not publish where we do`
    );
  }

  // 2. One box, one id. The old lookup lived inside the San Francisco
  //    section; leaving both in place would have given the page two elements
  //    with id="zip-input", and getElementById returns the first — so the
  //    visible box at the top would have worked and the other would have been
  //    inert, or vice versa, depending on source order.
  const zipInputs = (homeHtml2.match(/id="zip-input"/g) || []).length;
  if (zipInputs !== 1) {
    errors.push(`the homepage has ${zipInputs} elements with id="zip-input" — there must be exactly one`);
  }

  // 3. Above the map, which is the whole point of moving it.
  const zipAt = homeHtml2.indexOf('id="zip-input"');
  const mapAt = homeHtml2.indexOf('class="us-map"');
  if (zipAt !== -1 && mapAt !== -1 && zipAt > mapAt) {
    errors.push("the ZIP lookup renders below the national map — it belongs above it");
  }

  // The waitlist capture posts natively to Buttondown, like every other form
  // on the site. If an API key ever appears in this page, it is a key that can
  // mail the entire list from anyone's browser.
  if (/BUTTONDOWN[_-]?(API[_-]?)?KEY|Authorization:\s*Token/i.test(homeHtml2)) {
    errors.push("a Buttondown credential appears in the homepage source — it must never reach the browser");
  }
  if (homeHtml2.includes('id="zip-waitlist"')) {
    if (!/name="tag"\s+value="waitlist"/.test(homeHtml2)) {
      errors.push('the ZIP waitlist form does not carry tag="waitlist" — signups would land untagged');
    }
    if (!homeHtml2.includes('name="metadata__requested_zip"')) {
      errors.push("the ZIP waitlist form does not record the ZIP that was asked for — the signup loses the one useful fact");
    }
    // Hyphens in a metadata key cannot be read back in a Buttondown template.
    if (/name="metadata__[a-z0-9_]*-/.test(homeHtml2)) {
      errors.push("a Buttondown metadata key on the homepage contains a hyphen — use underscores or it cannot be read in a template");
    }
  } else {
    errors.push("the ZIP waitlist form is missing — an uncovered ZIP would be a dead end");
  }

  console.log(
    `  National: ${liveCities.length > 1 ? `${pins} cities pinned` : "hidden until a second city launches"}` +
    `, outline and dots share one projection`
  );
  console.log(
    `  ZIP:      ${indexedZips.size} codes indexed across ${liveCities.length} ` +
    `${liveCities.length === 1 ? "city" : "cities"}, above the map, waitlist tagged`
  );
} catch (e) {
  errors.push(`Could not verify the national map: ${e.message}`);
}

/* ── The subscribe page ───────────────────────────────────────────────────
 * This page is the only place a reader can pick more than one edition, and a
 * mistake here is invisible from the outside: an edition missing from the
 * picker simply cannot be subscribed to, and nothing anywhere else breaks.
 * It also carries the tag values that decide who receives what, so a wrong
 * value mails the wrong people.
 */
try {
  const subPath = path.join(OUT, "subscribe", "index.html");
  const sub = fs.existsSync(subPath) ? fs.readFileSync(subPath, "utf8") : "";
  if (!sub) {
    errors.push("subscribe/index.html is missing — nobody can subscribe to more than one edition");
  } else {
    const cities = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "cities.json"), "utf8"));
    const liveCities = cities.filter((c) => c.live);
    const liveEds = JSON.parse(fs.readFileSync(CLUSTERS, "utf8")).filter((c) => c.live);

    // Every live edition, exactly once. Twice would give one tag two
    // checkboxes; zero times would hide an edition we are publishing.
    const tagValues = [...sub.matchAll(/name="tag"\s+value="([a-z0-9-]+)"/g)].map((m) => m[1]);
    const counts = tagValues.reduce((a, t) => (a[t] = (a[t] || 0) + 1, a), {});
    const missing = liveEds.filter((c) => !counts[c.slug]);
    const doubled = Object.entries(counts).filter(([, n]) => n > 1).map(([t]) => t);
    const unknown = Object.keys(counts).filter((t) => !liveEds.some((c) => c.slug === t));

    if (missing.length) {
      errors.push(
        `the subscribe page offers no checkbox for ${missing.map((c) => c.slug).join(", ")} — ` +
        `those editions publish but cannot be subscribed to`
      );
    }
    if (doubled.length) {
      errors.push(`the subscribe page lists ${doubled.join(", ")} more than once`);
    }
    if (unknown.length) {
      errors.push(
        `the subscribe page offers ${unknown.join(", ")}, which is not a live edition — ` +
        `the tag would match nothing and the subscriber would get no mail`
      );
    }

    // One group per live city, grouped even at one city so that the page does
    // not change shape on the day a second city launches.
    const groups = [...sub.matchAll(/class="sub-city"[^>]*data-city="([a-z0-9-]+)"/g)].map((m) => m[1]);
    const ungrouped = liveCities.filter(
      (c) => liveEds.some((e) => e.citySlug === c.slug) && !groups.includes(c.slug)
    );
    if (ungrouped.length) {
      errors.push(
        `the subscribe page has no group for ${ungrouped.map((c) => c.slug).join(", ")} — ` +
        `their editions would sit under another city's heading`
      );
    }

    // Still one native form post. The version before this fired a no-cors
    // fetch per edition, which Buttondown does not support and which failed
    // without saying so.
    const forms = (sub.match(/<form\b/g) || []).length;
    if (forms !== 1) {
      errors.push(`the subscribe page has ${forms} forms — it must post once, carrying every selected tag`);
    }
    if (!/action="https:\/\/buttondown\.com\/api\/emails\/embed-subscribe\//.test(sub)) {
      errors.push("the subscribe form no longer posts to Buttondown's embed endpoint");
    }
    if (/BUTTONDOWN[_-]?(API[_-]?)?KEY|Authorization:\s*Token/i.test(sub)) {
      errors.push("a Buttondown credential appears in the subscribe page source — it must never reach the browser");
    }

    // Language. The homepage and the masthead stopped being San Francisco's
    // when the second city landed; this page said "neighborhoods" in four
    // places and "San Francisco" in the eyebrow.
    if (liveCities.length > 1 && /San Francisco · Free/.test(sub)) {
      errors.push('the subscribe masthead still says "San Francisco" although more than one city is live');
    }

    console.log(
      `  Subscribe: ${tagValues.length} editions in ${groups.length} ` +
      `${groups.length === 1 ? "group" : "groups"}, one form, one post`
    );
  }
} catch (e) {
  errors.push(`Could not verify the subscribe page: ${e.message}`);
}

/* ── The dry-run switch must stay connected ───────────────────────────────
 * The workflow has offered a "Dry run" checkbox since launch, but until
 * 2026-08-24 it only skipped the git commit: the generator still ran and
 * still mailed every subscriber. Anyone testing a change with it would have
 * published a newsletter believing they had not.
 *
 * Four links in that chain, each easy to sever by accident, none of which
 * any existing test would notice:
 *   1. the workflow passes DRY_RUN to the generate step
 *   2. the generator reads it
 *   3. the generator refuses to send while it is set
 *   4. rehearsal output stays out of git and out of src/content/
 * Assert all four here, where a break fails a deploy instead of a Thursday.
 */
try {
  const wf  = fs.readFileSync(
    path.join(ROOT, ".github", "workflows", "weekly-publish.yml"), "utf8");
  const gen = fs.readFileSync(
    path.join(ROOT, "pipeline", "generate-issue.js"), "utf8");
  const ign = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");

  if (!/^\s*DRY_RUN:\s*\$\{\{\s*github\.event\.inputs\.dry_run\s*\}\}\s*$/m.test(wf)) {
    errors.push(
      "weekly-publish.yml no longer passes DRY_RUN to the generate step — " +
      "the dry-run checkbox would send real newsletters"
    );
  }
  if (!/process\.env\.DRY_RUN/.test(gen)) {
    errors.push("generate-issue.js no longer reads process.env.DRY_RUN");
  }
  if (!/refusing to send/.test(gen)) {
    errors.push(
      "generate-issue.js lost the DRY_RUN guard inside sendClusterEmail — " +
      "a rehearsal could reach the Buttondown send"
    );
  }
  if (!/^pipeline\/dry-run\/$/m.test(ign)) {
    errors.push("pipeline/dry-run/ is no longer gitignored — rehearsals would be committed");
  }
  if (fs.existsSync(path.join(ROOT, "src", "content", "dry-run"))) {
    errors.push("a dry run wrote into src/content/ — rehearsal output must stay out of the site");
  }
  console.log("  Dry run: switch verified end to end (workflow → script → send guard)");
} catch (e) {
  errors.push(`Could not verify the dry-run switch: ${e.message}`);
}

/* ── The schedule, and the thing that watches it ──────────────────────────
 * On 11 September 2026 the weekly publish did not run. Not failed — absent.
 * No entry in the Actions list, no notification, no newsletter, and no way to
 * find out except by noticing an empty inbox.
 *
 * The fix has three parts and every one of them is quiet when it rots: a cron
 * off the top of the hour, a second cron as a backstop, and a watchdog that
 * turns an absent run into a failed workflow. Nothing about the site breaks if
 * any of them is deleted, so nothing would say so.
 */
try {
  const wfDir  = path.join(ROOT, ".github", "workflows");
  const pubPath = path.join(wfDir, "weekly-publish.yml");
  const dogPath = path.join(wfDir, "publish-watchdog.yml");
  const pub = fs.existsSync(pubPath) ? fs.readFileSync(pubPath, "utf8") : "";
  const dog = fs.existsSync(dogPath) ? fs.readFileSync(dogPath, "utf8") : "";

  if (!pub) {
    errors.push("weekly-publish.yml is missing");
  } else {
    const crons = [...pub.matchAll(/^\s*-\s*cron:\s*'([^']+)'/gm)].map((m) => m[1]);

    if (crons.length < 2) {
      errors.push(
        `weekly-publish.yml has ${crons.length} cron(s) — it needs a backstop. ` +
        `A single scheduled trigger is what failed on 2026-09-11`
      );
    }

    // Minute 0 is the most contended slot on the platform and the likeliest
    // to be dropped. This is the specific thing that went wrong.
    const onTheHour = crons.filter((c) => /^0\s/.test(c));
    if (onTheHour.length) {
      errors.push(
        `weekly-publish.yml schedules at the top of the hour (${onTheHour.join(", ")}) — ` +
        `GitHub drops those first under load`
      );
    }

    // Both crons must leave room before the 16:30 UTC send, or the run
    // finishes after its own target and every edition falls back to sending
    // immediately — which works, but silently abandons the whole point of
    // scheduling delivery.
    const sendMin = 16 * 60 + 30;
    crons.forEach((c) => {
      const [mm, hh] = c.split(/\s+/);
      const at = Number(hh) * 60 + Number(mm);
      if (Number.isFinite(at) && at >= sendMin) {
        errors.push(
          `weekly-publish.yml cron '${c}' starts at or after the 16:30 UTC send — ` +
          `every edition would fall back to sending on creation`
        );
      }
    });

    // The backstop is only affordable because it skips what is already out.
    if (!pub.includes("--skip-published")) {
      errors.push(
        "weekly-publish.yml no longer passes --skip-published — the backstop cron " +
        "would regenerate every edition, doubling the weekly API bill"
      );
    }
    // GitHub errors on a matrix built from [], it does not skip.
    if (!/if:\s*needs\.plan\.outputs\.editions\s*!=\s*'\[\]'/.test(pub)) {
      errors.push(
        "the publish job has no guard against an empty edition list — a backstop " +
        "run with nothing to do would fail instead of stopping quietly"
      );
    }
  }

  if (!dog) {
    errors.push(
      "publish-watchdog.yml is missing — nothing would report a Friday where the " +
      "publish never ran, which is the failure that actually happened"
    );
  } else {
    if (!/schedule:/.test(dog) || !/cron:/.test(dog)) {
      errors.push("publish-watchdog.yml has no schedule — a watchdog nobody runs is a comment");
    }
    if (!dog.includes("scripts/check-published.js")) {
      errors.push("publish-watchdog.yml no longer runs scripts/check-published.js");
    }
    const dogCron = (dog.match(/cron:\s*'([^']+)'/) || [])[1] || "";
    const [dm, dh] = dogCron.split(/\s+/);
    const dogAt = Number(dh) * 60 + Number(dm);
    if (Number.isFinite(dogAt) && dogAt <= 16 * 60 + 30) {
      errors.push(
        `the watchdog runs at ${dogCron}, before the 16:30 UTC send — it would ` +
        `cry wolf every week, and an alarm nobody believes is worse than none`
      );
    }
  }

  if (!fs.existsSync(path.join(ROOT, "scripts", "check-published.js"))) {
    errors.push("scripts/check-published.js is missing — the watchdog has nothing to run");
  }

  // Both the planner and the watchdog must mean the same Friday, or the skip
  // check never matches and the backstop republishes everything every week.
  const weekLib = path.join(ROOT, "lib", "week.js");
  if (!fs.existsSync(weekLib)) {
    errors.push("lib/week.js is missing — the planner and the watchdog would each date the week themselves");
  } else {
    ["scripts/list-editions.js", "scripts/check-published.js", "pipeline/generate-issue.js"].forEach((f) => {
      const src = fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), "utf8") : "";
      if (src && !/require\(["'][^"']*lib\/week["']\)/.test(src)) {
        errors.push(`${f} does not use lib/week.js — a second copy of "which Friday is it" will drift`);
      }
    });
  }

  /* ── The Netlify triggers ────────────────────────────────────────────
   * GitHub's scheduler ran this repo's crons two to three hours late through
   * September and dropped the publish outright on two Fridays. The publish
   * and the watchdog are now started by Netlify scheduled functions calling
   * workflow_dispatch; the GitHub crons remain behind them as a backstop.
   *
   * Each piece below is one edit away from quietly not existing, and none of
   * those edits would break a page.
   */
  const fnDir = path.join(ROOT, "netlify", "functions");
  const readFn = (f) => fs.existsSync(path.join(fnDir, f)) ? fs.readFileSync(path.join(fnDir, f), "utf8") : "";
  const scheduleOf = (src) => (src.match(/schedule:\s*"([^"]+)"/) || [])[1] || "";

  const pubFn = readFn("trigger-weekly-publish.mjs");
  const dogFn = readFn("trigger-watchdog.mjs");
  if (!pubFn) {
    errors.push("netlify/functions/trigger-weekly-publish.mjs is missing — the publish is back to depending on GitHub's scheduler alone");
  }
  if (!dogFn) {
    errors.push("netlify/functions/trigger-watchdog.mjs is missing — the watchdog is back on the scheduler it exists to watch");
  }

  // The Netlify schedule and the GitHub cron describe the same moment. If
  // they drift, one of them is wrong and nothing says which.
  if (pubFn && pub) {
    const primary = [...pub.matchAll(/^\s*-\s*cron:\s*'([^']+)'/gm)].map((m) => m[1])[0];
    if (scheduleOf(pubFn) !== primary) {
      errors.push(
        `the Netlify publish trigger is scheduled "${scheduleOf(pubFn)}" but the primary cron in ` +
        `weekly-publish.yml is "${primary}" — they must describe the same moment`
      );
    }
    if (!/skip_published:\s*"true"/.test(pubFn) || !/dry_run:\s*"false"/.test(pubFn)) {
      errors.push(
        "the Netlify publish trigger no longer passes dry_run \"false\" and skip_published \"true\" " +
        "explicitly — a scheduled Friday would depend on whatever the workflow defaults happen to be"
      );
    }
  }
  if (dogFn && dog) {
    const dogCron = (dog.match(/cron:\s*'([^']+)'/) || [])[1];
    if (scheduleOf(dogFn) !== dogCron) {
      errors.push(
        `the Netlify watchdog trigger is scheduled "${scheduleOf(dogFn)}" but publish-watchdog.yml ` +
        `says "${dogCron}" — they must describe the same moment`
      );
    }
    if (!/workflow_dispatch/.test(dog)) {
      errors.push("publish-watchdog.yml cannot be dispatched — the Netlify trigger would get a 422 every Friday");
    }
  }

  // The two locks that stop a real publish from a preview or on the wrong
  // day. scripts/test-dispatch.mjs exercises them; this checks they exist.
  const lib = fs.existsSync(path.join(ROOT, "netlify", "lib", "dispatch.mjs"))
    ? fs.readFileSync(path.join(ROOT, "netlify", "lib", "dispatch.mjs"), "utf8") : "";
  if (!/deploy\.published\s*!==\s*true/.test(lib)) {
    errors.push(
      "netlify/lib/dispatch.mjs no longer refuses to dispatch from an unpublished deploy — " +
      "Netlify's Run now button on a deploy preview would start a real publish"
    );
  }
  if (!/getUTCDay\(\)\s*!==\s*5/.test(lib)) {
    errors.push(
      "netlify/lib/dispatch.mjs no longer checks for Friday — a Run now on any other day " +
      "would build and mail next week's issues early"
    );
  }

  // A weekday Run now checks the token without publishing. Without this the
  // first sign of an expired token or a missing permission is a Friday with
  // no newsletter. The tests prove it never dispatches; this checks it exists.
  if (!/\/enable`/.test(lib) || !/async function preflight/.test(lib)) {
    errors.push(
      "netlify/lib/dispatch.mjs has no weekday pre-flight — a bad token would only be " +
      "discovered on the Friday it fails to start the publish"
    );
  }

  // One live publish at a time, or a late GitHub cron overlapping the
  // Netlify-started run researches every edition twice.
  if (!/concurrency:[\s\S]*?weekly-publish-live[\s\S]*?cancel-in-progress:\s*false/.test(pub)) {
    errors.push(
      "weekly-publish.yml has no live concurrency lock — an overlapping run would research " +
      "every edition a second time"
    );
  }

  // The watchdog must judge *when*, not only *whether*. On 2 October every
  // edition published 2h 50m late and the watchdog passed.
  const checker = fs.existsSync(path.join(ROOT, "scripts", "check-published.js"))
    ? fs.readFileSync(path.join(ROOT, "scripts", "check-published.js"), "utf8") : "";
  if (!/const late\s*=\s*lateEditions\(/.test(checker) || !/late\.length\)\s*process\.exit\(1\)|\|\|\s*late\.length\)\s*process\.exit\(1\)/.test(checker)) {
    errors.push(
      "the watchdog no longer fails on a late publish — on 2 October all twenty editions " +
      "went out 2h 50m late and a presence-only watchdog passed"
    );
  }
  if (dog && !/fetch-depth:\s*0/.test(dog)) {
    errors.push(
      "publish-watchdog.yml checks out shallow — it cannot read when this week's issues " +
      "were committed, so it cannot tell a late Friday from an on-time one"
    );
  }
  // A refusal that reports success is how a Friday can fail silently. Only
  // "not a Friday" may be polite.
  if (/throw new DispatchRefused\([\s\S]{0,120}not the (published|live)/.test(lib)) {
    errors.push("the trigger refuses a non-live deploy politely again — a misfiring check would look like success");
  }
  if (!/→ \$\{workflow\}: invoked/.test(lib)) {
    errors.push(
      "the trigger no longer logs what it saw on invocation — with 24-hour log retention, " +
      "a failed Friday would leave no explanation"
    );
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  if (!/test:watchdog/.test(pkg.scripts["build:prod"] || "")) {
    errors.push("build:prod no longer runs the watchdog lateness tests");
  }
  if (!/test:dispatch/.test(pkg.scripts["build:prod"] || "")) {
    errors.push("build:prod no longer runs the dispatch tests — the trigger guards could be removed without failing a deploy");
  }
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  if (!/\[functions\][\s\S]*?directory\s*=\s*"netlify\/functions"/.test(toml)) {
    errors.push("netlify.toml no longer declares the functions directory");
  }

  console.log("  Schedule: two crons off the hour, backstop skips what is out, watchdog armed");
  console.log("  Triggers: publish and watchdog started from Netlify, schedules match, live runs locked");
} catch (e) {
  errors.push(`Could not verify the publish schedule: ${e.message}`);
}

/* ── Report ───────────────────────────────────────────────────────────── */

console.log("");
console.log("──────────────────────────────────────────────");
console.log("  Build verification");
console.log("──────────────────────────────────────────────");
console.log(`  Output:   ${path.relative(ROOT, OUT) || "."}`);
console.log(`  Pages:    ${actual}/${expected}`);
console.log(`  Clusters: ${liveCount} live`);

warnings.forEach((w) => console.log(`  ⚠ ${w}`));

// ── November 2026 design round ─────────────────────────────────────────────
{
  const read = (rel) => { const f = path.join(OUT, rel); return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""; };
  const home = read("index.html");
  // "Let's talk" once opened a mailto:, which does nothing on a computer with
  // no mail app and looks like a dead link. It goes to the contact section.
  const talk = /<a class="home-cta__link" href="([^"]+)"/.exec(home);
  if (!talk || /^mailto:/.test(talk[1])) errors.push(`"Let's talk" must link to the contact section, not a mailto:`);
  const css = read("assets/css/main.css");
  if (!/--link:\s*#9a6200/i.test(css) || !/--link-on-dark:\s*#f2b51d/i.test(css))
    errors.push("the gold text-link colours (--link, --link-on-dark) are missing from main.css");
  // One edition page with events: flip cards with both faces, sources folded.
  const ed = read("san-francisco/bayview-excelsior/index.html");
  if (ed) {
    if (/class="event-card"/.test(ed) && !/event-card__back/.test(ed))
      errors.push("the event cards have no back face — the flip cards are gone");
    if (/class="event-card__back"[^>]*\binert\b/.test(ed))
      errors.push("an event card's back is inert in the HTML — without JavaScript it must stay readable");
    if (!/<details class="sources-list"/.test(ed)) errors.push("the source list must fold behind a Sources toggle");
    if (/class="source-item__title"/.test(ed)) errors.push("the source list should show links only, not headlines");
    if (!/class="editorial-note"/.test(ed)) errors.push("the editorial disclaimer must stay visible");
    if (!/masthead__brand[\s\S]{0,400}masthead__place/.test(ed)) errors.push("the edition banner lost its two-size title");
  }
}

// ── 13 November 2026 round ────────────────────────────────────────────────
{
  const read = (rel) => { const f = path.join(OUT, rel); return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""; };
  // City slide shows: every photo present, every CC photo credited with its
  // licence on the page.
  let slides = {};
  try { slides = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "_data", "citySlides.json"), "utf8")); }
  catch (e) { errors.push(`citySlides.json is unreadable: ${e.message}`); }
  for (const [city, list] of Object.entries(slides)) {
    const page = read(path.join(city, "index.html"));
    if (!page) continue;
    for (const sl of list) {
      const where = `citySlides.json "${city}" ${sl.file}`;
      if (!fs.existsSync(path.join(OUT, "assets", "img", "cities", sl.file))) errors.push(`${where}: image not in the built site`);
      ["place", "photographer", "license", "source"].forEach((k) => { if (!sl[k]) errors.push(`${where}: missing ${k}`); });
      if (/^CC/.test(sl.license) && !page.includes(sl.licenseUrl)) errors.push(`${where}: the ${sl.license} licence is not linked on the page`);
    }
    if (list.length > 1 && !/data-slideshow/.test(page)) errors.push(`the ${city} page has photos but no slide show`);
  }
  // The newsletter: compact masthead, no photo banner, subject without city.
  const gen = fs.readFileSync(path.join(ROOT, "pipeline", "generate-issue.js"), "utf8");
  if (/email-banners\//.test(gen)) errors.push("the newsletter uses the photo banner again — it was removed for a compact masthead");
  if (/return `MyTown.news — \$\{name\}\$\{suffix\}`/.test(gen)) errors.push("the subject line names the city again");
  const home = read("index.html");
  if (!/Find your community edition/.test(home) || !/Where we cover/.test(home)) errors.push("the homepage headings changed back");
}

if (errors.length) {
  console.error("");
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  console.error("");
  console.error(`  Build verification FAILED — ${errors.length} problem(s).`);
  console.error("  Eleventy exits 0 even when a template throws, so check the");
  console.error("  build log above for a Nunjucks error on the missing page.");
  console.error("");
  process.exit(1);
}

console.log("  ✓ All expected pages present");
console.log("──────────────────────────────────────────────");
console.log("");
