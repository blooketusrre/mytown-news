#!/usr/bin/env node
/* Tests for lib/find-booking-link.js: reading a restaurant's own page for its
   booking link (December 2026). The pages are written here, so the tests need
   no network. */
"use strict";
const assert = require("assert");
const { bookingLinksIn, reservationsPageIn, chooseBookingLink } = require("../lib/find-booking-link");

let n = 0;
const ok = (msg) => { n++; console.log(`  ✓ ${msg}`); };

// A plain link, in the header and again in the footer, http and https.
let links = bookingLinksIn(`
  <a href="https://www.opentable.com/r/caffe-trieste-san-francisco?ref=1068">Reserve</a>
  <footer><a href="http://opentable.com/r/caffe-trieste-san-francisco/">Book</a></footer>`);
assert.deepStrictEqual(links, ["https://www.opentable.com/r/caffe-trieste-san-francisco"]);
ok("the same booking page linked twice counts once, as https, without tracking");

// OpenTable's embedded widget: only the restaurant id is in the page.
links = bookingLinksIn(`<script type="text/javascript" src="//www.opentable.com/widget/reservation/loader?rid=1538173&amp;type=standard&amp;theme=tall"></script>`);
assert.deepStrictEqual(links, ["https://www.opentable.com/restref/client/?rid=1538173&restref=1538173"]);
ok("an OpenTable widget gives its booking page from the rid");

// Resy, Tock and SevenRooms links, including a JSON-escaped one in a script.
assert.deepStrictEqual(bookingLinksIn(`<a href="https://resy.com/cities/sf/venues/hilda-and-jesse">Resy</a>`),
  ["https://resy.com/cities/sf/venues/hilda-and-jesse"]);
assert.deepStrictEqual(bookingLinksIn(`<script>{"url":"https:\\/\\/www.exploretock.com\\/gary-danko"}</script>`),
  ["https://www.exploretock.com/gary-danko"]);
assert.deepStrictEqual(bookingLinksIn(`<iframe src="https://www.sevenrooms.com/reservations/scomas"></iframe>`),
  ["https://www.sevenrooms.com/reservations/scomas"]);
ok("Resy, Tock and SevenRooms links are found in links, scripts and frames");

// Things that are not this restaurant's booking page.
assert.deepStrictEqual(bookingLinksIn(`
  <a href="https://www.yelp.com/biz/scomas-san-francisco">Yelp reviews</a>
  <a href="https://www.opentable.com/s?term=seafood">Search</a>
  <a href="https://www.opentable.com/">OpenTable</a>
  <a href="https://resy.com/about">About Resy</a>
  <script src="https://widgets.resy.com/embed.js"></script>
  <a href="https://www.example.com/reserve">Our own form</a>`), []);
ok("review pages, search pages, service home pages, scripts and other sites are ignored");

// A group site that lists several restaurants: no guess.
const many = bookingLinksIn(`<a href="https://resy.com/cities/sf/venues/one">One</a><a href="https://resy.com/cities/sf/venues/two">Two</a>`);
assert.strictEqual(chooseBookingLink(many).url, "");
assert.strictEqual(chooseBookingLink(many).reason, "several");
assert.strictEqual(chooseBookingLink([]).reason, "none");
assert.strictEqual(chooseBookingLink(["https://resy.com/cities/sf/venues/one"]).url, "https://resy.com/cities/sf/venues/one");
ok("exactly one link is the answer; several are left out rather than guessed");

// Following the site's own "Reservations" page.
assert.strictEqual(reservationsPageIn(`<nav><a href="/menu">Menu</a><a href="/reservations">Reservations</a></nav>`, "https://www.scomas.com/"),
  "https://www.scomas.com/reservations");
assert.strictEqual(reservationsPageIn(`<a href="https://other.example/reserve">Reserve</a>`, "https://www.scomas.com/"), "");
ok("a same-site Reservations page is followed; another site's is not");

console.log(`Booking links: ${n} tests passed`);
