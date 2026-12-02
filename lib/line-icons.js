/* Line icons, December 2026: one colour, drawn with strokes, on a 24-unit
   grid, in the same round-capped style as the place, time and price icons on
   the event cards. Every stroke uses currentColor, so each icon takes the
   colour of the text around it and one drawing serves light and dark
   backgrounds alike.

   Three sets, all drawn here rather than downloaded, so there is no licence
   or credit to track:
   - EVENT_ICONS: one per kind of event, on the front of each event card.
     eventIconKey() picks one from the event's title (then its description).
   - DIRECTORY_ICONS: the five directory sections. They replaced the emoji
     (🍽 🏨 🛍 🎭 🏃), which every platform draws differently and in full
     colour.
   - "reserve": a calendar with a tick, linked to a restaurant's booking page.

   Used inline on the site (the lineIcon shortcode in .eleventy.js) and as
   PNGs in the email for the directory set, since Gmail and Outlook do not
   show inline SVG. After changing a directory icon, run
   `node scripts/build-email-icons.js` and commit the PNGs. */
"use strict";

const EVENT_ICONS = {
  // A tree lighting, Christmas, Santa.
  tree:    '<path d="M12 2.8 7 9h2.8L5.6 14h3.2L5 19h14l-3.8-5h3.2l-4.2-5H17Z"/><path d="M12 19v2.4"/>',
  // A boat parade, a regatta, a sail.
  boat:    '<path d="M12 3v12.5"/><path d="M12 4.2 18 14h-6"/><path d="M10.6 6.6 6 14h4.6"/><path d="M3.5 17.5h17l-2.3 3H5.8Z"/>',
  // Ice skating.
  skate:   '<path d="M6 3.5h4.2v6.2l6.6 2.4a2.2 2.2 0 0 1 1.5 2.1V16H6Z"/><path d="M8.2 16v3.2M16.2 16v3.2"/><path d="M3.8 19.2h15.6a1.8 1.8 0 0 0 1.8-1.8"/>',
  // Concerts, carols, choirs, any music.
  music:   '<path d="M9 18V5.5l11-2.3v12.6"/><circle cx="6.3" cy="18" r="2.7"/><circle cx="17.3" cy="15.8" r="2.7"/><path d="M9 9.3l11-2.3"/>',
  // Films and screenings.
  film:    '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7.5 4.5v15M16.5 4.5v15M3 9.5h4.5M3 14.5h4.5M16.5 9.5H21M16.5 14.5H21"/>',
  // Theatre, comedy, the Nutcracker, opera.
  theater: '<path d="M5 4h14v6.5a7 7 0 0 1-14 0Z"/><path d="M8.6 8.6h1.8M13.6 8.6h1.8"/><path d="M9 12.8a3.6 3.6 0 0 0 6 0"/>',
  // Books, libraries, readings, story time.
  book:    '<path d="M12 6.5C10 5 7 4.4 3.5 5v13.6c3.5-.6 6.5 0 8.5 1.4 2-1.4 5-2 8.5-1.4V5C17 4.4 14 5 12 6.5Z"/><path d="M12 6.5V20"/>',
  // Art shows, galleries, museums, crafts.
  art:     '<path d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1 0 1.7-.8 1.7-1.7 0-.5-.2-.9-.5-1.2a1.7 1.7 0 0 1 1.3-2.9h2a4.3 4.3 0 0 0 4.3-4.3c0-4.2-4-7.5-8.8-7.5Z"/><circle cx="7.6" cy="11" r="1.1"/><circle cx="10.4" cy="7.2" r="1.1"/><circle cx="15" cy="7.4" r="1.1"/>',
  // Markets, fairs, pop-ups, sales.
  market:  '<path d="M4 9 5.6 4h12.8L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5.3 11.5V20h13.4v-8.5"/><path d="M10 20v-4.8h4V20"/>',
  // Food and drink: tastings, dinners, brews.
  food:    '<path d="M7.8 3h8.4l-.4 5.2a3.8 3.8 0 0 1-7.6 0Z"/><path d="M12 12v8"/><path d="M8.5 20.5h7"/><path d="M8 6.5h8"/>',
  // Walks, runs, hikes, rides, tours.
  walk:    '<path d="M3.5 16.5V13l4.2-1.2 2-4.8 3 1.1.9 3.1 6.2 1.6a2 2 0 0 1 1.7 2v1.7Z"/><path d="M3.5 19.5h17"/><path d="M10.6 10.4l1.8.6"/>',
  // Games and tournaments.
  sports:  '<circle cx="12" cy="12" r="8.8"/><path d="M12 3.2v17.6M3.2 12h17.6"/><path d="M5.8 5.8c2.9 3.3 2.9 9.1 0 12.4M18.2 5.8c-2.9 3.3-2.9 9.1 0 12.4"/>',
  // Meetings, hearings, town halls.
  civic:   '<path d="M3 9.2 12 4l9 5.2"/><path d="M4.2 9.2h15.6"/><path d="M6.4 9.2v8.6M10 9.2v8.6M14 9.2v8.6M17.6 9.2v8.6"/><path d="M3.2 20.2h17.6"/>',
  // Clean-ups, volunteering, gardens, planting.
  garden:  '<path d="M12 21v-8.6"/><path d="M12 12.4c0-4.3 3-6.6 7.4-6.6 0 4.3-3 6.6-7.4 6.6Z"/><path d="M12 14.6c0-3.4-2.3-5.4-6.2-5.4 0 3.4 2.3 5.4 6.2 5.4Z"/>',
  // Children and families.
  kids:    '<path d="M12 3a5 5 0 0 0-5 5c0 3.6 3 6.6 5 7.2 2-.6 5-3.6 5-7.2a5 5 0 0 0-5-5Z"/><path d="M12 15.2l-1 1.4h2Z"/><path d="M12 16.6c0 1.9-1.5 2.5-1.5 4.4"/>',
  // Fireworks, lights, lanterns, New Year.
  lights:  '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>',
  // Talks, lectures, panels, classes.
  talk:    '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21M9 21h6"/>',
  // Anything else.
  calendar:'<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.8h17"/><path d="M8 3v4M16 3v4"/><path d="M8 13.6h.01M12 13.6h.01M16 13.6h.01M8 17h.01M12 17h.01"/>',
};

/* Which icon an event gets. First match wins, so the specific kinds come
   before the general ones: "Lighted Boat Parade" is a boat, not lights;
   "Holiday Craft Market" is a market, not a tree; "Tree Planting" is a
   garden. Words that are usually a place rather than the event come last
   or not at all: "at the Ferry Building" is not a boat, "Bayview Opera
   House" is not an opera, and an event "at the Library" is a book only if
   nothing else fits. Tuned against every event from November 2026. The title decides; the description is read only when the title
   matches nothing, and an event that matches neither gets the calendar. */
const EVENT_RULES = [
  ["boat",    /\bboats?\b|regatta|\bsail(ing|boats?)?\b|fleet week|kayak|yacht/i],
  ["skate",   /skat(e|ing)|ice rink/i],
  ["garden",  /tree planting|clean[- ]?up|volunteer|gardening|community garden|planting|compost|beautification|weeding|ivy removal/i],
  ["tree",    /tree lighting|menorah lighting|tree of lights/i],
  ["film",    /\bfilms?\b|movie|screening|cinema/i],
  ["music",   /concert|music|symphony|jazz|choir|chorus|carol|\bband\b|orchestra|\bdj\b|sing[- ]?along|recital|open mic|singer|songwriter|\bpiano|quartet|quintet/i],
  ["theater", /theat(er|re)|\bplays?\b|comedy|improv|\bopera\b(?! house)|ballet|nutcracker|musical|circus|drag (show|brunch)|variety show/i],
  ["market",  /market|\bfair\b|bazaar|\bsale\b|pop[- ]?up|vendors?|flea|makers|giveaway/i],
  ["art",     /\bart\b|\barts\b|artist|gallery|exhibit|museum|craft|paint|watercolou?r|mural|photograph/i],
  ["book",    /\bbooks?\b|author|reading|poetry|story ?time|writ(er|ing)/i],
  ["food",    /food|dinner|tasting|\bwine|\bbeer|brew|cook|feast|brunch|lunch|chili|crab|oyster|taco|coffee|\btea\b|cider/i],
  ["sports",  /\bgame\b|games\b|soccer|basketball|baseball|football|hockey|tennis|volleyball|golf|pickleball|tournament|playoff|\bvs\.?\s/i],
  ["walk",    /\brun\b|\bwalk|turkey trot|5k|10k|\brace\b|marathon|\bhike|trail|\bbike|bicycl|\bbici|yoga|fitness|zumba|birding/i],
  ["civic",   /meeting|council|hearing|town hall|commission|\bboard\b|forum|budget|planning|election|\bvote|candidate|summit|survey/i],
  ["lights",  /firework|new year|\blights?\b|lightscape|lantern|illuminat|\bglow/i],
  ["tree",    /christmas|xmas|santa|holiday|hanukkah|chanukah|menorah|kwanzaa|winter wonderland|north pole/i],
  ["kids",    /\bkids?\b|child|famil|toddler|\bteens?\b|youth|\bbaby/i],
  ["talk",    /\btalk\b|lecture|panel|discussion|speaker|\bclass\b|seminar|workshop|clinic/i],
  ["book",    /librar/i],
];

function eventIconKey(ev) {
  const e = ev || {};
  for (const text of [e.title, e.description]) {
    if (!text) continue;
    for (const [key, re] of EVENT_RULES) if (re.test(text)) return key;
  }
  return "calendar";
}

const DIRECTORY_ICONS = {
  // Restaurants & Cafés: fork and knife.
  restaurants:      '<path d="M7 3v18"/><path d="M4.6 3v4.6a2.4 2.4 0 0 0 4.8 0V3"/><path d="M17 21V3c-2.3 1.3-3.4 4-3.4 7.5V13H17"/>',
  // Hotels & Lodging: a bed.
  hotels:           '<path d="M3 5.5V19"/><path d="M3 14.5h18V19"/><path d="M10 14.5V10h7.5a3.5 3.5 0 0 1 3.5 3.5v1"/><circle cx="6.6" cy="11.4" r="1.9"/>',
  // Shops, Books & Services: a shopping bag.
  shops:            '<path d="M5 8h14l-1.1 12.5H6.1Z"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5"/>',
  // Art & Entertainment: the theatre mask.
  artEntertainment: EVENT_ICONS.theater,
  // Gyms & Recreation: a dumbbell.
  gymsRecreation:   '<path d="M6.5 7.5v9M17.5 7.5v9M3.8 10v4M20.2 10v4M6.5 12h11"/>',
};

// A calendar with a tick: "book a table". Linked to a booking page.
const RESERVE_ICON = '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.8h17"/><path d="M8 3v4M16 3v4"/><path d="M8.6 15.1l2.3 2.3 4.6-4.7"/>';

function lookup(name) {
  if (name === "reserve") return RESERVE_ICON;
  return DIRECTORY_ICONS[name] || EVENT_ICONS[name] || EVENT_ICONS.calendar;
}

/* The icon as an SVG element. Decorative by default (aria-hidden): every
   place that uses one carries the words beside it, or an aria-label on the
   link around it. */
function lineIconSvg(name, attrs = 'aria-hidden="true" focusable="false"', strokeWidth = 1.6) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${lookup(name)}</svg>`;
}

module.exports = { EVENT_ICONS, EVENT_RULES, DIRECTORY_ICONS, RESERVE_ICON, eventIconKey, lineIconSvg };
