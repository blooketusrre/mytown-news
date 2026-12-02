/**
 * Finding a restaurant's booking page on its own website (December 2026).
 *
 * The directory showed a reservations icon only for Julius' Castle, the one
 * restaurant whose OpenTable link had been added by hand: the research never
 * looked for booking pages, and asking it to (in the quarterly refresh)
 * would cost model time for every restaurant. Most restaurants that take
 * online bookings link to them from their own home page, so reading that
 * page is cheaper and more reliable: no model, no search, and the link is
 * the restaurant's own.
 *
 * This file only reads HTML; scripts/find-reservations.js fetches the pages
 * and writes what it finds. Everything it returns has passed bookingUrl()
 * (lib/booking-url.js), so it is a booking page on OpenTable, Resy, Tock,
 * SevenRooms or Yelp Reservations and nothing else.
 */
"use strict";

const { bookingUrl } = require("./booking-url");

function decodeEntities(s) {
  return String(s)
    .replace(/&amp;/gi, "&")
    .replace(/&#0*38;/g, "&")
    .replace(/&#x0*26;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*47;|&#x0*2f;/gi, "/")
    .replace(/\\\//g, "/");            // JSON-escaped slashes in inline scripts
}

/* One booking page can be written many ways (http or https, with or without
   www, a trailing slash, tracking parameters). Two links to the same page
   must count as one, or every restaurant with a "Book" button in both its
   header and its footer would look ambiguous. */
function canonical(u) {
  try {
    const x = new URL(u);
    x.protocol = "https:";
    x.hostname = x.hostname.toLowerCase().replace(/^www\./, "");
    x.hash = "";
    const keep = new URLSearchParams();
    for (const k of ["rid", "restref", "venue_id", "venueId", "id"]) {
      if (x.searchParams.has(k)) keep.set(k, x.searchParams.get(k));
    }
    x.search = keep.toString();
    return x.toString().replace(/\/$/, "");
  } catch { return ""; }
}

/* The URL a reader is sent to. https always, "www." for OpenTable (its own
   form), and tracking parameters dropped. */
function tidy(u) {
  const x = new URL(u);
  x.protocol = "https:";
  for (const k of [...x.searchParams.keys()]) {
    if (/^(utm_|ref$|ref_|fbclid|gclid|corrid|lang$)/i.test(k)) x.searchParams.delete(k);
  }
  x.hash = "";
  return x.toString();
}

/* Every booking link in a page: hrefs, iframe and script srcs, and URLs
   written out in inline scripts. OpenTable's embedded widget gives only a
   restaurant id (rid), from which its booking page is built. */
function bookingLinksIn(html) {
  const text = decodeEntities(html || "");
  const found = new Map();
  const add = (raw) => {
    let u = String(raw || "").trim().replace(/[)"'\]>,;]+$/, "");
    if (/^\/\//.test(u)) u = "https:" + u;
    if (/^http:\/\//i.test(u)) u = "https://" + u.slice(7);
    const ok = bookingUrl(u);
    if (!ok) return;
    // A widget's script file is not a page a reader can book on.
    if (/\.(js|css|png|svg|jpg)(\?|$)/i.test(new URL(ok).pathname)) return;
    const key = canonical(ok);
    if (key && !found.has(key)) found.set(key, tidy(ok));
  };

  const urlRe = /(?:https?:)?\/\/(?:[a-z0-9-]+\.)*(?:opentable\.com|resy\.com|exploretock\.com|sevenrooms\.com|yelp\.com)\/[^\s"'<>\\]*/gi;
  for (const m of text.matchAll(urlRe)) add(m[0]);

  // OpenTable's widget: <script src="//www.opentable.com/widget/reservation/loader?rid=12345&...">
  for (const m of text.matchAll(/opentable\.com\/(?:widget\/reservation\/loader|restaurant\/profile\/\d+\/reserve)[^"'\s<>]*?[?&]rid=(\d+)/gi)) {
    add(`https://www.opentable.com/restref/client/?rid=${m[1]}&restref=${m[1]}`);
  }
  for (const m of text.matchAll(/opentable\.com\/widget\/reservation\/loader[^"'\s<>]*?[?&]rids?=(\d+)/gi)) {
    add(`https://www.opentable.com/restref/client/?rid=${m[1]}&restref=${m[1]}`);
  }

  // Generic pages that are not one restaurant's: the service's own home,
  // its "for restaurants" pages, its app downloads, and the widget loader
  // itself (its booking page was added above from the rid).
  for (const [k, u] of [...found]) {
    const p = new URL(u);
    if (p.pathname === "/" && !p.search) found.delete(k);
    else if (/^\/(about|blog|careers|restaurant-solutions|for-restaurants|business|app|download|privacy|terms|help|widget)\b/i.test(p.pathname)) found.delete(k);
  }
  return [...found.values()];
}

/* A page on the restaurant's own site that is likely to hold the booking
   button when the home page does not: "Reservations", "Book a table". Same
   site only, so a link never takes the search somewhere else. */
function reservationsPageIn(html, baseUrl) {
  const text = html || "";
  let base;
  try { base = new URL(baseUrl); } catch { return ""; }
  const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi;
  for (const m of text.matchAll(re)) {
    const label = m[2].replace(/<[^>]+>/g, " ");
    const href = m[1];
    if (!/reserv|book (a |your )?table|book now|make a booking/i.test(label + " " + href)) continue;
    try {
      const u = new URL(decodeEntities(href), base);
      if (u.hostname.replace(/^www\./, "") === base.hostname.replace(/^www\./, "") && u.href !== base.href) return u.href;
    } catch { /* not a URL */ }
  }
  return "";
}

/* What to do with the links found: exactly one is the answer. None means
   the restaurant does not book online, or not through these services. More
   than one usually means a group site listing several restaurants; rather
   than guess which is this one, it is left out and reported. */
function chooseBookingLink(links) {
  if (links.length === 1) return { url: links[0] };
  if (links.length === 0) return { url: "", reason: "none" };
  return { url: "", reason: "several", links };
}

module.exports = { bookingLinksIn, reservationsPageIn, chooseBookingLink, canonical };
