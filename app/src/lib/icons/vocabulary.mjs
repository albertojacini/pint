// The Provision icon vocabulary: the closed set an icon is built from. Plain
// JS so the app (to draw an icon) and the Node scripts (to check one, in
// tooling/scripts/research/edits.mjs) read the same file.
//
// A rule, not researched data (docs/adr/0001-prod-is-the-source-of-truth.md):
// it grows only in a pull request, checked by eye, never from the Enrichment
// pipeline. A Provision that nothing here fits is left "no fit", with the
// missing entry described, until one is added.
//
// An icon spec (gov_provisions.icon) is
//   { mark: Mark, badge?: Mark, tone?: string } | { logo: string }
//   Mark = { glyph: string } | { text: string }
// drawn as a tile in the color of the Provision's root Category (or `tone`,
// a thing's own color, like a metro line's) with the mark in white, and the
// badge in a corner, only to tell siblings apart. Drawn by
// app/src/components/provisions/provision-icon.tsx.

/**
 * Glyphs: Lucide icon names (lucide-react, PascalCase), each with what it
 * stands for. A glyph shows the concrete thing or the person served, never an
 * abstraction. The names in `custom` are not in Lucide and are drawn below.
 */
export const glyphs = {
  // Transport
  TrainFrontTunnel: 'Metro networks',
  TrainFront: 'Trains and rail services',
  TramFront: 'Trams and tram networks',
  BusFront: 'Buses and bus networks',
  Bus: 'Coaches, school and dedicated bus services',
  Trolleybus: 'Trolleybuses and trolleybus networks',
  CarTaxiFront: 'Taxis',
  CarFront: 'Cars, hire with driver, things done to a car',
  Car: 'Private cars, car sharing and pooling',
  Bike: 'Bicycles, cycle lanes and bike sharing',
  KickScooter: 'Kick scooters, e-scooters',
  MotorScooter: 'Mopeds and motor scooters',
  Ship: 'Boats, ferries and navigation',
  Anchor: 'Ports, docks and moorings',
  Plane: 'Airports and air transport',
  Truck: 'Lorries and freight transport',
  Package: 'Goods, deliveries, loading bays',
  Waypoints: 'Public transport as a whole network',
  TicketPercent: 'Fare concessions and discounted passes',
  Footprints: 'Pedestrians and pedestrian areas',
  Accessibility: 'People with disabilities',
  Milestone: 'Roads and the road network',
  Signpost: 'Road signs and wayfinding',
  TrafficCone: 'Bollards, roadworks barriers, street furniture against parking',
  TrafficLight: 'Traffic lights',
  Lightbulb: 'Street lighting',
  Shovel: 'Digging up streets and roadworks',
  Snowflake: 'Snow clearing and winter services',
  Headset: 'Operations centres and support services',
  UserCog: 'Mobility managers and coordinators',
  Cctv: 'Cameras and enforcement',
  Radar: 'Traffic monitoring and control systems',
  ParkingMeter: 'Paid on-street parking',
  SquareParking: 'Car parks',
  Warehouse: 'Garages, depots, sheltered storage',
  Ban: 'Bans and prohibitions',
  Leaf: 'Low-emission rules and clean air',
  Coins: 'Charges and tolls paid to use something',
  Map: 'Plans and zoning',
  // Finance and economy
  Receipt: 'Taxes and bills',
  Banknote: 'Payments, grants paid in money',
  HandCoins: 'Subsidies and contributions to people',
  PiggyBank: 'Savings, reserves and funds',
  Percent: 'Rates and discounts',
  Landmark: 'Public bodies and institutions',
  Building2: 'Companies and stakes in them',
  Store: 'Shops and retail',
  ShoppingBasket: 'Street markets and food shopping',
  Briefcase: 'Businesses and business support',
  Factory: 'Industry',
  Wheat: 'Agriculture',
  Wifi: 'Public Wi-Fi and broadband',
  Armchair: 'Outdoor seating and street furniture',
  Hotel: 'Hotels and accommodation',
  BedDouble: 'Overnight stays',
  // Government and safety
  Vote: 'Elections and votes',
  IdCard: 'Identity documents and civil registry',
  FileText: 'Documents and records',
  Scale: 'Rights, rules and fairness',
  Gavel: 'Courts and rulings',
  Shield: 'Police and public order',
  Siren: 'Emergencies and rescue',
  FireExtinguisher: 'Fire services',
  Megaphone: 'Public information and consultation',
  Users: 'Groups of people, participation',
  Handshake: 'Agreements between bodies',
  // Utilities and environment
  PlugZap: 'Electric charging',
  Zap: 'Electricity',
  Flame: 'Gas and heating',
  Droplets: 'Water supply',
  Waves: 'Rivers, canals and flood protection',
  Recycle: 'Waste collection and recycling',
  TreeDeciduous: 'Street trees and parks',
  Trees: 'Woods and green areas',
  Dog: 'Pets and animal welfare',
  Bird: 'Wildlife and nature',
  Wind: 'Air quality',
  Sun: 'Summer, heat, outdoor seasons',
  // Housing and the city
  House: 'Homes and residents',
  Building: 'Public housing and buildings',
  Construction: 'Building works and permits',
  Hammer: 'Renovation and repairs',
  KeyRound: 'Renting and allocating homes',
  Cross: 'Cemeteries',
  // People and services
  Baby: 'Infants and families with small children',
  School: 'Schools and school streets',
  GraduationCap: 'Education and training',
  Backpack: 'Schoolchildren',
  BookOpen: 'Learning and reading',
  Library: 'Libraries',
  Hospital: 'Hospitals',
  Stethoscope: 'Doctors and primary care',
  Pill: 'Medicines and pharmacies',
  HeartPulse: 'Health and emergency care',
  HeartHandshake: 'Social care and support',
  PersonStanding: 'Individuals and personal services',
  Utensils: 'School meals and canteens',
  Theater: 'Theatres and performing arts',
  Music: 'Music',
  Palette: 'Visual arts and museums',
  Trophy: 'Sports events',
  Dumbbell: 'Sports facilities',
  Tent: 'Camping and youth activities',
}

/**
 * Glyphs Lucide does not have, drawn here on its 24px grid with its stroke
 * (2, round caps and joins, no fill): Lucide's own node format, an array of
 * [element, attributes].
 */
export const custom = {
  TrafficLight: [
    ['rect', { x: '7', y: '2', width: '10', height: '20', rx: '3' }],
    ['circle', { cx: '12', cy: '7', r: '1.5' }],
    ['circle', { cx: '12', cy: '12', r: '1.5' }],
    ['circle', { cx: '12', cy: '17', r: '1.5' }],
  ],
  KickScooter: [
    ['circle', { cx: '5', cy: '18', r: '2' }],
    ['circle', { cx: '19', cy: '18', r: '2' }],
    ['path', { d: 'M7 18h8l3-14' }],
    ['path', { d: 'M15 4h5' }],
  ],
  MotorScooter: [
    ['circle', { cx: '6', cy: '17', r: '3' }],
    ['circle', { cx: '18', cy: '17', r: '3' }],
    ['path', { d: 'M9 17h5a4 4 0 0 1 4-4V6h2' }],
    ['path', { d: 'M5 10h5' }],
  ],
  Trolleybus: [
    ['path', { d: 'M9 8l3-6' }],
    ['path', { d: 'M13 8l3-6' }],
    ['rect', { x: '4', y: '8', width: '16', height: '12', rx: '2' }],
    ['path', { d: 'M4 14h16' }],
    ['path', { d: 'M7 20v2' }],
    ['path', { d: 'M17 20v2' }],
    ['path', { d: 'M8 17h.01' }],
    ['path', { d: 'M16 17h.01' }],
  ],
}

/**
 * Badges: the only marks a badge can be, each with its one meaning. A badge
 * is added only when a sibling (same Entity, same Category) would otherwise
 * look the same, and is hidden under 24px.
 */
export const badges = [
  { mark: { text: 'P' }, meaning: 'Parking' },
  { mark: { text: '€' }, meaning: 'A fee or a charge' },
  { mark: { text: '!' }, meaning: 'An exceptional case' },
  { mark: { glyph: 'Smartphone' }, meaning: 'Booked or found through an app; free-floating' },
  { mark: { glyph: 'MapPin' }, meaning: 'At fixed stations' },
  { mark: { glyph: 'Lock' }, meaning: 'Reserved for some users' },
  { mark: { glyph: 'Zap' }, meaning: 'Electric' },
  { mark: { glyph: 'Check' }, meaning: 'Licensed or authorised' },
  { mark: { glyph: 'Users' }, meaning: 'Shared between people' },
  { mark: { glyph: 'TrainFront' }, meaning: 'Interchange with rail' },
  { mark: { glyph: 'Car' }, meaning: 'For cars' },
  { mark: { glyph: 'Bike' }, meaning: 'For bicycles' },
  { mark: { glyph: 'Accessibility' }, meaning: 'For people with disabilities' },
  { mark: { glyph: 'Backpack' }, meaning: 'For schoolchildren' },
  { mark: { glyph: 'Vote' }, meaning: 'For elections' },
  { mark: { glyph: 'ArrowUp' }, meaning: 'Lifted and taken away' },
]

/**
 * Logos: the real marks of branded things, used whole as the icon ({ logo }).
 * Assets in app/public/icons/logos/, served at /icons/logos/.
 *   native: the logo in its own colors, edge to edge, the tile filled with
 *     `background` so the two melt; for a logo that is already a solid tile.
 *   knockout: the logo's silhouette in white on the Category tile; for a logo
 *     on a transparent background.
 *   fit: cover, the logo is itself a square and fills the tile; contain, it sits in it.
 */
export const logos = {
  atm: {
    name: 'ATM',
    asset: 'atm.svg',
    treatment: 'knockout',
    background: '#ffffff',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:ATM_Milano_-_logo_(Italy,_1972).svg',
    license: 'Public domain',
  },
  metro: {
    name: 'Metropolitana',
    asset: 'metro.svg',
    treatment: 'native',
    background: '#e7271e',
    fit: 'cover',
    source: 'https://commons.wikimedia.org/wiki/File:Logo_Metropolitane_Italia.svg',
    license: 'Public domain',
  },
  m1: {
    name: 'Linea M1',
    asset: 'm1.svg',
    treatment: 'native',
    background: '#ee2e24',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:Milano_linea_M1.svg',
    license: 'Public domain',
  },
  m2: {
    name: 'Linea M2',
    asset: 'm2.svg',
    treatment: 'native',
    background: '#5d9732',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:Milano_linea_M2.svg',
    license: 'Public domain',
  },
  m3: {
    name: 'Linea M3',
    asset: 'm3.svg',
    treatment: 'native',
    background: '#fdb813',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:Milano_linea_M3.svg',
    license: 'Public domain',
  },
  m4: {
    name: 'Linea M4',
    asset: 'm4.svg',
    treatment: 'native',
    background: '#1b3b6a',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:Milano_linea_M4.svg',
    license: 'Public domain',
  },
  m5: {
    name: 'Linea M5',
    asset: 'm5.svg',
    treatment: 'native',
    background: '#998ec4',
    fit: 'contain',
    source: 'https://commons.wikimedia.org/wiki/File:Milano_linea_M5.svg',
    license: 'Public domain',
  },
}

/** One color per root Category, by key. Mid-dark, so a white mark reads on it. */
export const palette = {
  'government-and-administration': '#5b54a8',
  finance: '#b4542d',
  'public-safety-and-justice': '#3d4f66',
  'defence-and-foreign-affairs': '#56602a',
  economy: '#0f7f86',
  labour: '#8a5a2b',
  'transport-and-infrastructure': '#1f6fb2',
  'energy-and-utilities': '#b06d00',
  environment: '#2f8f5b',
  'housing-and-urban-development': '#8b4f8f',
  health: '#c0392b',
  education: '#a87a0e',
  'social-protection': '#c2416b',
  'culture-sport-and-leisure': '#6d3fa0',
}

/** The color of a tile when the root is unknown. */
export const NEUTRAL = '#6b7280'

/** Text marks are at most this long, or TEXT_MAX_TAX for a Provision under TAX_CATEGORY (TARI). */
export const TEXT_MAX = 3
export const TEXT_MAX_TAX = 4
export const TAX_CATEGORY = 'taxes-and-fees'
