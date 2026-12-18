# Франкфурт: планируемые городские и транспортные проекты

`index.html` — карта; собирается `python3 build.py` из `template.html` и `sources/`.

Что на карте:
- **Städtebauliche Entwicklungsmaßnahmen** (2): «Frankfurt Nordwest – Stadtteil der Quartiere» (SEM4, действует с 03.02.2026, ~358 га) и «Zwischen Huthpark, Hauptfriedhof und Günthersburgpark» (SEM3, в процедуре с 2011, ~99 га). Источник: planAS WFS `entwicklungsmasznahmen`.
- **Bebauungspläne im Verfahren** с решением о составлении с 2015 года: 43 из 148. Источник: planAS WFS `bebauungsplaene_geltungsbereiche`, слой `bplan_iv` (выгрузка 17.12.2026). Назначение территорий в слое не указано.
- **Рельсовые проекты** (15), схематично по опорным точкам:
  - строятся: RTW (ввод по плану конец 2030), U5 Europaviertel (2029), Nordmainische S-Bahn (2030 или 2032, источники расходятся);
  - DB: Fernbahntunnel (Genehmigungsplanung, ввод в 2040-е), только точка у Hbf;
  - 11 рекомендаций Gesamtverkehrsplan Schiene 2035 (магистрат, дек 2025) по статье hessenschau от 19.01.2026.

**Слой ОТ: `frankfurt_oepnv_massnahmen.gpkg`** (EPSG:25832, пишется тем же `build.py`):
- `oepnv_linien` (11) и `oepnv_punkte` (4) — проекты; поля: name, typ, status, status_ru, beschreibung, quelle, geometrie;
- `oepnv_verbesserung_zonen` (15) — зоны 500 м вокруг каждого проекта, 52,6 км² в сумме (с перекрытиями). Геометрия проектов схематична, поэтому зоны приблизительны.

Не сделано: стратегические документы (ISTEK 2030+, Baulandpotenziale Wohnen) на сайте Stadtplanungsamt недоступны (сайт на реконструкции); дорожные проекты и Hochhausentwicklungsplan не нанесены; площади посчитаны в приближённой проекции (точность ~1%).

`sources/nominatim_points.json` — координаты опорных точек (© OpenStreetMap contributors, ODbL).
