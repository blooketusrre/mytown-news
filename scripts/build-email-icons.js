#!/usr/bin/env node
/**
 * The email's directory icons as PNGs (December 2026).
 *
 * Gmail and Outlook do not show inline SVG, so the five directory-section
 * icons the site draws inline (lib/line-icons.js) go into the email as
 * hosted PNGs instead, in the site's navy, drawn at 3× and shown at 18px so
 * they stay sharp on a phone. Same method as build-weather-icons.js.
 *
 *   node scripts/build-email-icons.js
 *
 * Needs ImageMagick (`convert`) with SVG support. Commit the PNGs: the
 * email links to them on mytown.news.
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { DIRECTORY_ICONS, lineIconSvg } = require("../lib/line-icons");

const NAVY = "#1a2744";
const OUT = path.resolve(__dirname, "..", "src", "assets", "img", "email-icons");
fs.mkdirSync(OUT, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "icons-"));
for (const key of Object.keys(DIRECTORY_ICONS)) {
  const svg = path.join(tmp, `${key}.svg`);
  fs.writeFileSync(svg, lineIconSvg(key, 'width="54" height="54"', 1.7).replace(/currentColor/g, NAVY));
  const png = path.join(OUT, `${key}.png`);
  execFileSync("convert", ["-background", "none", "-density", "288", svg, "-resize", "54x54", png]);
  console.log(`  ${path.relative(process.cwd(), png)}  ${fs.statSync(png).size} bytes`);
}
