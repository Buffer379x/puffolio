# Änderungen

## Unveröffentlicht

Neues Erscheinungsbild „Feinschliff“. Nur die Oberfläche ändert sich: kein neues Datenbankschema,
keine Änderung an API und Konfiguration. Ein Rückweg auf 0.4.1 ist möglich.

- Neues Logo und App-Icon: ein P mit dem Puffolio-Tropfen. Farben, Abstände und Bausteine folgen
  einem festen System ([docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)). Hell und Dunkel bleiben.
- „Dashboard“ heißt jetzt „Übersicht“, „Liquids“ heißt „Sammlung“. Die Adressen bleiben gleich.
- Navigation: Seitenleiste ab 1280 px, schmale Symbolleiste von 900 bis 1279 px, darunter eine
  Tab-Leiste am unteren Rand. Strg/⌘ K öffnet eine Schnellsuche über Liquids und Seiten.
  Erscheinungsbild, Profil und Abmelden liegen im Kontomenü.
- Besucher starten in der Sammlung.
- Sammlung: Ohne gespeicherte Wahl öffnet sie als Liste. Kacheln oder Liste merkt sich der Browser.
  Sortierung und Anzeige sind Menüs, Filter ein Seitenpanel mit Trefferzahl und Schnellfiltern.
  Gespeicherte Ansichten stehen als Leiste über der Liste. Auf schmalen Bildschirmen wird die
  Tabelle zu Zeilen.
- Ein Liquid öffnet sich im Seitenpanel. Dort lassen sich Bewertung und Status direkt ändern, und
  es geht zum vorherigen und nächsten Liquid. „In Papierkorb“ fragt nicht mehr nach, sondern bietet
  „Rückgängig“ an, auch mit Strg/⌘ Z. Für mehrere ausgewählte Liquids bleibt die Rückfrage,
  danach gibt es ebenfalls „Rückgängig“.
- Formulare zeigen Fehler am Feld. Im Liquid-Formular speichert Strg/⌘ Enter.
- Übersicht: Nebeneinanderliegende Kennzahlen bilden ein Band. Widgets werden über ihr Menü
  bearbeitet, verschoben und entfernt. Die Breite heißt Schmal, Mittel oder Breit. Das
  Kreisdiagramm hat eine feste Größe.
- Einstellungen: eigene Bereiche für Haltbarkeit, Zuordnungen, Export und Import, Papierkorb und
  Sicherung. Auf dem Telefon führt eine Übersicht zu den Bereichen. Die alte Adresse
  `?section=data` führt zu „Export und Import“.
- Der Nikotinrechner rechnet beim Tippen. Fehler stehen am Feld, „So wird gerechnet“ erklärt die
  Formel.
- Nach der Einrichtung führt „Erstes Liquid anlegen“ direkt zum Formular.

## 0.4.1 – 2026-11-05

Kein neues Datenbankschema. Ein Rückweg auf 0.4.0 ist möglich.

- Tags lassen sich unter Einstellungen → Tags löschen. Eine Warnung nennt vorher, was betroffen ist.
  Der Tag verschwindet auch aus Standardwerten, Widget-Filtern und gespeicherten Ansichten. Das
  lässt sich nicht rückgängig machen. Verliert ein Liquid so seinen letzten Tag in einem Pflichtfeld,
  gilt die Pflicht danach nur noch für neu angelegte Liquids.
- Die 32 Tagfarben laufen als Farbspektrum von Rot bis Pink, Grau steht zuletzt. Bestehende Tags und
  Flaschenfarben bleiben unverändert.
- Einstellungen → Felder zeigt Feldtabelle und Kachelvorschau auf Desktop und Tablet nebeneinander.
  Die Vorschau bleibt beim Scrollen stehen, die Liste „Reihenfolge“ ist eingeklappt.
- Felder archivieren und löschen geht jetzt im Dialog „Feld bearbeiten“ statt in der Tabelle.
- Ein Link mit einem gelöschten Tag zeigt die Liquids statt einer leeren Liste.

## 0.4.0 – 2026-11-05

**Datenbankschema ändert sich.** Die Migration läuft beim ersten Start. Vorher eine
Instanzsicherung anlegen; eine migrierte Datenbank startet nicht mehr mit 0.3.0.

- 32 statt 12 Tagfarben. Bestehende Tags und Flaschenfarben bleiben unverändert.
- Kacheln: Alle Karten einer Ansicht zeigen dieselben Zeilen in Feldreihenfolge, leere Felder
  zeigen „—“. Der Name belegt immer zwei Zeilen und wird danach mit „…“ gekürzt. Das gilt auch für
  „Zuletzt hinzugefügt“.
- Einstellungen → Felder zeigt eine Kachelvorschau mit der Reihenfolge.
- Bearbeiten in der Kachel nur noch als Icon.
- Listen-Widgets zeigen frei 1 bis 10 Einträge statt 3, 5 oder 10.
- Kennzahl-Widgets tragen dieselbe Überschrift wie alle anderen, die erste Karte ist nicht mehr
  eingefärbt.
- Das Kreisdiagramm nutzt die Höhe des Widgets.
- Sicherungen und Exporte älterer Versionen lassen sich weiter einspielen.

## 0.3.0 – 2026-11-04

- Neue Dashboard-Widgets: Kreisdiagramm (Tags, Auswahl, Text, Bewertung, Ja/Nein),
  Bewertungsverteilung, Käufe pro Monat, Haltbarkeit im Überblick und Bestbewertet.
- Jede Dashboard-Reihe füllt die volle Breite, unabhängig von der Mischung der Größen.
- Behoben: grüner Rahmen um die Liste nach dem Schließen eines Liquids (Safari).
- Der doppelte Button „Abmelden“ in den Einstellungen ist entfernt.
- Der Release-Workflow setzt `latest` nach bestandenen Prüfungen auf die neue Version.

## 0.2.0 – 2026-11-04

**Geändertes Modell**

- Ein Administrator pflegt die Sammlung; alle anderen können ohne Anmeldung ansehen,
  suchen, filtern und sortieren. Einladungen und Nutzerverwaltung entfallen. Weitere
  Konten aus 0.1.0 können sich nicht mehr anmelden, ihre Daten bleiben erhalten.
- Haltbarkeitsbalken statt Füllmenge: Standardhaltedauer in den Einstellungen, je
  Liquid überschreibbar, ab Kaufdatum von Grün nach Rot. Aufgebrauchte Liquids haben
  keinen Balken. Neue Widgets „Abgelaufen“ und „Läuft bald ab“.
- Bilder sind quadratisch, die Kacheln dadurch kompakter. 4:3-Bilder und Exporte aus
  0.1.0 bleiben nutzbar und werden beim nächsten Zuschneiden zum Quadrat.
- Verwaltung ist in den Einstellungen aufgegangen (Daten).
- Nikotinrechner rechnet ausschließlich in mg/ml.

**Behoben**

- Setup und Anmeldung schlugen mit „Herkunft nicht erlaubt“ fehl, wenn die App über
  die Server-IP statt über `localhost` aufgerufen wurde. `PUFFOLIO_BASE_URL` ist nun
  optional.
- Neu angelegte Felder erschienen nicht in Liste und Kacheln.
- Tabellenaktionen lagen außerhalb des sichtbaren Bereichs.
- Datums-Widgets veralteten durch feste Zeiträume; neu sind mitlaufende Zeiträume.
- Ein langsamer Upload oder Download blockierte alle anderen Schreibvorgänge.
- Bilder wurden bei jedem Aufruf in voller Größe neu geladen; nun Thumbnails und 304.
- Namen und Textfelder sortierten Umlaute ans Ende und Großschreibung vor Kleinschreibung.

**Oberfläche**

- Neu aufgebaut nach dem abgestimmten Entwurf: Karten mit Bild und Favoriten-Herz,
  Flaschen-Platzhalter, Tag-Filter als Chips, sortierbare Spalten, Feldmatrix,
  Dashboard mit Kennzahlkarten, Rückgängig nach dem Löschen, zwei Karten pro Reihe
  auf dem Smartphone.
- Der Setup-Code steht im Container-Log.
- `pnpm demo` startet die echte App mit Beispieldaten als Vorschau.

## 0.1.0 – 2026-11-03

Erste Produktversion von Puffolio.

- Persönliche Sammlungen, geschütztes Setup, Anmeldung und Nutzerverwaltung.
- Konfigurierbare typisierte Felder einschließlich Datum, Bewertung, Bild,
  Tags und Farbe; bearbeiten, umordnen und archivieren.
- Liquidverwaltung mit gemeinsamer Listen-/Kachelansicht, Favoritenfilter,
  Suche, Sortierung, Bearbeitungskonflikten und Papierkorb.
- Private Bildverarbeitung und manuell nachbearbeitbare 4:3-Ausschnitte.
- Konfigurierbares Dashboard und Nikotinrechner auf der Tools-Seite.
- Gemeinsames responsives Design, Hell/Dunkel/System und aufrufbare Hilfen.
- Sammlungsexport/-import, Instanzsicherung und Offline-Wiederherstellung.
- Einzelcontainer mit SQLite, Multiarch-Images, Compose und Unraid-Template.

Betriebsprüfungen und bekannte Grenzen sind in den Releasehinweisen dokumentiert.
