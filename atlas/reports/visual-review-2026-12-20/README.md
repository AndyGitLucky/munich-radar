# Sichtprüfung des Münchner Atlas · 20. Dezember 2026

Geprüft wurde die montierte Karte `b01301b78baa2963`. Der erste Durchgang deckte den sichtbaren Anteil aller 75 gemalten Kachelkerne ab und bezog ihre direkten Übergänge ein. Dafür wurden die Kachelkerne aus dem montierten Kartenbild mit einem 24-Pixel-Rand ausgeschnitten und zur Durchsicht nebeneinander angeordnet. Auffällige Stellen und die Übergänge an den westlichen Seen, im Olympiapark, an der Isar und am südöstlichen Wolkenrand wurden in größeren Ausschnitten betrachtet. Wolkenverdeckte Bereiche lagen außerhalb dieser Sichtprüfung. [Übersicht mit Kachelkennungen](overview.jpg)

## Lokal freigegebene Änderung

In `r07c11` wurde die gemalte Nebenwasserfläche beim Zamdorfer Gleisdreieck durch einen bepflanzten Gehölzsaum ersetzt. Die ursprüngliche Kachelvorlage und die bayerische Topografische Karte zeigen an dieser Stelle Land. Der angrenzende Hüllgraben ist im amtlichen Gewässernetz verzeichnet. Der Anschluss des diagonal verlaufenden Grünstreifens und die vorhandenen Weggabeln bleiben im Kartenbild lesbar. [Vorher und nachher](../../candidates/r07c11/rail-green-01/comparison.jpg) · [Amtliches Gewässernetz](https://www.lfu.bayern.de/umweltdaten/geodatendienste/index_detail.htm?id=9172c00a-2159-483b-aa2a-3337ccd21a7d&profil=WMS)

Die lokale Freigabe `922575a0d88baf9a` ändert 12.292 Pixel im festgelegten Ausschnitt. Bei der visuellen Freigabe wurde die Sättigungswarnung für den Materialwechsel von Wasser und hellem Ufer zu Vegetation begründet zugelassen. Der vorherige lokale Release `b01301b78baa2963` steht zur Wiederherstellung bereit. [Prüfprotokoll](../../candidates/r07c11/rail-green-01/audit.json)

## Weitere lokal freigegebene Änderungen

| Bereich | Befund und Bearbeitungsumfang |
| --- | --- |
| Hartmannshofen und Kapuzinerhölzl · `r04c06`, `r05c06`, `r06c06` | In Release `e06c782029327438` folgt das schmale Hartmannshofer Bächl dem topografisch belegten Grünstreifen. Die offene Strecke endet an der belegten Stelle, und Wege sowie Bahntrasse laufen über die Kachelübergänge weiter. Die Sättigungswarnung im mittleren Abschnitt wurde nach Prüfung im Kartenbild akzeptiert, weil dort Wasser und Sand durch bewaldete Flächen ersetzt wurden. [Vorher und nachher](hartmannshofen-vorher-nachher.jpg) · [Kartenvergleich](hartmannshofen.jpg) · [Prüfprotokoll](baechl-audit.json) · [Gewässerbeschreibung der Stadt München](https://stadt.muenchen.de/infos/am-hartmannshofer-baechl.html) |
| Olympiapark · `r05c08`, `r06c08` | Das wiederholte kleine Stadion und das zusätzliche südliche Wasserband wurden in Release `d5d671fe60085ed1` durch bewaldete Freiflächen, kleinere Gebäude und ein einfaches Spielfeld ersetzt. Das große Stadion, der Olympiasee, die durchgehende Kanalverbindung und die geschützten Markerbereiche bleiben erhalten. [Vorher und nachher](olympiapark-vorher-nachher.jpg) · [Kartenvergleich](olympiapark.jpg) · [Prüfprotokoll](olympia-audit.json) · [Offizieller Lageplan](https://www.olympiapark.de/de/der-olympiapark/parkuebersicht) |

Der aktive lokale Release `e06c782029327438` enthält beide Überarbeitungen. Die Reihenfolge für eine Rückkehr führt über `d5d671fe60085ed1` mit der Olympiapark-Korrektur zu `922575a0d88baf9a`, dem Stand vor beiden Änderungen. Die Pixelvergleiche der montierten Karten ergaben Änderungen ausschließlich in den freigegebenen Bearbeitungsflächen. Bei der Auslieferungsprüfung blieben alle 48 geschützten Wahrzeichen und die Wolkenmasken vollständig erhalten.

## Öffentliche Freigabe am 20. Dezember 2026

GitHub Pages liefert `e06c782029327438` aus. Das Paket `atlas-e06c782029327438-web-01.zip` umfasst 849.916.014 Bytes. Seine SHA-256-Prüfsumme `3f9f55668481193fee1a93fbf7601705a0115fc5dcbc2c9452bf97a5b03b1b4e` stimmt mit dem GitHub-Release-Asset und dem öffentlichen Manifest überein. Die CI-Prüfungen und der anschließende WebKit-Test direkt auf der veröffentlichten Website waren erfolgreich. [Veröffentlichte Karte](https://andygitlucky.github.io/munich-radar/) · [GitHub-Release](https://github.com/AndyGitLucky/munich-radar/releases/tag/atlas-e06c782029327438-web-01) · [Veröffentlichungslauf](https://github.com/AndyGitLucky/munich-radar/actions/runs/50641970936)

```powershell
.\.venv\Scripts\python.exe -m src.map_pipeline bundle --output atlas/distributions/atlas-e06c782029327438-web-01.zip
.\.venv\Scripts\python.exe -m src.build --atlas --atlas-archive atlas/distributions/atlas-e06c782029327438-web-01.zip
.\.venv\Scripts\python.exe scripts/check_public_atlas.py --browser webkit
.\.venv\Scripts\python.exe scripts/check_public_atlas.py --browser webkit --directory .cache/live-atlas-e06c782029327438 --url 'https://andygitlucky.github.io/munich-radar/'
```

## Weitere geprüfte Auffälligkeiten

| Kacheln | Entscheidung nach Vergleich mit den ursprünglichen geografischen Vorlagen |
| --- | --- |
| `r04c04`, `r04c06` | Die Vorlagen stützen die Lage der westlichen Seen. In `r04c06` wurde der südliche Bachabschnitt separat überarbeitet. |
| `r04c07`, `r04c08` | Die langgezogenen Seen gehören zur geografischen Vorlage. Die bereits bearbeitete Wald- und Siedlungskante blieb in der montierten Karte durchgängig. |
| `r05c10`, `r05c12` | Die lange Wasserachse mit Abzweigen in `r05c10` und das langgezogene Becken in `r05c12` folgen den Vorlagen in Lage und Ausrichtung. |
| `r06c12`, `r07c13` | Rennbahn, kleine Teiche und der längliche See sind in den jeweiligen Vorlagen vorhanden. |
| `r08c10`, `r08c11` | Der verzweigte Teich erscheint in beiden Vorlagen an derselben geografischen Position und setzt sich über die Kachelgrenze fort. |
| `r09c06`, `r09c10` | Die Vorlagen stützen die Lage der geprüften Teiche. |
| `r08c13`, `r09c12` | Die bereits überarbeiteten Quartiere wurden erneut im Zusammenhang mit dem südöstlichen Wolkenrand angesehen. |

Die topografischen Vergleichsbilder verwenden die Digitale Topographische Karte 1:25.000. Datenquelle und Namensnennung © Bayerische Vermessungsverwaltung, CC BY 4.0. [DTK25](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=dtk25) · [Lizenz](https://creativecommons.org/licenses/by/4.0/deed.de)
