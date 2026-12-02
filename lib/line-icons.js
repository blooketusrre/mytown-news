/* Line icons, December 2026: one colour, drawn with strokes, on a 24-unit
   grid, in the same round-capped style as the place, time and price icons on
   the event cards. Every stroke uses currentColor, so each icon takes the
   colour of the text around it and one drawing serves light and dark
   backgrounds alike.

   Four sets, all drawn here rather than downloaded, so there is no licence
   or credit to track:
   - EVENT_ICONS: one per kind of event, on the front of each event card.
     eventIconKey() picks one from the event's title (then its description).
   - DIRECTORY_ICONS: the five directory sections. They replaced the emoji
     (🍽 🏨 🛍 🎭 🏃), which every platform draws differently and in full
     colour.
   - GROUP_ICONS: one per directory group, restaurant types ("Seafood &
     American", "Asian"…) and the shop, arts and recreation groups alike,
     beside each group's label.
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

/* Directory groups, December 2026: one icon beside each group's label
   ("Seafood & American", "Bookstores", "Yoga & Pilates"…), so the breaks
   between groups catch the eye. Alternating navy and lighter-blue labels
   alone were too subtle. The group names are the fixed lists in
   DIRECTORY_GUIDANCE (pipeline/generate-issue.js); groupIconKey() matches
   them by keyword, so a reworded label still finds its icon, and anything
   it does not know gets its section's own icon. Where an event icon already
   says the thing (a book, a music note, a film, the theatre mask, a
   museum's columns, a ball), the group uses it. */
const GROUP_ICONS = {
  // Restaurant types.
  seafood: '<path d="M18.2 7.6a7.6 7.6 0 0 0-12.4 5.9 4.3 4.3 0 0 0 4.3 4.3"/><path d="M18.2 11.2a4.2 4.2 0 0 0-6.6 3.1 1.6 1.6 0 0 0 1.6 1.6"/><path d="M18.2 7.6v3.6"/><path d="M8.6 9.4l2.6 2.7M6.6 12.6l3.7.9"/><path d="M10.1 17.8l-1.7 3.1 3.9-.7Z"/><path d="M18.2 7.6c.8-1.9 1.9-3.4 3.3-4.3M18.2 7.6l3.3-.6"/>',
  mexican: '<path d="M2.8 18a9.2 9.2 0 0 1 18.4 0Z"/><path d="M5.6 13.2c1-.6 1.8 0 2.6-.8s1.4-1.5 2.6-1.3 1.6-.9 2.6-.6 1.5 1.2 2.6 1.2 1.6.9 2.4 1.5"/><path d="M8 18a4 4 0 0 1 8 0"/>',
  pizza: '<path d="M3.6 5.4c5.4-2.4 11.4-2.4 16.8 0L12 21Z"/><path d="M4.9 8c4.5-1.8 9.7-1.8 14.2 0"/><circle cx="10" cy="10.8" r="1.2"/><circle cx="14.2" cy="11" r="1.1"/><circle cx="12" cy="15" r="1"/>',
  coffee: '<path d="M4 9.5h12v4.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M16 11h1.4a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3.5c-.9 1.1.9 2 0 3.2M12 3.5c-.9 1.1.9 2 0 3.2"/><path d="M3 21.2h14"/>',
  bars: '<path d="M4 4.2h16L12 13Z"/><path d="M12 13v7.2"/><path d="M8.3 20.6h7.4"/><path d="M6.6 7.2h10.8"/><circle cx="13.8" cy="9.6" r="1"/>',
  bakery: '<path d="M5.6 12.5h12.8l-1.7 8.2H7.3Z"/><path d="M9.6 12.5l.5 8.2M14.4 12.5l-.5 8.2"/><path d="M5.6 12.5a3 3 0 0 1 .8-5.6 5.6 5.6 0 0 1 11.2 0 3 3 0 0 1 .8 5.6"/><path d="M12 3.2v1.5"/>',
  asian: '<path d="M3 11.5h18a9 9 0 0 1-18 0Z"/><path d="M9 20.6h6"/><path d="M12.8 11.5 18.6 3M15.4 11.5 21.4 4.6"/><path d="M6.6 11.5c0-2 1.5-2.2 1.5-4.4M9.6 11.5c0-2 1.5-2.2 1.5-4.4"/>',
  italian: '<path d="M3 12 14.5 5.5 21 12Z"/><path d="M3 12h18v7H3Z"/><circle cx="8" cy="15.6" r="1.3"/><circle cx="13.8" cy="16" r="1"/><circle cx="17.6" cy="14.6" r=".8"/><ellipse cx="14.2" cy="9.4" rx="1.3" ry=".8"/>',
  mediterranean: '<ellipse cx="10" cy="14.6" rx="4.6" ry="5.8" transform="rotate(-25 10 14.6)"/><path d="M12.3 9.2c1.1-1.9 2.1-3.9 3.2-6"/><path d="M15.5 3.2c2.6.2 4.4 1.6 5 3.9-2.6.1-4.4-1.3-5-3.9Z"/><path d="M8.2 12.4a2.4 2.4 0 0 1 2-1.5"/>',
  vegetarian: '<path d="M15.8 8.4a3.6 3.6 0 0 0-5.1 0L3.4 20.6l12.4-7.1a3.6 3.6 0 0 0 0-5.1Z"/><path d="M15.8 8.4l3.6-3.6"/><path d="M16 7.6c.2-2 1.4-3.6 3-4.2M16.8 8.2c2-.2 3.6-1.4 4.2-3"/><path d="M8.6 13.4l1.6 1.6M6.5 16.6l1.3 1.3"/>',
  brunch: '<path d="M12 3.4c3.2 0 4.6 2.1 6.1 3.6s3.1 3.6 2.6 6.2-2.6 4.5-5.1 5.6-4.6 2.1-7.2 1-4.6-3.6-5.1-6.2.5-5.1 2.6-7.1 3-3.1 6.1-3.1Z"/><circle cx="11.4" cy="12" r="3"/>',
  // Shops, arts and recreation.
  shirt:  '<path d="M8.5 3.5 3.5 6.6l1.9 3.8 2.6-1.1V20.5h8V9.3l2.6 1.1 1.9-3.8-5-3.1"/><path d="M8.5 3.5a3.5 3.5 0 0 0 7 0"/>',
  gift:   '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5v8h14v-8"/><path d="M12 8.5v12"/><path d="M12 8.5C10.6 5.4 8 4.2 6.9 5.5c-1 1.2.5 3 5.1 3Z"/><path d="M12 8.5c1.4-3.1 4-4.3 5.1-3 1 1.2-.5 3-5.1 3Z"/>',
  wine:   '<path d="M10 2.8h4"/><path d="M10.5 2.8v4.6c-2.1.9-3.3 2.7-3.3 4.9v8.3h9.6v-8.3c0-2.2-1.2-4-3.3-4.9V2.8"/><path d="M7.2 13.2h9.6v4.4H7.2"/>',
  beauty: '<path d="M9.5 9h5v11.5h-5Z"/><path d="M10.5 9V6.5h3V9"/><path d="M12 6.5V3.5h3.5"/><path d="M15.5 3.5v1.6"/><path d="M9.5 12.5h5"/>',
  brush:  '<path d="M20.5 3.5 11 13"/><path d="M11 13c-1.6-1.6-4.4-1.2-5.2 1.2-.6 1.8-.4 3.6-2.3 5.3 3.2.7 6.3.4 7.9-1.4 1.3-1.4 1.1-3.6-.4-5.1Z"/><path d="M13.5 10.5l1.9 1.9"/>',
  wrench: '<path d="M14.6 6.3a4 4 0 0 0 5 5l-.1.1-8.4 8.4a2.3 2.3 0 0 1-3.2-3.2l8.4-8.4.1-.1a4 4 0 0 1 5-5l-2.7 2.7.4 2.3 2.3.4Z"/>',
  frame:  '<rect x="3.5" y="4.5" width="17" height="15" rx="1"/><rect x="6.5" y="7.5" width="11" height="9"/><path d="M6.5 15l3.2-3.2 2.4 2.4 1.8-1.8 3.6 3.6"/>',
  park:   '<path d="M12 21v-5.5"/><path d="M12 3c-3.2 0-5.6 2.5-5.6 5.6 0 .8.2 1.5.4 2.2a3.8 3.8 0 0 0 1.4 7.3h7.6a3.8 3.8 0 0 0 1.4-7.3c.2-.7.4-1.4.4-2.2C17.6 5.5 15.2 3 12 3Z"/><path d="M12 15.5 9.4 13M12 13.6l2.2-2"/><path d="M4 21h16"/>',
  lotus:  '<path d="M12 18.5c-2.4-1.7-3.5-4.2-3.5-6.8S9.8 6.4 12 4.5c2.2 1.9 3.5 4.6 3.5 7.2s-1.1 5.1-3.5 6.8Z"/><path d="M8.7 9.3C6.1 9 4 9.6 2.8 10.8c.6 4.3 4.6 7.7 9.2 7.7"/><path d="M15.3 9.3c2.6-.3 4.7.3 5.9 1.5-.6 4.3-4.6 7.7-9.2 7.7"/>',
  bike:   '<circle cx="6" cy="16" r="3.6"/><circle cx="18" cy="16" r="3.6"/><path d="M6 16l4.3-7.5h5.2L18 16"/><path d="M10.3 8.5 12.8 16H6"/><path d="M9 6h2.6M15 5.5h2.2l-1.7 3"/>',
  belt:   '<path d="M3 9.5h18v3H3Z"/><path d="M10 9.5h4v3h-4Z"/><path d="M10.6 12.5 8.4 20l2.4-.9L12 21l1.2-1.9 2.4.9-2.2-7.5"/>',
  waves:  '<path d="M3 9c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0"/><path d="M3 14c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0"/><path d="M3 19c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0"/>',
};

/* First match wins. The non-restaurant groups come first, because some of
   their names hold restaurant words ("Specialty Food & Wine" is a shop, not
   a bar); among restaurants, Mexican comes before Seafood & American, so
   "Latin American" is not taken for "American". */
const GROUP_RULES = [
  ["group-frame",         /galler/i],
  ["film",                /cinema|\bfilms?\b|movie/i],
  ["music",               /music|concert|jazz/i],
  ["theater",             /theat|comedy|perform/i],
  ["civic",               /museum|cultural|histor/i],
  ["group-park",          /\bparks?\b|outdoor|trail/i],
  ["group-lotus",         /yoga|pilates|meditat/i],
  ["group-bike",          /cycl|rowing|\bbike|spin/i],
  ["group-belt",          /martial|karate|jiu|judo|boxing|kung fu|taekwondo/i],
  ["group-waves",         /\bpools?\b|aquatic|swim/i],
  ["sports",              /sport|court|tennis|golf|climb|bowling/i],
  ["gymsRecreation",      /\bgyms?\b|crossfit|fitness/i],
  ["book",                /\bbooks?\b|literat|librar/i],
  ["group-shirt",         /fashion|cloth|apparel|vintage|shoe/i],
  ["group-gift",          /\bhome\b|gift|decor|furnish/i],
  ["group-wine",          /specialty food|food & wine|grocer|wine shop|liquor/i],
  ["group-beauty",        /beauty|wellness|salon|\bspa\b|cosmetic/i],
  ["group-brush",         /art suppl|hobby|craft/i],
  ["group-wrench",        /hardware|services?\b|repair/i],
  ["group-mexican",       /mexican|latin|taco|tex-mex|salvador|peru|cuban/i],
  ["group-seafood",       /seafood|american|fish|oyster|steak|grill|burger/i],
  ["group-pizza",         /pizza|sandwich/i],
  ["group-coffee",        /coffee|caf[eé]|\btea\b/i],
  ["group-bars",          /\bbars?\b|wine|cocktail|\bpub|brew|beer/i],
  ["group-bakery",        /baker|dessert|pastr|ice cream|sweet/i],
  ["group-asian",         /asian|chinese|japanese|sushi|thai|vietnam|korean|indian|ramen|dim sum|filipin/i],
  ["group-italian",       /italian|deli/i],
  ["group-mediterranean", /mediterran|middle east|greek|turkish|lebanese|persian/i],
  ["group-vegetarian",    /vegetarian|vegan|plant/i],
  ["group-brunch",        /brunch|breakfast|diner/i],
];

function groupIconKey(group, section) {
  const g = String(group || "");
  for (const [key, re] of GROUP_RULES) if (re.test(g)) return key;
  return DIRECTORY_ICONS[section] ? section : "restaurants";   // "Other", or anything new
}

// A calendar with a tick: "book a table". Linked to a booking page.
const RESERVE_ICON = '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.8h17"/><path d="M8 3v4M16 3v4"/><path d="M8.6 15.1l2.3 2.3 4.6-4.7"/>';

function lookup(name) {
  if (name === "reserve") return RESERVE_ICON;
  if (name.startsWith("group-") && GROUP_ICONS[name.slice(6)]) return GROUP_ICONS[name.slice(6)];
  return DIRECTORY_ICONS[name] || EVENT_ICONS[name] || EVENT_ICONS.calendar;
}

/* The icon as an SVG element. Decorative by default (aria-hidden): every
   place that uses one carries the words beside it, or an aria-label on the
   link around it. */
function lineIconSvg(name, attrs = 'aria-hidden="true" focusable="false"', strokeWidth = 1.6) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" ${attrs}>${lookup(name)}</svg>`;
}

module.exports = { EVENT_ICONS, EVENT_RULES, DIRECTORY_ICONS, GROUP_ICONS, GROUP_RULES, RESERVE_ICON, eventIconKey, groupIconKey, lineIconSvg };
