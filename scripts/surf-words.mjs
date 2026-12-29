// The surf guide's words, copied from the app (src/data/surfBreaks.ts and surfEtiquette.ts in the
// app's repository). Change both together. Facts and sources are in the app's content/surf-breaks.md:
// Beachsafe, Queensland Parks, Visit Noosa and surf forecast guides, checked 5 Nov 2026; recheck
// them every 6 to 12 months. When editing: never "safe", name the hidden hazard, and send nobody
// toward the river mouth or the bar.

export const SURF_GROUPS = [
  { id: 'points', title: 'The points', note: 'In order along the headland, from town' },
  { id: 'beaches', title: 'The open beaches', note: 'More swell, more rips' },
  { id: 'further', title: 'Further afield', note: 'Worth the drive on the right day' },
];

const POINTS_SEASON = 'Most often working from December to May, in cyclone season.';
const NO_LIFEGUARDS_PARK = 'No lifeguards in the national park, and swimmers in the bays.';

export const SURF_BREAKS = [
  {
    id: 'first-point',
    name: 'First Point',
    group: 'points',
    placeId: 'main-beach',
    type: 'Right-hand point',
    level: 'Longboards',
    about:
      'The point at the eastern end of Main Beach, closest to town and the gentlest of the points. Most of the year it peels slowly along the sand, a wave for longboards; on a big cyclone swell at low tide it can turn hollow.',
    swell: 'A bigger east swell',
    wind: 'South or south east, or light',
    season: POINTS_SEASON,
    forWho:
      'Longboarders and improvers on a small day. When the points are on it is one of the busiest line-ups in Noosa, with surf schools and swimmers close by.',
    hazards: [
      'Crowds. On a good swell the line-up is packed.',
      'Rocks around the point, where you get in and out.',
      'Swimmers and learners nearby. Keep well outside the flags on Main Beach.',
    ],
    gettingThere: 'At the eastern end of Main Beach, a short walk from Hastings St.',
    cam: { name: 'the First Point cam', url: 'https://www.swellnet.com/surfcams/australia/queensland/first-point' },
  },
  {
    id: 'johnsons',
    // Called Little Cove, not Johnsons (Sam, 16 Nov 2026: no one really calls it Johnson's). The id stays.
    name: 'Little Cove',
    group: 'points',
    placeId: 'little-cove',
    type: 'Right-hand point',
    level: 'Improvers',
    about:
      'Off the point at Little Cove, where the boardwalk meets the national park. Often a mellow wave for surfers who can already stand and turn, but it can also be the most hollow of the points.',
    swell: 'A bigger east swell',
    wind: 'South or light',
    tide: 'Low, on the rising tide',
    season: POINTS_SEASON,
    forWho: 'Improvers on a small day. When the swell is up it gets steep and crowded, so leave it to the regulars.',
    hazards: [
      'Rocks along the point, and getting in and out over them.',
      'Crowds when it is working.',
      'Swimmers in Little Cove, and no lifeguards.',
    ],
    gettingThere: 'About five minutes from Hastings St along the boardwalk on Park Road.',
  },
  {
    id: 'national-park',
    name: 'National Park',
    group: 'points',
    placeId: 'coastal-walk',
    type: 'Right-hand point',
    level: 'Experienced',
    about:
      'Locals call it Nationals: the long point along the boulders below the car park at the national park entrance, running from Boiling Pot towards Little Cove. A long, high quality wave when there is enough swell, and a serious one.',
    swell: 'A bigger east to south swell',
    wind: 'South or south east, or light',
    season: POINTS_SEASON,
    forWho: 'Experienced surfers. It is fast, rocky and busy when it is good.',
    hazards: [
      'Boulders line the whole point, and you get in and out over them.',
      'Crowds on a good swell, and drop-ins.',
      NO_LIFEGUARDS_PARK,
    ],
    gettingThere: 'In front of the car park at the national park entrance, at the end of Park Road. The car park fills early.',
  },
  {
    id: 'boiling-pot',
    name: 'Boiling Pot',
    group: 'points',
    placeId: 'boiling-pot',
    type: 'Right-hand point',
    level: 'Experienced',
    about:
      'Below the first lookout on the coastal walk, where the swell churns through the rocks. Fast and powerful, and often called the most intense of the points.',
    swell: 'A bigger east swell',
    wind: 'South or light',
    season: POINTS_SEASON,
    forWho: 'Experienced surfers only. Watch it from the lookout first.',
    hazards: ['Rocks right where it breaks.', 'Powerful waves and a crowded take-off.', NO_LIFEGUARDS_PARK],
    gettingThere: '300 m along the coastal walk from the national park entrance at the end of Park Road, on a sealed path.',
  },
  {
    id: 'tea-tree',
    name: 'Tea Tree',
    group: 'points',
    placeId: 'tea-tree-bay',
    type: 'Right-hand point',
    level: 'Improvers up',
    about:
      'A boulder-lined point inside the national park, and the most consistent of the points. Long walls peel along the rocks into the bay, steeper and sometimes hollow when the swell is up.',
    swell: 'A bigger east to south swell',
    wind: 'South east, or light',
    tide: 'Around mid tide',
    season: POINTS_SEASON,
    forWho:
      'Surfers who can already turn and hold a line. On a small day it is a good longboard wave; bigger, it gets fast and crowded. Learners are better off at Main Beach with a lesson.',
    hazards: [
      'Boulders all along the point, and urchins. Getting in and out over the rocks is the tricky part.',
      'Crowds. On a good swell the line-up is packed and drop-ins happen.',
      NO_LIFEGUARDS_PARK,
    ],
    gettingThere:
      'About ten minutes along the coastal track from the national park entrance at the end of Park Road, or about 40 minutes from Hastings St by the boardwalk. Toilets and water near the bay.',
  },
  {
    id: 'granite-bay',
    name: 'Granite Bay',
    group: 'points',
    placeId: 'granite-bay',
    type: 'Right-hand point',
    level: 'Experienced',
    about:
      'The outer point, on the eastern side of Granite Bay, and the quietest. It picks up more swell than the points closer to town, but it is a long walk with a board.',
    swell: 'A bigger east to south swell',
    tide: 'Any tide',
    season: POINTS_SEASON,
    forWho: 'Experienced surfers who are happy a long way from help.',
    hazards: ['Rocks, urchins and rips.', 'A long walk out, and no lifeguards in the national park.'],
    gettingThere:
      'About 25 minutes along the coastal track from the national park entrance at the end of Park Road. From Dolphin Point on, the track is unsealed, with steps and steep bits.',
  },
  {
    id: 'main-beach',
    name: 'Main Beach',
    group: 'beaches',
    placeId: 'main-beach',
    type: 'Beach break',
    level: 'Learners',
    about:
      'Noosa’s patrolled beach faces north across the bay, sheltered by the headland, so the waves are usually small and gentle. Surf schools teach here every day.',
    forWho: 'First-timers, ideally with a lesson. The flags are for swimmers, so boards stay outside them.',
    hazards: [
      'Rips, especially near and west of the groyne.',
      'The river mouth further west: its sandbanks shift and the tide runs hard. Stay well away from it.',
      'Heavy shorebreak on some days, and shallow sandbars.',
    ],
    gettingThere: 'At the end of Hastings St.',
    cam: { name: 'the Noosa Heads cam', url: 'https://www.swellnet.com/surfcams/australia/queensland/noosa-heads' },
  },
  {
    id: 'alexandria-bay',
    name: 'Alexandria Bay',
    group: 'beaches',
    placeId: 'alexandria-bay',
    type: 'Beach break',
    level: 'Experienced',
    about:
      'A 1.2 km beach on the open eastern side of the headland, with peaks up and down it. When the points are too small, this is where surfers usually go.',
    swell: 'Most swells',
    wind: 'West',
    tide: 'Any tide',
    forWho: 'Experienced surfers who can read a rip. It is a long way from help.',
    hazards: [
      'Strong rips. Beachsafe rates it 6 out of 10, with many rescues here.',
      'No lifeguards, and Queensland Parks calls its currents and surf particularly dangerous.',
      'Rocks at both ends. Keep out of the fenced dunes behind the beach.',
    ],
    gettingThere:
      'Over the headland from the north end of Sunshine Beach, or along the coastal walk past Hells Gates, 2.7 km from the end of Park Road.',
  },
  {
    id: 'sunshine-beach',
    name: 'Sunshine Beach',
    group: 'beaches',
    placeId: 'sunshine-beach',
    type: 'Beach break',
    level: 'Improvers up',
    about:
      'A long open beach with peaks the length of it, the start of 15 km of beach breaks heading south. The north end is more exposed and powerful, a spot for experienced locals.',
    swell: 'A moderate east swell',
    wind: 'West',
    tide: 'Higher tide',
    forWho: 'Improvers on a small, clean day near the village; the north end for experienced surfers.',
    hazards: [
      'Strong rips and a deep trough close to shore.',
      'Crowds and locals when it is good.',
      'Patrolled at the village end: surf well outside the flags.',
    ],
    gettingThere: 'Below the Sunshine Beach village, about five minutes’ drive from Noosa Heads.',
  },
  {
    id: 'castaways-marcus',
    name: 'Castaways and Marcus',
    group: 'beaches',
    placeId: 'castaways-beach',
    type: 'Beach break',
    level: 'Experienced',
    about: 'Long, quiet stretches of beach between Sunshine and Peregian, with banks that shift from swell to swell.',
    swell: 'A moderate east swell',
    wind: 'West',
    tide: 'Higher tide',
    forWho: 'Experienced surfers. There are no lifeguards along here.',
    hazards: ['Strong rips along the whole beach.', 'No lifeguards, and few people around.'],
    gettingThere: 'Off David Low Way, between Sunshine Beach and Peregian.',
  },
  {
    id: 'peregian',
    name: 'Peregian',
    group: 'beaches',
    placeId: 'peregian-beach',
    type: 'Beach break',
    level: 'Improvers up',
    about: 'Beach breaks in front of the village, a little faster than up by the headland.',
    swell: 'A moderate east swell',
    wind: 'West',
    tide: 'Higher tide',
    forWho: 'Improvers on a small day, more experienced surfers when it is bigger.',
    hazards: ['Rips along the beach.', 'Patrolled near the surf club: surf well outside the flags.'],
    gettingThere: 'In front of the Peregian Beach village, south of Sunshine Beach along David Low Way.',
  },
  {
    id: 'coolum',
    name: 'Coolum',
    group: 'further',
    placeId: 'coolum-beach',
    type: 'Beach break',
    level: 'Improvers up',
    about: 'A long, patrolled beach south of Peregian, with breaks along its length.',
    swell: 'A south east swell',
    wind: 'South west',
    tide: 'Around mid tide',
    forWho: 'Improvers on a small day, more experienced surfers when it is bigger.',
    hazards: ['Rips and rocks.', 'Busy in the water when it is on.', 'Patrolled near the surf club: surf well outside the flags.'],
    gettingThere: 'Further south past Peregian, along David Low Way.',
  },
  {
    id: 'double-island-point',
    name: 'Double Island Point',
    group: 'further',
    placeId: 'double-island-point',
    type: 'Long sandy point',
    level: 'Longboards',
    about:
      'A long, sandy point break that peels for over a kilometre on a good day, sheltered and usually uncrowded, up the beach from the North Shore.',
    swell: 'An east swell',
    forWho: 'Longboarders and improvers on a small day, if you have a 4WD and the time.',
    hazards: [
      'Remote: no lifeguards, and a long way from help.',
      'Sharks and rocks.',
      'Beach driving: 4WD only, with a permit, and only around low tide.',
    ],
    gettingThere: 'A long 4WD run up the beach from the Noosa North Shore ferry, with a vehicle access permit.',
  },
];

/** What every surfer should know before paddling out here, from the Noosa World Surfing Reserve's Surfer Code. */
export const SURF_CODE = [
  'No lifeguards at the points, Alexandria Bay, Castaways or Marcus. Queensland Parks advises against swimming around the national park.',
  'Wear a leg rope. The surfer closest to the breaking wave has it, so don’t drop in or paddle round the inside.',
  'Keep clear of swimmers and the flags, and well away from the river mouth and the bar.',
];

export const SURF_SOURCES =
  'From Surf Life Saving’s Beachsafe, Queensland Parks, Visit Noosa and surf forecast guides, checked 5 Nov 2026.';

export const ETIQUETTE_INTRO = 'The waves here get busy. Four simple things keep it fun, and stop people getting hurt.';

/** The four that matter most, each with its picture (surf-drawings.json, made by the app's scripts/surf-drawings.mjs). `shows` is the picture in words. */
export const ETIQUETTE_RULES = [
  {
    id: 'inside',
    title: 'Closest to the break has it',
    text: 'The surfer nearest the white water gets the wave. Everyone else pulls back.',
    shows: 'Two surfers paddle for the same wave. The one beside the white water has it, the other pulls back.',
  },
  {
    id: 'dropIn',
    title: 'Don’t drop in',
    text: 'Once someone is up and riding, it’s their wave. Taking off in front of them is how people get hurt.',
    shows: 'A surfer is riding a wave and another takes off right in front of them.',
  },
  {
    id: 'snake',
    title: 'Don’t snake',
    text: 'Paddling round someone to get inside them is pushing in. Wait your turn.',
    shows: 'A surfer paddles round someone who is waiting, to get closer to where the wave breaks.',
  },
  {
    id: 'wide',
    title: 'Paddle out wide',
    text: 'Go round the people riding, not through them. Caught by a big one? Take the white water and hold on to your board.',
    shows: 'A surfer paddles out round the end of the wave, well away from someone riding it.',
  },
];

/** The rest, a line each. */
export const ETIQUETTE_MORE = [
  { title: 'Wear a leg rope', text: 'Every time. A loose board can knock someone out.' },
  { title: 'Start at Main Beach', text: 'Learn by the groyne, where the surf schools go, before you try the points. Never push a learner in front of someone riding.' },
  { title: 'Give swimmers room', text: 'Keep well away from them, and from the flags.' },
  { title: 'Say g’day', text: 'The points are the locals’ home break. Be polite, take your turn and don’t expect every wave.' },
  { title: 'On something bigger?', text: 'Paddleboards are heavy, so go wide and share the waves around. Boats and jet skis, stay well clear of surfers.' },
  { title: 'Not sure? Sit it out', text: 'Watch from the beach first, and only go out if you’re confident in the conditions.' },
];

export const ETIQUETTE_SOURCE =
  'Our own words, from the Noosa World Surfing Reserve’s surf codes, read 29 Dec 2026. The reserve takes in Main Beach, the points, Alexandria Bay and Sunshine.';

/** Their own page. */
export const ETIQUETTE_URL = 'https://www.noosaworldsurfingreserve.com.au/community-surf-safe/';
