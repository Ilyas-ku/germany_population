// Indicator metadata and UI strings (English / German).
// fmt: "int" | "pct" | "num1" | "num2" | "eur" | "dens" | "m2" | "yrs" | "chg"
// scheme: "seq" (light -> dark blue) or "div" (decline orange <-> growth blue)
window.GROUPS = [
  { id: "people", en: "People", de: "Bevölkerung" },
  { id: "age", en: "Age", de: "Alter" },
  { id: "origin", en: "Citizenship & origin", de: "Staatsangehörigkeit & Herkunft" },
  { id: "nat", en: "Citizens of …", de: "Staatsangehörige von …" },
  { id: "social", en: "Religion & marital status", de: "Religion & Familienstand" },
  { id: "hh", en: "Households & families", de: "Haushalte & Familien" },
  { id: "housing", en: "Housing", de: "Wohnen" },
  { id: "buildings", en: "Buildings", de: "Gebäude" },
  { id: "heat", en: "Heating", de: "Heizung" },
];

window.INDICATORS = [
  // people
  { k: "pop", g: "people", fmt: "int", en: "Population", de: "Einwohner",
    den: "Residents on 15 May 2022.", dde: "Einwohnerinnen und Einwohner am 15. Mai 2022.", log: true },
  { k: "density", g: "people", fmt: "dens", en: "Population density", de: "Bevölkerungsdichte",
    den: "Residents per km² of land.", dde: "Einwohner je km² Landfläche.", log: true },
  { k: "chg", g: "people", fmt: "chg", scheme: "div", en: "Population change 2011–2022", de: "Bevölkerungsveränderung 2011–2022",
    den: "Change between the 2011 and 2022 census grids. The two censuses differ in method, so treat small changes with care.",
    dde: "Veränderung zwischen den Gitterdaten der Zensus 2011 und 2022. Die Methoden unterscheiden sich; kleine Veränderungen vorsichtig interpretieren." },
  // age
  { k: "age", g: "age", fmt: "yrs", en: "Average age", de: "Durchschnittsalter",
    den: "Average age of residents.", dde: "Durchschnittsalter der Einwohner." },
  { k: "u18", g: "age", fmt: "pct", en: "Under 18", de: "Unter 18 Jahre",
    den: "Share of residents aged under 18.", dde: "Anteil der Einwohner unter 18 Jahren." },
  { k: "a18_29", g: "age", fmt: "pct", en: "Aged 18–29", de: "18 bis 29 Jahre",
    den: "Share of residents aged 18 to 29.", dde: "Anteil der Einwohner von 18 bis 29 Jahren." },
  { k: "a65", g: "age", fmt: "pct", en: "Aged 65+", de: "65 Jahre und älter",
    den: "Share of residents aged 65 or older.", dde: "Anteil der Einwohner ab 65 Jahren." },
  { k: "a80", g: "age", fmt: "pct", en: "Aged 80+", de: "80 Jahre und älter",
    den: "Share of residents aged 80 or older.", dde: "Anteil der Einwohner ab 80 Jahren." },
  { k: "oadr", g: "age", fmt: "num1", unit: { en: " per 100", de: " je 100" }, en: "Old-age dependency ratio", de: "Altenquotient",
    den: "Residents aged 65+ per 100 residents aged 18–64.", dde: "Einwohner ab 65 je 100 Einwohner von 18 bis 64 Jahren." },
  { k: "ageidx", g: "age", fmt: "int", unit: { en: " per 100", de: " je 100" }, en: "Ageing index", de: "Alterungsindex",
    den: "Residents aged 65+ per 100 residents under 18.", dde: "Einwohner ab 65 je 100 Einwohner unter 18 Jahren." },
  // origin
  { k: "foreign", g: "origin", fmt: "pct", en: "Foreign nationals", de: "Ausländeranteil",
    den: "Share of residents without German citizenship.", dde: "Anteil der Einwohner ohne deutsche Staatsangehörigkeit." },
  { k: "foreign_eu", g: "origin", fmt: "pct", en: "EU citizens (non-German)", de: "EU-Ausländer",
    den: "Share of residents with citizenship of another EU-27 country.", dde: "Anteil der Einwohner mit Staatsangehörigkeit eines anderen EU-27-Staates." },
  { k: "foreign_noneu", g: "origin", fmt: "pct", en: "Non-EU foreign nationals", de: "Nicht-EU-Ausländer",
    den: "Share of residents with a citizenship from outside the EU.", dde: "Anteil der Einwohner mit Staatsangehörigkeit außerhalb der EU." },
  { k: "bornabroad", g: "origin", fmt: "pct", en: "Born abroad", de: "Im Ausland geboren",
    den: "Share of residents born outside Germany.", dde: "Anteil der Einwohner mit Geburtsland außerhalb Deutschlands." },
  { k: "dual", g: "origin", fmt: "pct", en: "German + another citizenship", de: "Deutsch + weitere Staatsangehörigkeit",
    den: "Share of residents with German and at least one foreign citizenship.", dde: "Anteil der Einwohner mit deutscher und mindestens einer weiteren Staatsangehörigkeit." },
  // nationalities
  ...[["tr", "Turkey", "Türkei"], ["pl", "Poland", "Polen"], ["ro", "Romania", "Rumänien"], ["ua", "Ukraine", "Ukraine"],
    ["it", "Italy", "Italien"], ["hr", "Croatia", "Kroatien"], ["gr", "Greece", "Griechenland"], ["ru", "Russia", "Russland"],
    ["ba", "Bosnia and Herzegovina", "Bosnien und Herzegowina"], ["at", "Austria", "Österreich"], ["nl", "Netherlands", "Niederlande"],
    ["kz", "Kazakhstan", "Kasachstan"]].map(([c, en, de]) => ({
      k: "c_" + c, g: "nat", fmt: "pct", en, de,
      den: `Share of residents with ${en === "Netherlands" ? "Dutch" : en} citizenship.`,
      dde: `Anteil der Einwohner mit Staatsangehörigkeit ${de}.`,
    })),
  // social
  { k: "cath", g: "social", fmt: "pct", en: "Roman Catholic", de: "Römisch-katholisch",
    den: "Share of residents who are members of the Roman Catholic Church.", dde: "Anteil der Mitglieder der römisch-katholischen Kirche." },
  { k: "prot", g: "social", fmt: "pct", en: "Protestant (EKD)", de: "Evangelisch",
    den: "Share of residents who are members of a Protestant regional church (EKD).", dde: "Anteil der Mitglieder einer evangelischen Landeskirche (EKD)." },
  { k: "relother", g: "social", fmt: "pct", en: "Other religion / none", de: "Sonstige / keine Religion",
    den: "Share of residents not in the Catholic or EKD churches (other, none or not stated).", dde: "Anteil der Einwohner ohne Mitgliedschaft in katholischer oder evangelischer Kirche (sonstige, keine, ohne Angabe)." },
  { k: "married", g: "social", fmt: "pct", en: "Married", de: "Verheiratet",
    den: "Share of all residents (incl. children) who are married or in a registered partnership.", dde: "Anteil aller Einwohner (inkl. Kinder), die verheiratet oder verpartnert sind." },
  { k: "single", g: "social", fmt: "pct", en: "Never married", de: "Ledig",
    den: "Share of all residents (incl. children) who have never married.", dde: "Anteil aller Einwohner (inkl. Kinder), die ledig sind." },
  { k: "divorced", g: "social", fmt: "pct", en: "Divorced", de: "Geschieden",
    den: "Share of all residents who are divorced (or whose partnership was dissolved).", dde: "Anteil der geschiedenen Einwohner (inkl. aufgehobener Lebenspartnerschaften)." },
  { k: "widowed", g: "social", fmt: "pct", en: "Widowed", de: "Verwitwet",
    den: "Share of all residents who are widowed.", dde: "Anteil der verwitweten Einwohner." },
  // households
  { k: "hhsize", g: "hh", fmt: "num2", unit: { en: " people", de: " Personen" }, en: "Average household size", de: "Durchschnittliche Haushaltsgröße",
    den: "People per private household.", dde: "Personen je privatem Haushalt." },
  { k: "hh1", g: "hh", fmt: "pct", en: "Single-person households", de: "Einpersonenhaushalte",
    den: "Share of private households with one person.", dde: "Anteil der Einpersonenhaushalte an allen privaten Haushalten." },
  { k: "hh5", g: "hh", fmt: "pct", en: "Households of 5+ people", de: "Haushalte mit 5+ Personen",
    den: "Share of private households with five or more people.", dde: "Anteil der Haushalte mit fünf oder mehr Personen." },
  { k: "couplekids", g: "hh", fmt: "pct", en: "Couples with children", de: "Paare mit Kindern",
    den: "Share of households that are couples with children.", dde: "Anteil der Haushalte von Paaren mit Kindern." },
  { k: "singlepar", g: "hh", fmt: "pct", en: "Single parents", de: "Alleinerziehende",
    den: "Share of households that are single parents.", dde: "Anteil der Haushalte von Alleinerziehenden." },
  { k: "senioronly", g: "hh", fmt: "pct", en: "Senior-only households", de: "Reine Seniorenhaushalte",
    den: "Share of households in which everyone is 65 or older.", dde: "Anteil der Haushalte, in denen ausschließlich Personen ab 65 leben." },
  { k: "famkids", g: "hh", fmt: "pct", en: "Families with children under 18", de: "Familien mit Kindern unter 18",
    den: "Share of nuclear families with at least one child under 18.", dde: "Anteil der Kernfamilien mit mindestens einem Kind unter 18." },
  // housing
  { k: "rent", g: "housing", fmt: "eur", en: "Net rent per m²", de: "Nettokaltmiete je m²",
    den: "Average net cold rent per m² of rented dwellings in residential buildings.", dde: "Durchschnittliche Nettokaltmiete je m² vermieteter Wohnungen in Wohngebäuden." },
  { k: "owner", g: "housing", fmt: "pct", en: "Owner-occupied", de: "Eigentümerquote",
    den: "Share of occupied dwellings lived in by their owners.", dde: "Anteil der von Eigentümern bewohnten Wohnungen." },
  { k: "vacancy", g: "housing", fmt: "pct", en: "Vacant dwellings", de: "Leerstandsquote",
    den: "Share of dwellings that were empty on census day.", dde: "Anteil der am Stichtag leerstehenden Wohnungen." },
  { k: "mvacancy", g: "housing", fmt: "pct", en: "Market-active vacancy", de: "Marktaktiver Leerstand",
    den: "Vacant dwellings available on the market within 3 months (excludes long-term vacancy).", dde: "Leerstehende Wohnungen, die innerhalb von drei Monaten verfügbar sind (ohne langfristigen Leerstand)." },
  { k: "spp", g: "housing", fmt: "m2", en: "Living space per resident", de: "Wohnfläche je Bewohner",
    den: "Average living space per resident.", dde: "Durchschnittliche Wohnfläche je Bewohner." },
  { k: "flatsize", g: "housing", fmt: "m2", en: "Average dwelling size", de: "Durchschnittliche Wohnungsgröße",
    den: "Average floor area per dwelling.", dde: "Durchschnittliche Fläche je Wohnung." },
  { k: "rooms", g: "housing", fmt: "num2", unit: { en: " rooms", de: " Räume" }, en: "Rooms per dwelling", de: "Räume je Wohnung",
    den: "Average number of rooms per dwelling (7+ counted as 7).", dde: "Durchschnittliche Zahl der Räume je Wohnung (7+ als 7 gezählt)." },
  { k: "smallflat", g: "housing", fmt: "pct", en: "Dwellings under 40 m²", de: "Wohnungen unter 40 m²",
    den: "Share of dwellings smaller than 40 m².", dde: "Anteil der Wohnungen unter 40 m²." },
  { k: "bigflat", g: "housing", fmt: "pct", en: "Dwellings of 120 m² or more", de: "Wohnungen ab 120 m²",
    den: "Share of dwellings of 120 m² or more.", dde: "Anteil der Wohnungen ab 120 m²." },
  { k: "dwdensity", g: "housing", fmt: "dens", en: "Dwellings per km²", de: "Wohnungen je km²",
    den: "Dwellings in residential buildings per km² of land.", dde: "Wohnungen in Wohngebäuden je km² Landfläche.", log: true },
  // buildings
  { k: "sfh", g: "buildings", fmt: "pct", en: "Single-family houses", de: "Einfamilienhäuser",
    den: "Share of residential buildings that are single-family houses (detached, semi-detached or terraced).", dde: "Anteil der Einfamilienhäuser (freistehend, Doppel- oder Reihenhaus) an den Wohngebäuden." },
  { k: "bigblock", g: "buildings", fmt: "pct", en: "Dwellings in large blocks (13+)", de: "Wohnungen in großen Mehrfamilienhäusern (13+)",
    den: "Share of dwellings in buildings with 13 or more dwellings.", dde: "Anteil der Wohnungen in Gebäuden mit 13 und mehr Wohnungen." },
  { k: "pre1919", g: "buildings", fmt: "pct", en: "Built before 1919", de: "Baujahr vor 1919",
    den: "Share of residential buildings built before 1919.", dde: "Anteil der Wohngebäude mit Baujahr vor 1919." },
  { k: "pre1950", g: "buildings", fmt: "pct", en: "Built before 1950", de: "Baujahr vor 1950",
    den: "Share of residential buildings built before 1950.", dde: "Anteil der Wohngebäude mit Baujahr vor 1950." },
  { k: "y1950_79", g: "buildings", fmt: "pct", en: "Built 1950–1979", de: "Baujahr 1950–1979",
    den: "Share of residential buildings built 1950–1979.", dde: "Anteil der Wohngebäude mit Baujahr 1950–1979." },
  { k: "post2010", g: "buildings", fmt: "pct", en: "Built 2010 or later", de: "Baujahr ab 2010",
    den: "Share of residential buildings built in 2010 or later.", dde: "Anteil der Wohngebäude mit Baujahr ab 2010." },
  // heating
  { k: "gas", g: "heat", fmt: "pct", en: "Heated with gas", de: "Heizen mit Gas",
    den: "Share of dwellings whose heating runs on gas.", dde: "Anteil der Wohnungen mit Energieträger Gas." },
  { k: "oil", g: "heat", fmt: "pct", en: "Heated with oil", de: "Heizen mit Heizöl",
    den: "Share of dwellings whose heating runs on heating oil.", dde: "Anteil der Wohnungen mit Energieträger Heizöl." },
  { k: "districtheat", g: "heat", fmt: "pct", en: "District heating", de: "Fernwärme",
    den: "Share of dwellings heated by district heating.", dde: "Anteil der Wohnungen mit Fernwärme." },
  { k: "heatpump", g: "heat", fmt: "pct", en: "Heat pumps / solar / geothermal", de: "Wärmepumpe / Solar / Geothermie",
    den: "Share of dwellings heated by heat pumps, solar thermal or geothermal energy.", dde: "Anteil der Wohnungen mit Solar-/Geothermie/Wärmepumpen." },
  { k: "wood", g: "heat", fmt: "pct", en: "Wood / biomass", de: "Holz / Biomasse",
    den: "Share of dwellings heated with wood, pellets or biomass.", dde: "Anteil der Wohnungen mit Holz, Holzpellets oder Biomasse." },
  { k: "electric", g: "heat", fmt: "pct", en: "Electric heating", de: "Strom (direkt)",
    den: "Share of dwellings heated with electricity (excluding heat pumps).", dde: "Anteil der Wohnungen mit Energieträger Strom (ohne Wärmepumpen)." },
  { k: "central", g: "heat", fmt: "pct", en: "Central heating", de: "Zentralheizung",
    den: "Share of dwellings with central heating.", dde: "Anteil der Wohnungen mit Zentralheizung." },
  { k: "stoves", g: "heat", fmt: "pct", en: "Single-room stoves", de: "Einzel-/Mehrraumöfen",
    den: "Share of dwellings heated by single- or multi-room stoves.", dde: "Anteil der Wohnungen mit Einzel- oder Mehrraumöfen." },
];

window.AGE_GROUPS = ["0–9", "10–19", "20–29", "30–39", "40–49", "50–59", "60–69", "70–79", "80+"];

window.STR = {
  en: {
    title: "German atlas",
    tagline: "The 2022 census, mapped by grid cell and municipality",
    filter: "Filter indicators…", popShort: "residents", land: "land", perKm2: "per km²",
    pctOf: (p, u) => `higher than ${p}% of ${u}`,
    pctKey: (u) => `bar = percentile among ${u} · tick = Germany`,
    legendSrc: (c) => c ? "Zensus 2011 → 2022" : "Zensus 2022",

    about: "About", other: "Deutsch", search: "Search a municipality, district or state…",
    whole: "Whole country", germany: "Germany", population: "Population (2022)",
    tap: "Click a cell or area on the map, or search above.",
    extremes: "Extremes", extremesSub: "Among municipalities with 10,000+ people",
    highest: "Highest", lowest: "Lowest", ageStructure: "Age structure",
    ageNote: "% of residents · line = Germany",
    profile: "Profile: every indicator", vsDE: "Germany",
    hexOf: (a) => `Grid cell · ${a} km² land`, landArea: "Land area", livesIn: "Its people live in:",
    auto: "Auto", hex: "Grid", gem: "Municipalities", krs: "Districts", lan: "States",
    gemL: "Municipality", krsL: "District", lanL: "State",
    noData: "No data (too few people or dwellings)",
    legendHint: (n, u) => `${n.toLocaleString("en")} ${u} · hover the histogram to highlight places`,
    units: { hex: "grid cells", gem: "municipalities", krs: "districts", lan: "states" },
    close: "Close", inside: "in",
    aboutHtml: `
      <h2>About this map</h2>
      <p>German atlas shows results of the <b>2022 German census</b> (Zensus 2022, reference date 15 May 2022) on a grid of
      hexagons of 50&nbsp;km² and for every municipality, district and state.</p>
      <h3>How the numbers are made</h3>
      <p>All values come from the census results published on a 1&nbsp;km grid. Each 1&nbsp;km cell is assigned to
      the hexagon containing its centre. For municipalities, each 1&nbsp;km cell is split between the municipalities it
      overlaps in proportion to where its residents live (using the 100&nbsp;m population grid). Districts and states
      are sums of their municipalities. Because of this, figures can differ slightly from official municipal results,
      and the census itself perturbs small counts for confidentiality (cell-key method). Values with very small
      denominators are left blank.</p>
      <p>Boundaries are the current ones (BKG VG250, 31 Dec 2025), so municipalities merged after 2022 are shown in
      their current form. Population change uses the 2011 census 1&nbsp;km grid; the two censuses use different methods.</p>
      <h3>Sources</h3>
      <ul>
        <li>Zensus 2022 grid data: © Statistische Ämter des Bundes und der Länder, <a href="https://www.zensus2022.de/DE/Ergebnisse-des-Zensus/gitterzellen.html" target="_blank" rel="noopener">zensus2022.de</a>, licence dl-de/by-2-0</li>
        <li>Zensus 2011 grid data: © Statistische Ämter des Bundes und der Länder, dl-de/by-2-0</li>
        <li>Administrative boundaries: © GeoBasis-DE / BKG (2025), VG250, dl-de/by-2-0</li>
        <li>Base map: OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors</li>
      </ul>`,
  },
  de: {
    title: "German atlas",
    tagline: "Der Zensus 2022 nach Rasterzelle und Gemeinde",
    filter: "Indikatoren filtern…", popShort: "Einwohner", land: "Landfläche", perKm2: "je km²",
    pctOf: (p, u) => `höher als ${p} % der ${u}`,
    pctKey: (u) => `Balken = Perzentil unter ${u} · Strich = Deutschland`,
    legendSrc: (c) => c ? "Zensus 2011 → 2022" : "Zensus 2022",

    about: "Info", other: "English", search: "Gemeinde, Kreis oder Land suchen…",
    whole: "Ganzes Land", germany: "Deutschland", population: "Einwohner (2022)",
    tap: "Klicken Sie auf eine Zelle oder ein Gebiet, oder nutzen Sie die Suche.",
    extremes: "Extremwerte", extremesSub: "Unter Gemeinden mit 10.000+ Einwohnern",
    highest: "Höchste", lowest: "Niedrigste", ageStructure: "Altersstruktur",
    ageNote: "% der Einwohner · Linie = Deutschland",
    profile: "Profil: alle Indikatoren", vsDE: "Deutschland",
    hexOf: (a) => `Rasterzelle · ${a} km² Land`, landArea: "Landfläche", livesIn: "Die Bewohner leben in:",
    auto: "Auto", hex: "Raster", gem: "Gemeinden", krs: "Kreise", lan: "Länder",
    gemL: "Gemeinde", krsL: "Kreis", lanL: "Land",
    noData: "Keine Daten (zu wenige Personen oder Wohnungen)",
    legendHint: (n, u) => `${n.toLocaleString("de")} ${u} · Histogramm überfahren, um Orte hervorzuheben`,
    units: { hex: "Rasterzellen", gem: "Gemeinden", krs: "Kreise", lan: "Länder" },
    close: "Schließen", inside: "in",
    aboutHtml: `
      <h2>Über diese Karte</h2>
      <p>German atlas zeigt Ergebnisse des <b>Zensus 2022</b> (Stichtag 15. Mai 2022) auf einem Raster aus Waben mit je
      50&nbsp;km² sowie für jede Gemeinde, jeden Kreis und jedes Land.</p>
      <h3>Wie die Werte entstehen</h3>
      <p>Alle Werte stammen aus den Zensus-Ergebnissen im 1-km-Gitter. Jede 1-km-Zelle wird der Wabe zugeordnet, in der
      ihr Mittelpunkt liegt. Für Gemeinden wird jede 1-km-Zelle anteilig auf die Gemeinden aufgeteilt, in denen ihre
      Einwohner wohnen (anhand des 100-m-Einwohnergitters). Kreise und Länder sind Summen ihrer Gemeinden. Daher können
      die Werte leicht von amtlichen Gemeindeergebnissen abweichen; zudem verändert der Zensus kleine Fallzahlen zur
      Geheimhaltung (Cell-Key-Methode). Werte mit sehr kleiner Basis bleiben leer.</p>
      <p>Die Grenzen sind die aktuellen (BKG VG250, Stand 31.12.2025); nach 2022 fusionierte Gemeinden erscheinen in ihrem
      heutigen Zuschnitt. Die Bevölkerungsveränderung nutzt das 1-km-Gitter des Zensus 2011; beide Zensus unterscheiden sich methodisch.</p>
      <h3>Quellen</h3>
      <ul>
        <li>Zensus 2022 Gitterdaten: © Statistische Ämter des Bundes und der Länder, <a href="https://www.zensus2022.de/DE/Ergebnisse-des-Zensus/gitterzellen.html" target="_blank" rel="noopener">zensus2022.de</a>, Lizenz dl-de/by-2-0</li>
        <li>Zensus 2011 Gitterdaten: © Statistische Ämter des Bundes und der Länder, dl-de/by-2-0</li>
        <li>Verwaltungsgrenzen: © GeoBasis-DE / BKG (2025), VG250, dl-de/by-2-0</li>
        <li>Hintergrundkarte: OpenFreeMap, © OpenMapTiles, © OpenStreetMap-Mitwirkende</li>
      </ul>`,
  },
};
