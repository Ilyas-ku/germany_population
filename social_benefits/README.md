# Получатели Bürgergeld (SGB II) на 1000 жителей: 7 крупнейших городов

Собрано 17.12.2026. Все числа взяты из официальных источников (BA через статистические службы городов). Скрипт `build.py` пересчитывает таблицы из файлов в `sources/` и сверяет суммы районов с итогом по городу.

Файлы:
- `sgb2_stadtbezirke.csv`: районы верхнего уровня, 138 строк. Для Франкфурта это 45 Stadtteile.
- `sgb2_kleinraeumig.csv`: самая мелкая доступная единица по каждому городу, 945 строк (см. раздел «Самая мелкая парцелляция»).

## Сводка

| Город | Период | Единица | Районов | На 1000 (город) | Мин. район | Макс. район | Кто считается |
|---|---|---|---:|---:|---|---|---|
| Berlin | дек 2024 | Bezirk | 12 | 115.9 | 54.7 Steglitz-Zehlendorf | 165.2 Neukölln | LB (RLB + sonstige) |
| Hamburg | дек 2024 | Bezirk | 7 | 98.8 | 64.6 Eimsbüttel | 151.7 Hamburg-Mitte | «Leistungsempfänger SGB II» |
| München | 2024 (вероятно, среднегодовое) | Stadtbezirk | 25 | 45.2 | 20.6 Altstadt-Lehel | 65.8 Ramersdorf-Perlach | RLB (без sonstige) |
| Köln | дек 2025 | Stadtbezirk | 9 | 95.8 | 33.0 Lindenthal | 162.3 Kalk | LB (RLB + sonstige) |
| Frankfurt | дек 2025 | Stadtteil | 45 | 74.8 | 16.5 Westend-Süd | 143.0 Fechenheim | RLB + sonstige |
| Stuttgart | дек 2025 | Stadtbezirk | 23 | 68.0 | 38.6 West | 105.4 Wangen | Personen (eLb + nEf + sonstige) |
| Düsseldorf | дек 2025 | Stadtbezirk | 10 | 73.9 | 28.1 Stadtbezirk 5 | 153.0 Stadtbezirk 10 | Personen in BG (шире, чем LB) |

Население взято из регистра жителей (Melderegister, Hauptwohnsitz), а не из Zensus 2022. Регистр как источник прямо указан для Франкфурта, Дюссельдорфа и Штутгарта. Для Мюнхена указано «Hauptwohnsitzbevölkerung», для Кёльна Hauptwohnsitz. В гамбургском файле источник населения не назван.

## Качество и сопоставимость

1. **Разные годы.** Берлин, Гамбург и Мюнхен даны за 2024 год, остальные за декабрь 2025. Во Франкфурте за год число получателей упало на 3,3% (60 465 → 58 448), в Кёльне за декабрь 2024 → декабрь 2025 на ~4%. Значения за 2025 год поэтому примерно на 3–4% ниже, чем были бы за 2024.
2. **Разные определения получателей:**
   - LB (Leistungsberechtigte) = RLB + sonstige: Берлин, Кёльн, Франкфурт, Штутгарт.
   - В Мюнхене только RLB (sonstige не входят), это около 1% меньше.
   - В Дюссельдорфе считаются Personen in Bedarfsgemeinschaften. Сюда входят и члены BG без права на пособие, поэтому показатель немного выше. В Берлине разница PiBG и LB составляет ~3%.
   - В Гамбурге показатель называется «Leistungsempfänger:innen nach SGB II», точное определение в файле не указано.
3. **Мюнхен.** Числа получателей дробные (например 72 532,3). Скорее всего это среднее за год, а не значение на декабрь. Источник это не уточняет. Население Schwanthalerhöhe в источнике скрыто ('X'), я посчитал его как город минус остальные районы.
4. **Штутгарт.** Население взято на 30.11.2025, а не на 31.12.2025. Я вычислил его из месячного отчёта: население на 30.11.2026 минус изменение за год. Ошибка около 0,1%.
5. **Франкфурт.** Здесь Stadtteile (45), а не административные Ortsbezirke (16), потому что по Ortsbezirke таблицы нет. Мелкие единицы дают более широкий разброс, поэтому мин./макс. нельзя сравнивать с другими городами. Flughafen включён в Sachsenhausen-Süd.
6. **Незакреплённые случаи.** В каждом городе часть получателей не отнесена ни к одному району: 0,3–1,2% от итога, в Берлине 2,8%. Поэтому сумма по районам меньше итога по городу, а показатель по городу считается от городского итога.
7. **Берлин, Planungsräume.** В `sgb2_stadtbezirke.csv` не используются. В `sgb2_kleinraeumig.csv` даны все 540 PLR с жителями; 4 PLR с населением меньше 300 помечены «Quote unsicher». Население PLR взято из MSS 2025 на 31.12.2024. Показатель «Transferbezug» из MSS **не использовался**: в него не входят безработные получатели SGB II, плюс он включает SGB XII.
8. **Дюссельдорф.** На портале открытых данных есть только 2016 год (`sources/duesseldorf/sozialraeume_sgb2_bg_2016.csv`, 179 Sozialräume). Свежие данные взяты из Stadtbezirksprofile 2025. Названия районов в профилях не указаны, только номера.

Все суммы районов сходятся с итогом по городу с учётом незакреплённых случаев (вывод `build.py`).

## Самая мелкая парцелляция (`sgb2_kleinraeumig.csv`)

| Город | Единица | Кол-во | Период | Получатели | Сверка с итогом города |
|---|---|---:|---|---|---|
| Berlin | Planungsraum (LOR) | 540 | дек 2024 | LB | 451 624 / 451 637 |
| Hamburg | Stadtteil | 99 | дек 2024 | Leistungsempfänger | 194 447 / 195 098 |
| München | Stadtbezirk | 25 | 2024 | RLB | 72 269 / 72 532 |
| Köln | Stadtteil | 86 | дек 2025 | LB | 103 796 / 104 646 |
| Frankfurt | Stadtbezirk | 115 | дек 2025 | RLB + sonstige | 58 107 / 58 448 |
| Stuttgart | Stadtbezirk | 23 | дек 2025 | Personen | 41 101 / 41 245 |
| Düsseldorf | Stadtteil | 50 | дек 2025 | Personen in BG | 48 157 / 48 743 |

Почему мельче нет:
- **Hamburg:** Sozialmonitoring по Statistische Gebiete содержит только индексы (Statusindex), без числа получателей.
- **München:** в SOZ-Monitoring по Planungsregionen есть только доля безработных SGB II, а не все получатели.
- **Stuttgart:** по 152 Stadtteile данные есть только в Sozialdatenatlas 2016.
- **Düsseldorf:** 179 Sozialräume есть только за 2016 (open data).

Замечания:
- **Frankfurt Stadtbezirke:** часть Stadtbezirke в таблице получателей объединена (сноски): 040+050+060, 325+326+328+329, 483+484, 532+533, 591+592. Население объединено так же. Имя = «Stadtteil код». Источники: Statistikportal, таблицы «Regelleistungsberechtigte in der Grundsicherung für Arbeitsuchende» и «Einwohnerinnen und Einwohner nach Geschlecht» на уровне Stadtbezirke (`sources/frankfurt/*stadtbezirke*.html`). Геометрии Stadtbezirke у меня нет.
- **Düsseldorf Stadtteile:** из [Stadtteilprofile 2025](https://statistik.duesseldorf.de/sites/download/Stadtteilprofile/Altstadt011.pdf) (50 PDF, список в `sources/duesseldorf/stadtteilprofile_urls.txt`). Для Hafen (408 жителей) значение не опубликовано, показатель пустой.
- **Köln Stadtteile:** тот же PDF, Tab. 18 и Tab. 1.
- **Berlin:** Blankenburger Süden, Güterbahnhof Grunewald, Gartenfeld (до 61 жителя) и Schumacher-Quartier (294) — показатель ненадёжен.

## Источники

| Город | Получатели | Население |
|---|---|---|
| Berlin | [Drucksache 19/25558](https://pardok.parlament-berlin.de/starweb/adis/citat/VT/19/SchrAnfr/S19-25558.pdf), Anlage 2: LOR, дек 2024 (BA) | [MSS 2025 WFS](https://gdi.berlin.de/services/wfs/mss_2025?service=WFS&request=GetCapabilities), слой `mss2025_indexind_542`, поле `ew`, 31.12.2024 |
| Hamburg | [Stadtteil-Profile 2025 (xlsx)](https://www.statistik-nord.de/fileadmin/user_upload/Stadtteilprofile2025.xlsx) | тот же файл, 31.12.2024 |
| München | [Indikatorenatlas: Regel-Leistungsberechtigte](https://opendata.muenchen.de/dataset/indikatorenatlas-arbeitsmarkt-regel-leistungsberechtigte) | [Indikatorenatlas: Bevölkerungsdichte](https://opendata.muenchen.de/dataset/indikatorenatlas-bevoelkerung-bevoelkerungsdichte-83r65mct), 2024 |
| Köln | [Kölner Stadtteilinformationen – Zahlen 2025](https://www.stadt-koeln.de/mediaasset/content/pdf15/statistik-standardinformationen/koelner_stadtteilinformationen_-_zahlen_2025.pdf), Tab. 18; сверено с [веб-страницей](https://www.stadt-koeln.de/politik-und-verwaltung/statistik/statistik-soziale-grundsicherung-koeln) | тот же PDF, Tab. 1, Hauptwohnsitz 31.12.2025 |
| Frankfurt | [Statistikportal](https://statistikportal.frankfurt.de/ASW/ASW.dll?aw=Soziales%2FRegelleistungsberechtigte+in+der+Grundsicherung+f%C3%BCr+Arbeitsuchende), Stadtteile 2017–2025 | [Statistikportal: Altersgruppen](https://statistikportal.frankfurt.de/ASW/ASW.dll?aw=Bev%C3%B6lkerung%2FAltersgruppen+%2810-Jahresschritte%29), 31.12.2025 |
| Stuttgart | [Komunis Tab. 7.2.2](https://www.domino1.stuttgart.de/web/komunis/komunissde.nsf/49ec24bbdf344054c1257ca900367f10/fc4716116be32230c12584f0001611cc?OpenDocument=) (в xlsx есть ряд с 2006) | [Informationen zur Einwohnerentwicklung](https://www.domino1.stuttgart.de/web/komunis/komunissde.nsf/fc223e09e4cb691ac125723c003bfb31/4e6620005e228f76c12584d300483532/$FILE/bs701_.PDF), ноябрь 2026 |
| Düsseldorf | [Stadtbezirksprofile 2025](https://statistik.duesseldorf.de/sites/download/Stadtbezirksprofile/Stadtbezirk01.pdf) (01–10) | те же PDF, 31.12.2025 |

Кёльнский PDF весит 19 МБ, поэтому в `sources/` лежит только его текстовая версия. Из берлинского WFS сохранены только атрибуты, без геометрии.

## Таблицы по городам

### Berlin

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Mitte | 58 379 | 397 004 | 147.0 |
| Friedrichshain-Kreuzberg | 34 937 | 292 624 | 119.4 |
| Pankow | 28 706 | 427 276 | 67.2 |
| Charlottenburg-Wilmersdorf | 26 341 | 343 500 | 76.7 |
| Spandau | 41 095 | 259 277 | 158.5 |
| Steglitz-Zehlendorf | 16 954 | 310 044 | 54.7 |
| Tempelhof-Schöneberg | 39 509 | 356 959 | 110.7 |
| Neukölln | 54 420 | 329 488 | 165.2 |
| Treptow-Köpenick | 26 559 | 297 236 | 89.4 |
| Marzahn-Hellersdorf | 36 901 | 294 091 | 125.5 |
| Lichtenberg | 37 837 | 315 548 | 119.9 |
| Reinickendorf | 37 340 | 274 098 | 136.2 |
| **Berlin (город)** | 451 637 | 3 897 145 | 115.9 |

### Hamburg

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Hamburg-Mitte | 47 754 | 314 797 | 151.7 |
| Altona | 24 247 | 281 136 | 86.2 |
| Eimsbüttel | 17 949 | 277 656 | 64.6 |
| Hamburg-Nord | 24 591 | 331 291 | 74.2 |
| Wandsbek | 42 556 | 456 412 | 93.2 |
| Bergedorf | 14 253 | 134 263 | 106.2 |
| Harburg | 23 097 | 178 341 | 129.5 |
| **Hamburg (город)** | 195 098 | 1 973 896 | 98.8 |

### München

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| 01 Altstadt - Lehel | 430 | 20 876 | 20.6 |
| 02 Ludwigsvorstadt - Isarvorstadt | 1 575 | 50 081 | 31.5 |
| 03 Maxvorstadt | 1 493 | 52 434 | 28.5 |
| 04 Schwabing - West | 1 494 | 68 610 | 21.8 |
| 05 Au - Haidhausen | 2 032 | 63 972 | 31.8 |
| 06 Sendling | 1 966 | 41 002 | 47.9 |
| 07 Sendling - Westpark | 2 914 | 62 240 | 46.8 |
| 08 Schwanthalerhöhe | 1 114 | 28 684 | 38.8 |
| 09 Neuhausen - Nymphenburg | 3 738 | 101 901 | 36.7 |
| 10 Moosach | 2 958 | 56 015 | 52.8 |
| 11 Milbertshofen - Am Hart | 4 358 | 77 281 | 56.4 |
| 12 Schwabing - Freimann | 2 938 | 77 092 | 38.1 |
| 13 Bogenhausen | 3 942 | 95 475 | 41.3 |
| 14 Berg am Laim | 3 106 | 47 367 | 65.6 |
| 15 Trudering - Riem | 4 008 | 76 280 | 52.5 |
| 16 Ramersdorf - Perlach | 7 947 | 120 776 | 65.8 |
| 17 Obergiesing - Fasangarten | 2 289 | 54 352 | 42.1 |
| 18 Untergiesing - Harlaching | 2 059 | 54 067 | 38.1 |
| 19 Thalkirchen - Obersendling - Forstenried - Fürstenried - Solln | 4 515 | 103 717 | 43.5 |
| 20 Hadern | 2 057 | 51 637 | 39.8 |
| 21 Pasing - Obermenzing | 3 751 | 81 804 | 45.9 |
| 22 Aubing - Lochhausen - Langwied | 3 824 | 61 011 | 62.7 |
| 23 Allach - Untermenzing | 1 517 | 36 230 | 41.9 |
| 24 Feldmoching - Hasenbergl | 3 664 | 63 756 | 57.5 |
| 25 Laim | 2 581 | 57 116 | 45.2 |
| **München (город)** | 72 532 | 1 603 776 | 45.2 |

### Köln

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Innenstadt | 6 193 | 126 077 | 49.1 |
| Rodenkirchen | 7 222 | 112 254 | 64.3 |
| Lindenthal | 5 027 | 152 273 | 33.0 |
| Ehrenfeld | 10 455 | 111 900 | 93.4 |
| Nippes | 8 986 | 117 180 | 76.7 |
| Chorweiler | 10 708 | 83 757 | 127.8 |
| Porz | 13 967 | 116 762 | 119.6 |
| Kalk | 19 868 | 122 440 | 162.3 |
| Mülheim | 21 370 | 149 964 | 142.5 |
| **Köln (город)** | 104 646 | 1 092 607 | 95.8 |

### Frankfurt am Main

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Altstadt | 229 | 4 178 | 54.8 |
| Innenstadt | 780 | 6 869 | 113.6 |
| Bahnhofsviertel | 412 | 3 945 | 104.4 |
| Westend-Süd | 323 | 19 528 | 16.5 |
| Westend-Nord | 459 | 10 216 | 44.9 |
| Nordend-West | 714 | 32 311 | 22.1 |
| Nordend-Ost | 882 | 22 810 | 38.7 |
| Ostend | 1 559 | 31 948 | 48.8 |
| Bornheim | 1 659 | 30 859 | 53.8 |
| Gutleutviertel | 710 | 7 039 | 100.9 |
| Gallus | 3 611 | 45 701 | 79.0 |
| Bockenheim | 3 151 | 47 020 | 67.0 |
| Sachsenhausen-Nord | 1 747 | 32 515 | 53.7 |
| Sachsenhausen-Süd | 945 | 30 278 | 31.2 |
| Oberrad | 1 558 | 13 759 | 113.2 |
| Niederrad | 2 465 | 31 013 | 79.5 |
| Schwanheim | 2 083 | 20 460 | 101.8 |
| Griesheim | 2 861 | 23 242 | 123.1 |
| Rödelheim | 1 592 | 19 939 | 79.8 |
| Hausen | 455 | 7 373 | 61.7 |
| Praunheim | 1 282 | 16 541 | 77.5 |
| Heddernheim | 1 801 | 17 440 | 103.3 |
| Niederursel | 1 639 | 17 631 | 93.0 |
| Ginnheim | 1 307 | 17 485 | 74.7 |
| Dornbusch | 723 | 18 849 | 38.4 |
| Eschersheim | 909 | 15 399 | 59.0 |
| Eckenheim | 1 415 | 14 213 | 99.6 |
| Preungesheim | 1 162 | 15 896 | 73.1 |
| Bonames | 610 | 6 286 | 97.0 |
| Berkersheim | 478 | 3 834 | 124.7 |
| Riederwald | 581 | 4 913 | 118.3 |
| Seckbach | 983 | 10 595 | 92.8 |
| Fechenheim | 2 452 | 17 149 | 143.0 |
| Höchst | 2 140 | 16 063 | 133.2 |
| Nied | 2 197 | 20 172 | 108.9 |
| Sindlingen | 874 | 8 795 | 99.4 |
| Zeilsheim | 1 401 | 12 764 | 109.8 |
| Unterliederbach | 1 622 | 17 301 | 93.8 |
| Sossenheim | 2 323 | 16 560 | 140.3 |
| Nieder-Erlenbach | 174 | 4 870 | 35.7 |
| Kalbach-Riedberg | 753 | 23 685 | 31.8 |
| Harheim | 215 | 5 305 | 40.5 |
| Nieder-Eschbach | 1 201 | 12 269 | 97.9 |
| Bergen-Enkheim | 926 | 18 126 | 51.1 |
| Frankfurter Berg | 744 | 8 193 | 90.8 |
| **Frankfurt am Main (город)** | 58 448 | 781 337 | 74.8 |

### Stuttgart

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Mitte | 1 619 | 23 027 | 70.3 |
| Nord | 2 013 | 28 084 | 71.7 |
| Ost | 3 718 | 47 998 | 77.5 |
| Süd | 2 333 | 42 937 | 54.3 |
| West | 1 999 | 51 778 | 38.6 |
| Bad Cannstatt | 6 423 | 69 203 | 92.8 |
| Birkach | 502 | 7 374 | 68.1 |
| Botnang | 693 | 12 677 | 54.7 |
| Degerloch | 636 | 16 327 | 39.0 |
| Feuerbach | 2 463 | 31 013 | 79.4 |
| Hedelfingen | 856 | 9 708 | 88.2 |
| Möhringen | 1 544 | 33 223 | 46.5 |
| Mühlhausen | 2 211 | 26 052 | 84.9 |
| Münster | 491 | 6 274 | 78.3 |
| Obertürkheim | 734 | 8 355 | 87.9 |
| Plieningen | 805 | 14 124 | 57.0 |
| Sillenbuch | 1 132 | 23 515 | 48.1 |
| Stammheim | 870 | 13 231 | 65.8 |
| Untertürkheim | 1 368 | 16 400 | 83.4 |
| Vaihingen | 1 784 | 45 682 | 39.1 |
| Wangen | 962 | 9 124 | 105.4 |
| Weilimdorf | 2 303 | 31 998 | 72.0 |
| Zuffenhausen | 3 642 | 38 416 | 94.8 |
| **Stuttgart (город)** | 41 245 | 606 520 | 68.0 |

### Düsseldorf

| Район | Получатели | Население | на 1000 |
|---|---:|---:|---:|
| Stadtbezirk 1 | 4 906 | 90 570 | 54.2 |
| Stadtbezirk 2 | 4 811 | 65 993 | 72.9 |
| Stadtbezirk 3 | 9 104 | 123 550 | 73.7 |
| Stadtbezirk 4 | 1 696 | 47 272 | 35.9 |
| Stadtbezirk 5 | 979 | 34 782 | 28.1 |
| Stadtbezirk 6 | 5 657 | 69 183 | 81.8 |
| Stadtbezirk 7 | 2 403 | 47 737 | 50.3 |
| Stadtbezirk 8 | 5 723 | 61 144 | 93.6 |
| Stadtbezirk 9 | 9 134 | 94 606 | 96.5 |
| Stadtbezirk 10 | 3 744 | 24 475 | 153.0 |
| **Düsseldorf (город)** | 48 743 | 659 312 | 73.9 |
