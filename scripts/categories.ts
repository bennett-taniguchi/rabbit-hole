// What to pull from Wikidata. Each query's WHERE must bind ?item and ?sl (sitelink count,
// our popularity signal); its `group` names the subcategory its members fall under.
// `groupBy` adds subcategories from a property's values (e.g. cities by country).

export interface QuerySpec {
  group: string;
  where: string;
}

export interface CategorySpec {
  id: string;
  label: string;
  /** [singular, plural] for prompts: "a city", "cities in Japan" */
  noun: [string, string];
  /** Commons images are free; media categories (posters, covers) have none worth showing */
  images: boolean;
  /** property holding the picture; defaults to P18 */
  imageProp?: string;
  queries: QuerySpec[];
  groupBy?: string[];
  /** members matched by several queries keep only the first (birds are reptiles in the taxonomy) */
  exclusive?: boolean;
  /** keep at most this many members, most popular first */
  max: number;
}

const species = (taxon: string, minSl: number) =>
  `?item wdt:P105 wd:Q7432; wdt:P171+ wd:${taxon}; wikibase:sitelinks ?sl. FILTER(?sl > ${minSl})`;
const occupation = (occ: string, minSl: number) => `?item wdt:P106 wd:${occ}; wdt:P31 wd:Q5; wikibase:sitelinks ?sl. FILTER(?sl > ${minSl})`;
// athletes must have played for a team and not be better known as writers/scientists (Camus kept goal)
const athlete = (occ: string, minSl: number) =>
  `${occupation(occ, minSl)} ?item wdt:P54 ?team. FILTER NOT EXISTS { ?item wdt:P106 ?o. VALUES ?o { wd:Q36180 wd:Q169470 wd:Q4964182 wd:Q82955 wd:Q1622272 wd:Q901 } }`;
const instance = (classes: string[], minSl: number, extra = '') =>
  `VALUES ?c { ${classes.map((c) => `wd:${c}`).join(' ')} } ?item wdt:P31 ?c; wikibase:sitelinks ?sl. ${extra} FILTER(?sl > ${minSl})`;

export const CATEGORIES: CategorySpec[] = [
  {
    id: 'animals', label: 'Animals', noun: ['animal', 'animals'], images: true, max: 2500, exclusive: true,
    queries: [
      { group: 'Mammals', where: species('Q7377', 30) },
      { group: 'Birds', where: species('Q5113', 40) },
      { group: 'Reptiles', where: species('Q10811', 25) },
      { group: 'Amphibians', where: species('Q10908', 25) },
      { group: 'Fish', where: species('Q127282', 30) },
      { group: 'Sharks', where: species('Q7372', 15) },
      // insects as a whole time out; their big orders don't
      ...['Q28319', 'Q22671', 'Q22651', 'Q25375', 'Q25312', 'Q167810', 'Q26371', 'Q131250'].map((o) => ({ group: 'Insects', where: species(o, 25) })),
    ],
    groupBy: ['P141'],
  },
  {
    id: 'dinosaurs', label: 'Dinosaurs', noun: ['dinosaur', 'dinosaurs'], images: true, max: 800,
    // fossil-taxon genera: excludes modern birds (which are dinosaurs too)
    queries: [{ group: 'Dinosaurs', where: '?item wdt:P31 wd:Q23038290; wdt:P105 wd:Q34740; wdt:P171+ wd:Q430; wikibase:sitelinks ?sl. FILTER(?sl > 10)' }],
  },
  {
    id: 'people', label: 'Historical Figures', noun: ['historical figure', 'historical figures'], images: true, max: 3000,
    queries: [
      { group: 'Monarchs', where: occupation('Q116', 50) },
      { group: 'Politicians', where: occupation('Q82955', 100) },
      { group: 'Physicists', where: occupation('Q169470', 50) },
      { group: 'Chemists', where: occupation('Q593644', 50) },
      { group: 'Mathematicians', where: occupation('Q170790', 50) },
      { group: 'Inventors', where: occupation('Q205375', 40) },
      { group: 'Philosophers', where: occupation('Q4964182', 60) },
      { group: 'Painters', where: occupation('Q1028181', 50) },
      { group: 'Composers', where: occupation('Q36834', 50) },
      { group: 'Explorers', where: occupation('Q11900058', 40) },
      { group: 'Writers', where: occupation('Q36180', 80) },
    ],
    groupBy: ['P27'],
  },
  {
    id: 'cities', label: 'World Cities', noun: ['city', 'cities'], images: true, max: 4000,
    queries: [{ group: 'Cities', where: '?item wdt:P31/wdt:P279* wd:Q515; wikibase:sitelinks ?sl. FILTER(?sl > 40)' }],
    groupBy: ['P17'],
  },
  {
    id: 'countries', label: 'Countries', noun: ['country', 'countries'], images: true, imageProp: 'P41', max: 250,
    queries: [{ group: 'Countries', where: '?item wdt:P31 wd:Q3624078; wikibase:sitelinks ?sl.' }],
    groupBy: ['P30'],
  },
  {
    id: 'landmarks', label: 'Landmarks', noun: ['landmark', 'landmarks'], images: true, max: 2000,
    queries: [
      { group: 'Bridges', where: instance(['Q12280', 'Q158438', 'Q1068842'], 25) },
      { group: 'Skyscrapers & towers', where: instance(['Q11303', 'Q12518', 'Q11707'], 25) },
      { group: 'Monuments & statues', where: instance(['Q4989906', 'Q179700', 'Q570116'], 25) },
      { group: 'Palaces & castles', where: instance(['Q16560', 'Q23413', 'Q57821'], 25) },
      { group: 'Temples & churches', where: instance(['Q44539', 'Q16970', 'Q2977', 'Q32815', 'Q44613'], 25) },
      { group: 'Stadiums & arenas', where: instance(['Q483110', 'Q641226'], 30) },
      { group: 'Museums', where: instance(['Q33506', 'Q207694'], 30) },
    ],
    groupBy: ['P17'],
  },
  {
    id: 'food', label: 'Food & Dishes', noun: ['food', 'foods'], images: true, max: 2000,
    queries: [
      { group: 'Dishes', where: '?item wdt:P31/wdt:P279* wd:Q746549; wikibase:sitelinks ?sl. FILTER(?sl > 10)' },
      { group: 'Foods', where: '?item wdt:P279+ wd:Q2095; wdt:P18 ?img; wikibase:sitelinks ?sl. FILTER(?sl > 25)' },
    ],
    groupBy: ['P2012', 'P495'],
  },
  {
    id: 'inventions', label: 'Inventions & Discoveries', noun: ['invention or discovery', 'inventions and discoveries'], images: true, max: 1000,
    // places and people have "discovered" dates too: leave out anything with coordinates, and humans
    queries: [{ group: 'Inventions', where: '?item wdt:P575 ?d; wikibase:sitelinks ?sl. FILTER(?sl > 50) FILTER NOT EXISTS { ?item wdt:P625 ?c } FILTER NOT EXISTS { ?item wdt:P31 wd:Q5 }' }],
    groupBy: ['P31'],
  },
  {
    id: 'companies', label: 'Companies & Brands', noun: ['company', 'companies'], images: true, max: 1500,
    queries: [{ group: 'Companies', where: instance(['Q4830453', 'Q891723', 'Q6881511', 'Q783794', 'Q219577', 'Q1589009'], 30, '?item wdt:P571 ?d.') }],
    groupBy: ['P452', 'P17'],
  },
  {
    id: 'events', label: 'Wars & Events', noun: ['event', 'events'], images: true, max: 1500,
    queries: [
      { group: 'Wars', where: '?item wdt:P31/wdt:P279* wd:Q198; wdt:P580 ?d; wikibase:sitelinks ?sl. FILTER(?sl > 30)' },
      { group: 'Battles', where: instance(['Q178561'], 40) },
      { group: 'Revolutions', where: instance(['Q10931'], 30) },
      { group: 'Disasters', where: instance(['Q3839081', 'Q7944', 'Q8065', 'Q168983'], 40) },
    ],
  },
  {
    id: 'space', label: 'Space', noun: ['thing in space', 'things in space'], images: true, max: 800,
    queries: [
      { group: 'Planets', where: '?item wdt:P31/wdt:P279* wd:Q634; wikibase:sitelinks ?sl. FILTER(?sl > 30)' },
      { group: 'Moons', where: '?item wdt:P31/wdt:P279* wd:Q2537; wdt:P397 ?p; wikibase:sitelinks ?sl. FILTER(?sl > 25)' },
      { group: 'Stars', where: '?item wdt:P31/wdt:P279 wd:Q523; wikibase:sitelinks ?sl. FILTER(?sl > 40)' },
      { group: 'Space missions', where: '?item wdt:P31/wdt:P279* wd:Q2133344; wikibase:sitelinks ?sl. FILTER(?sl > 25)' },
    ],
    groupBy: ['P31', 'P397'],
  },
  {
    id: 'sports', label: 'Sports', noun: ['sports name', 'athletes and clubs'], images: true, max: 2000,
    queries: [
      { group: 'Footballers', where: athlete('Q937857', 70) },
      { group: 'Basketball players', where: athlete('Q3665646', 45) },
      { group: 'Tennis players', where: occupation('Q10833314', 45) },
      { group: 'Racing drivers', where: occupation('Q10841764', 45) },
      { group: 'Football clubs', where: instance(['Q476028'], 40) },
    ],
    groupBy: ['P27', 'P118'],
  },
  {
    id: 'novels', label: 'Novels & Authors', noun: ['book', 'books'], images: false, max: 1500,
    // novels are "literary work" with form = novel / play / novella (keeps scripture and treaties out)
    queries: [{ group: 'Books', where: '?item wdt:P31 wd:Q7725634; wdt:P7937 ?f; wdt:P50 ?a; wikibase:sitelinks ?sl. VALUES ?f { wd:Q8261 wd:Q25379 wd:Q149537 } FILTER(?sl > 25)' }],
    groupBy: ['P50', 'P136'],
  },
  {
    id: 'films', label: 'Films & TV', noun: ['film or show', 'films and shows'], images: false, max: 2000,
    queries: [
      { group: 'Films', where: instance(['Q11424'], 50) },
      { group: 'TV series', where: instance(['Q5398426'], 50) },
    ],
    groupBy: ['P57', 'P179', 'P136'],
  },
  {
    id: 'music', label: 'Music', noun: ['album or song', 'albums and songs'], images: false, max: 1500,
    queries: [
      { group: 'Albums', where: instance(['Q482994'], 25) },
      { group: 'Songs', where: instance(['Q7366', 'Q134556'], 40) },
    ],
    groupBy: ['P175', 'P136'],
  },
  {
    id: 'characters', label: 'Fictional Characters', noun: ['character', 'characters'], images: false, max: 2000,
    queries: [{ group: 'Characters', where: '?item wdt:P31/wdt:P279* wd:Q95074; wdt:P1441 ?w; wikibase:sitelinks ?sl. FILTER(?sl > 15)' }],
    groupBy: ['P1441', 'P1080'],
  },
];
