# German atlas — the 2022 German census on a map

Interactive map of the 2022 German census (Zensus 2022): ~7,500 hexagonal grid cells of 50 km², all 10,949 municipalities,
400 districts and 16 states, with 64 indicators (population, age, citizenship, religion, households,
housing, rents, buildings, heating). English and German UI.

![German atlas](screenshot.png)

Live: https://ilyas-ku.github.io/germany_population/docs/


- Site: `docs/` (static; MapLibre GL + OpenFreeMap base map). Served with GitHub Pages.
- Data build: `pipeline/`

## Rebuild the data

```bash
pip install geopandas shapely pyproj pyogrio pandas numpy
pipeline/download.sh raw
python3 pipeline/build.py raw docs/data
```

## Method

All values are built from the Zensus 2022 results on the 1 km grid.
Hexagons take every 1 km cell whose centre lies inside them. For municipalities, each 1 km cell is
split between the municipalities it overlaps in proportion to the 100 m population grid. Districts
and states are sums of municipalities. Means (age, rent, household size, …) are aggregated with
their proper weights (residents, rented dwellings, households, dwellings). Results can differ
slightly from official municipal tables; the census also perturbs small counts (cell-key method).
Population change uses the Zensus 2011 1 km grid.

## Sources and licences

- Zensus 2022 / 2011 grid data © Statistische Ämter des Bundes und der Länder, dl-de/by-2-0
- VG250 boundaries © GeoBasis-DE / BKG (2025), dl-de/by-2-0
- Base map: OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors
