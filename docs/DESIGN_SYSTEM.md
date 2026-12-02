# Puffolio-Design-System „Feinschliff“

Verbindlich für jede Oberfläche von Puffolio, seit 0.5. Die Richtung „Feinschliff“ wurde am
2026-12-02 gewählt; die Designphase mit Audit, Varianten und Reviews liegt auf dem Branch
`design/redesign`.

- **Quellen:**
  - `web/src/styles/tokens.css` für alle Werte;
  - die Bausteine in `web/src/ui` (Abschnitt 5);
  - die Component Gallery unter `/dev/galerie`, nur im Entwicklungsserver (`pnpm --dir web dev`), nicht im ausgelieferten Build. Sie zeigt jeden Baustein mit seinen Zuständen auf festen Beispieldaten und braucht keinen Server (`web/src/dev/Gallery.tsx`, Stile in `styles/pages/gallery.css`).
- **Stylesheets:** `base.css` (Grundelemente, Fokus, Kontrastmodus), `components.css` (Bausteine), `shell.css` (Seitenleiste, Kopfleiste, Tab-Leiste, Schnellsuche) und je Bereich eine Datei in `web/src/styles/pages/`.
- **Die laufende App ist die Referenz:** `pnpm --dir web demo` startet sie mit Beispieldaten, `pnpm --dir web screenshots` erzeugt daraus `docs/screenshots`.

## 1. Haltung

- **Heutige Identität, systematisiert.** Puffolio bleibt Limette auf grünstichigem Schwarz und Oliv auf Papier, mit Seitenleiste und der Schrift des Systems. Neu sind das Zeichen, die Regeln und die Bausteine. Gewohntes ändert sich nicht.
- **Die Sammlung ist der Inhalt.** Farbe bringen die Fotos, die Flaschenfarben und die Tagfarben. Die Oberfläche bleibt ruhig.
- **Limette ist selten.** Die Akzentfarbe markiert nur:
  - die Primäraktion,
  - die Auswahl,
  - den Fokus,
  - die aktive Navigation,
  - Diagramme mit einer einzigen Serie (abgetönt, `--chart-single`).

  Sonst nichts, vor allem nie einen Zustand.
- **Eine Primäraktion je Bereich.** Weitere Aktionen sind sekundär oder liegen in einem Menü.
- **Besucher sehen dieselbe Oberfläche ohne ändernde Bedienelemente.**
  - Diese Bedienelemente werden entfernt, nicht deaktiviert.
  - Die Sicherheit liegt beim Server.
  - Besucher starten in der Sammlung (Abschnitt 3).

## 2. Tokens (`tokens.css`)

Farben werden nur als semantische Tokens verwendet. Hexwerte stehen ausschließlich in `tokens.css` (die 32 Tagfarben in `web/src/components/PalettePicker.tsx`); `docs/scripts/lint-design.py` prüft das. Das Erscheinungsbild folgt standardmäßig dem System („Wie System“); wählbar sind Hell und Dunkel.

### Farben

| Rolle | Token | Hell | Dunkel |
| --- | --- | --- | --- |
| Seitenhintergrund | `--bg` | `#F4F5EF` | `#111411` |
| Seitenleiste, Kopf- und Tab-Leiste | `--bg-bar` | `#FAFBF6` | `#151814` |
| Fläche (Panel, Karte, Dialog) | `--surface` | `#FFFFFF` | `#1A1E19` |
| Ruhige Fläche (Sekundärbutton, Tabellenkopf) | `--surface-2` / `--surface-3` | `#ECEFE5` / `#E1E7D6` | `#222720` / `#2C3327` |
| Hover | `--surface-hover` | `#EEF1E8` | `#242A22` |
| Bildbühne | `--stage` | `#ECEEE6` | `#20251E` |
| Linie | `--border` / `--border-subtle` / `--border-strong` | `#DBE1D2` / `#E6EADF` / `#C3CBB7` | `#30372B` / `#262C23` / `#3D4637` |
| Eingabefeld-Kontur (≥ 3 : 1) | `--control-border` | `#7A876F` | `#68745F` |
| Text | `--text` / `--text-2` / `--text-muted` / `--text-disabled` | `#20261D` / `#3C4537` / `#5E6858` / `#9AA392` | `#F2F4EA` / `#D2D8C8` / `#A8B19F` / `#646D5C` |
| **Akzent** | `--accent` (Fläche) / `--accent-text` (Text, Link) | Oliv `#3F6419` / `#355B12` | Limette `#C5F16B` / `#C5F16B` |
| Text auf Akzent | `--text-on-accent` | `#FFFFFF` | `#18210E` |
| Akzentfläche leicht | `--accent-soft` / `--accent-soft-border` | `#E6EFDA` / `#B6CC98` | `#28331D` / `#4B6130` |
| Fokus | `--focus` | `#3F6419` | `#C5F16B` |
| Erfolg / Warnung / Fehler / Info | `--success` `--warning` `--danger` `--info` (+ `-soft`) | `#17784A` `#965A00` `#C0322B` `#1D6B98` | `#5CC98D` `#EEB054` `#FF8A80` `#6FC1EC` |
| Bewertung / Favorit | `--rating` / `--favorite` | `#B37A12` / `#D23A6C` | `#F0BF4C` / `#FF7FA6` |
| Haltbarkeit (4 Stufen) | `--shelf-good` `--shelf-fair` `--shelf-low` `--shelf-expired` | `#1F9466` `#B4810C` `#DB6A2A` `#C0322B` | `#46C08E` `#E3B03C` `#F08A4B` `#FF7A70` |
| Diagramm, eine Serie | `--chart-single` | `#5E8C1E` | `#9FCD4F` |
| Diagrammserien | `--series-1` … `--series-6` | `#3552E6 #EF7A2D #10A58A #E3A300 #E0609C #7A5AE0` | `#6F84F5 #E2793A #1FAE93 #C69222 #DF6A9F #9078EA` |
| Marke (themenunabhängig) | `--brand-lime` / `--brand-leaf` / `--brand-ink` / `--brand-paper` | | `#C5F16B` / `#5E8C1E` / `#20261D` / `#F2F4EA` |

Regeln:
- **Akzent ist nie Semantik.**
  - „Voll haltbar“ ist Smaragdgrün (`--shelf-good`, etwa 158°), nicht die Limette (etwa 80°). Bisher war beides dieselbe Farbe; diese Kollision ist aufgehoben.
  - Erfolg ist ebenfalls ein kühles Grün.
- **Der Akzent wechselt mit dem Modus**, im Ton bleibt er gleich: Limette auf Dunkel, Oliv auf Hell. Auf Weiß wäre Limette mit etwa 1,3 : 1 unlesbar.
- **Haltbarkeit hat genau vier Stufen:** ab 50 %, 20 bis 49 %, unter 20 %, abgelaufen.
  - Meter, Filter und das Diagramm nutzen dieselben Stufen.
  - Neben jedem Meter steht immer Text („80 %“, „Abgelaufen“).
  - Es sind Zustandsfarben, keine Kategorien. „Mittel“ und „niedrig“ (Gelb und Orange) sind bei Deuteranopie kaum zu unterscheiden. Deshalb tragen sie immer Text, und das Diagramm hat eine Legende mit Zahlen.
- **Tagfarben** sind die 32 Palettenfarben des Produkts, unverändert.
  - Ein Tag ist eine getönte Fläche mit Farbpunkt; der Text steht in `--text`.
  - Im hellen Modus wird der Punkt abgedunkelt (`--tag-dot`).
- **Diagrammserien:**
  - Sie haben eine feste Reihenfolge und wechseln nie zyklisch. Ab der siebten Option werden die Werte zu „Weitere“ zusammengefasst.
  - Mit dem dataviz-Validator gegen beide Flächen geprüft:
    - Hell, `#FFFFFF`: alle Prüfungen bestanden. Orange und Gelb liegen unter 3 : 1 zur Fläche, deshalb gibt es immer Legende, Zahlen und eine Tabelle für Screenreader.
    - Dunkel, `#1A1E19`: alle Prüfungen bestanden.
- **Kontrast:** `docs/scripts/contrast.py` prüft 38 Paare je Modus.
  - Text ≥ 4,5 : 1.
  - Bedienelemente und Grafik ≥ 3 : 1.

### Typografie

- **Schrift:** die UI-Schrift der Plattform, ohne Webschrift.

  ```css
  -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', Ubuntu, Cantarell, 'Helvetica Neue', Arial, sans-serif
  ```

- **Kein `system-ui`:** Das Schlüsselwort wählt auf manchen Linux-Systemen und in CJK-Gebietsschemata eine chinesische Schrift. Im Playwright-Container ist genau das passiert.
- **Größe:** 0 KB Schriftdateien.
- **Darstellung je Plattform:** Windows zeigt Segoe UI, macOS und iOS San Francisco, Android Roboto, Linux Noto Sans, Ubuntu oder Cantarell. Die Screenshots der Prüfungen zeigen Liberation Sans (Arial-Metrik), denn nur diese Schrift ist im Container vorhanden.

| Stufe | Größe/Zeile | Verwendung |
| --- | --- | --- |
| `--text-2xl` | 24/30 | Seitentitel |
| `--text-display` | 36/42 | nur die zwei Antworten des Rechners |
| `--text-stat` | 28/34 | Kennzahlen |
| `--text-xl` | 20/26 | Bereichstitel in Einstellungen, Detailtitel |
| `--text-lg` | 16/24 | Abschnittstitel, Liquid-Namen auf Kacheln, Eingaben auf Touch-Geräten |
| `--text-md` | 14/20 | Fließtext, Buttons, Eingaben mit Maus |
| `--text-sm` | 13/18 | Labels, Hinweise, Tabellenköpfe, Metadaten |
| `--text-xs` | 12/16 | Tags, Badges, Meter-Text |
| `--text-2xs` | 11 | Achsen, Tab-Leiste, Tastenkürzel |

- **Einheiten:** Die Größen sind `rem`-Tokens (bei 16 px Grundschrift exakt die genannten Pixelwerte). So wirkt eine größer eingestellte Browserschrift. Abstände und Höhen bleiben in px.
- **Gewichte:** nur 400, 500, 600 und 700.
  - Plattformschriften sind oft statisch. Ein Zwischenwert wie 520 würde auf 600 oder 700 springen.
  - Namen, Titel und Kennzahlen stehen in 600 (`--label-weight`).
  - Wo eine Schrift nur Regular und Bold hat, wird 600 fett dargestellt.
- **Ziffern:** Alle Ziffern sind Tabellenziffern (global auf `body`). Sonst schluckt die Unterschneidung in „01.11.2026“ den Punkt.
- **Nicht verwendet:** Großbuchstaben-Labels und Monospace für Daten.
- **Datum:**
  - Native Datumsfelder folgen der Browsersprache.
  - Anzeigen außerhalb der Eingabe formatiert Puffolio immer als TT.MM.JJJJ.

### Abstand, Größe, Radius, Ebenen, Bewegung

- **Abstände:** auf dem 4-px-Raster, `--space-1` bis `--space-16` (4–64 px).
- **Höhen:**
  - `--control-sm` 28 px, `--control-md` 36 px, `--control-lg` 44 px.
  - Auf Touch-Geräten (`pointer: coarse`) gelten automatisch 40 bzw. 44 px.
  - Kompakte Ziele haben dort 40 px und mindestens 8 px Abstand.
  - Auf Touch sind auch Textlinks und klickbare Diagrammzeilen mindestens 40 px hoch: „Alle“ in Widgets, Kennzahlen, Legende, Tag-Balken, „So wird gerechnet“, Rückweg der Anmeldung.
- **Radius wächst mit der Fläche:**

  | Radius | Verwendung |
  | --- | --- |
  | 4 | Tags, Badges, Checkboxen |
  | 6 | kleine Buttons |
  | 8 | Buttons, Felder |
  | 10 | Karten, Panels |
  | 14 | Dialoge, Drawer |
  | voll | Avatare, Schalter, Chips |

- **Schatten:** nur auf schwebenden Ebenen (Menü, Dialog, Toast, Karten-Hover). Flächen trennen sich durch Linien.
- **Ebenen:**
  - `--z-sticky` 10, `--z-header` 20, `--z-dropdown` 30.
  - Dialoge und Drawer sind native `<dialog>` im Top-Layer.
  - Toasts und Tooltips rendern in den obersten offenen Dialog (`useTopHost`). So bleibt „Rückgängig“ auch im Detail klickbar.
- **Bewegung:**
  - Dauer 120, 180 oder 260 ms mit `--ease-out`.
  - Animiert wird nur, was eine Handlung beantwortet.
  - `prefers-reduced-motion` schaltet alle Animationen ab.
- **Breakpoints:**
  - 600: Telefon
  - 720: Liste wird zu Zeilen
  - 900: Tab-Leiste wird zur Seitenleiste
  - 1200: Übersicht zweispaltig
  - 1280: Icon-Leiste wird zur vollen Seitenleiste
  - Komponenten mit eigener Breite reagieren auf ihren Container statt auf das Fenster: Sammlungsliste (Tabelle ab 800 px bzw. 700 px für Besucher, Tag-Spalte ab 980 px) und Übersicht (zweispaltig ab 880 px Inhaltsbreite)
- **Inhalt:**
  - Inhaltsbreite maximal 1480 px, für die Sammlung 2000 px.
  - Seitenrand 32 px, unter 900 px 16 px.
  - Formulare und Einstellungen maximal 880 px.

## 3. Layout und Navigation

- **Seitenleiste ab 1280 px**, 216 px breit, wie heute (232 px):
  - Oben das Logo, darunter die Hauptnavigation mit Icon und Text.
  - Sie läuft über die ganze Seitenhöhe; ihr Inhalt bleibt beim Scrollen oben stehen (`position: sticky`, nicht `fixed`).
- **900–1279 px: Icon-Leiste, 64 px.**
  - Zeichen statt Logo, nur Icons.
  - Der Text bleibt zugänglicher Name und erscheint als Tooltip.
  - So behält die Tabelle bei 1024 px alle Spalten.
- **Kopfzeile rechts:**
  - Suche (Strg/⌘ K oder „/“).
  - Auf Übersicht und Sammlung die Primäraktion „Liquid hinzufügen“.
  - Kontomenü mit Profil, Erscheinungsbild Hell/Dunkel/System und Abmelden.
  - Besucher sehen dort Erscheinungsbild und „Anmelden“.
- **Unter 900 px:** Kopfleiste mit Zeichen, Suche und „+“ (Administrator); unten eine Tab-Leiste mit denselben Zielen.
- **Startseite je Rolle:**
  - Administrator: die Übersicht. Besucher: die Sammlung.
  - Der erste Navigationspunkt ist die Startseite: für Besucher „Sammlung, Übersicht, Nikotinrechner“.
  - Die Weiterleitung von `/` greift nur beim Einstieg und beim Rollenwechsel (Abmelden, „Ohne Anmeldung ansehen“). Ein Klick auf „Übersicht“ öffnet die Übersicht.
  - Das Logo führt zur Startseite der Rolle.
  - Reine Frontend-Regel, keine API-Änderung.
- **Seitenkopf:** Titel, eine Zeile Kontext, rechts höchstens eine Primäraktion.
- **Übersicht:**
  - 12-Spalten-Raster mit den Breiten 3 / 4 / 8, ab 880 px Inhaltsbreite; schmaler einspaltig.
  - Widgets einer Reihe sind gleich hoch.
  - Kennzahlen bilden ein Band ohne Deko-Icons.
- **Sammlung:**
  - Gespeicherte Ansichten als Reiter. Sie sind nur für den Administrator da; Besucher brauchen sie nicht (Entscheidung E4).
  - Darunter die Werkzeugzeile: Suche, Filter, rechts Sortierung, Darstellung und Anzeige.
  - Dann die Schnellfilter-Chips.
  - **Standard sind die Kacheln** (Entscheidung vom 2026-12-02). Die Liste ist einen Klick entfernt; die Wahl wird gespeichert, beim Administrator auf dem Server, bei Besuchern im Browser.
  - Die Liste ist eine Tabelle, wenn ihr Container mindestens 800 px breit ist (Besucher: 700 px), sonst Zeilen wie am Telefon. So wird keine Tabelle in ihrem Container abgeschnitten, auch auf Tablets mit Touch.
  - Unter 980 px Containerbreite entfällt die Tag-Spalte. Die Aktionsspalte haftet rechts.
  - Mit der Maus öffnet die ganze Zeile das Detail; für Tastatur und Screenreader ist der Name der Button.
- **Detail:** Seitenpanel (520 px), auf dem Telefon bildschirmfüllend.
- **Formulare:** große in einem Dialog (880 px), kurze in einem kleinen Dialog. Auf dem Telefon bildschirmfüllend bzw. als Sheet.
- **Einstellungen:**
  - Bereichsnavigation in drei Gruppen: Sammlung, Konto, Daten.
  - Auf dem Telefon ist jeder Bereich eine eigene Seite.

## 4. Marke

- **Zeichen:** Ein fettes P, dessen Innenraum der Puffolio-Tropfen ist. Freigegeben am 2026-12-02.
  - Der farbige Tropfen sitzt mit einem schmalen Spalt im tropfenförmigen Innenraum. Der Spalt zeigt den Hintergrund, so trennt sich der Tropfen über die Helligkeit vom P und nicht nur über den Farbton. Limette gegen helles P hatte nur 1,17 : 1; gegen den dunklen Spalt sind es rund 14 : 1. Die Umrisse des P sind unverändert.
  - Zweifarbig: P in Tinte, Tropfen in Laubgrün `#5E8C1E` auf hellem Grund.
  - Auf dunklem Grund: P in Papier `#F2F4EA`, Tropfen in Limette `#C5F16B`.
  - Einfarbig ist der Tropfen ausgespart.
- **Wortmarke:**
  - „puffolio“, Instrument Sans mit 86 % Breite und Gewicht 650, in Pfade umgewandelt.
  - Sie braucht keine Schrift zur Laufzeit.
  - Der Limetten-Punkt hinter der Wortmarke entfällt.
- **Icons:**
  - Dunkle Kachel `#111411` mit Papier-P und Limetten-Tropfen: Favicon, App-, PWA-, Docker- und Unraid-Icon.
  - Das Favicon nutzt einen größeren Tropfen, damit er bei 16 px lesbar bleibt.
- **Dateien:**
  - `assets/brand` (für README, Docker und Unraid) und `web/public/brand` (für die App) enthalten dieselben Dateien; ein Test prüft das.
  - Erzeugt werden sie aus einer Geometrie (`build_brand.py` mit `marks.py` auf dem Branch `design/redesign`, Ordner `design/brand/tools`). Von Hand geändert wird keine Datei.
  - `logo*.svg` Wortmarke mit Zeichen, `mark*.svg` nur das Zeichen, `favicon.svg` und `icon*.svg` die Kachel, die PNGs in 16 bis 512 px und `favicon.ico`. Die Pfade von 0.4 bleiben gültig, auch `icon-256.png` für Unraid.

## 5. Bausteine

| Baustein | Regel |
| --- | --- |
| `Button` | Varianten `primary`, `secondary` (ruhige Fläche, **ohne Kontur**), `outline`, `ghost`, `danger`, `danger-ghost`, `text`. Größen `sm`, `md`. Zustände: Hover, Active, Fokus-Ring, `aria-pressed`, `disabled`, `loading`. Der Text nennt die Aktion. |
| `IconButton` | Nur mit `label`: zugänglicher Name und Tooltip zugleich. |
| `Field` | Der einzige Formularrahmen: Label, Pflicht oder „optional“, Hinweis, Fehler **am Feld** (`aria-describedby`, `aria-invalid`). Gruppen sind `fieldset`/`legend`. |
| `Input`, `Select`, `Textarea`, `UnitInput` | Kontur `--control-border`; 36 px hoch (das Namensfeld im Liquid-Formular 44 px), auf Touch 44 px mit Schrift 16 px gegen den Zoom unter iOS. Fokus: 2-px-Kante in `--focus`. Einheit als Suffix. |
| `Checkbox`, `Radio`, `Switch` | Checkbox für Mehrfachwahl und Formularwerte, Schalter für sofort wirkende Einstellungen. |
| `Segmented` | 2–4 gleichrangige Optionen, die sofort wirken. Gewählt: Kante in `--control-border` und Akzenttext, nicht nur eine hellere Fläche. |
| `Tabs` | Bereiche einer Seite und gespeicherte Ansichten; aktiver Reiter mit Akzent-Unterstrich. |
| `Chip` | Filter. Gewählt: Häkchen bzw. gefülltes Herz, Akzent-Rand, halbfett, nicht nur Farbe. |
| `Tag` / `TagToggle` | Immer in Tagfarbe, Text in Textfarbe. Gewählt: Häkchen, dunkler Rand, halbfett. |
| `Badge` | Zustand mit Text: neutral, Erfolg, Warnung, Fehler, Info, Akzent; `solid` nur auf Fotos. Der Status in Tabellen ist neutral. |
| `Stars` / `RatingInput` | Keine Bewertung ist „—“ mit unsichtbarem Text „Keine Bewertung“, nie null Sterne. Eingabe als `radiogroup` mit einem Tab-Stopp. Pfeiltasten bewegen den Fokus, Leertaste oder Enter wählt, denn im Detail speichert jede Wahl sofort. Ein erneuter Klick entfernt die Bewertung. |
| `ShelfMeter` | 4 Stufen, `role="meter"` mit Wert und Text. |
| `LiquidImage` / `Bottle` | Quadratisch. Ohne Foto eine gezeichnete Flasche in Flaschenfarbe mit Initialen, überall gleich. |
| `LiquidCard` | Name (höchstens 2 Zeilen, voller Name als `title`), Unterzeile, Metazeile (Bewertung links, erstes Zahlenfeld rechts), Haltbarkeit, Tags (2 + „+n“). Die ganze Karte öffnet das Detail. Aufgebrauchte Liquids sind entsättigt und tragen ein Badge. |
| `LiquidTable` / `LiquidRows` | Tabelle (52 px, kompakt 40 px) ab 800 px Containerbreite, sonst Zeilen. Zeilenregel wie bei der Karte: Name auf höchstens 2 Zeilen, Unterzeile mit erstem Textfeld, erster Zahl und bis zu zwei Tags, darunter die Haltbarkeit. Zeilenaktionen: Favorit und Menü. Auswahl über die Checkbox, nicht über `aria-selected` an Karte oder Zeile. |
| `Panel` | Titel, optional Untertitel, Aktionen, Fuß. Keine Panels in Panels. |
| `Stat` | Label, Zahl, Bezug („von 8 markiert“). Aufeinanderfolgende Kennzahlen bilden ein Band. |
| `Menu` | Dropdown und Kontextmenü mit Pfeiltasten, Home, End und Escape. Tab schließt das Menü und geht vom Auslöser aus weiter. Fokus auf einem Eintrag: Innenring in `--focus`, nicht nur die Hover-Fläche. Gefährliches steht zuletzt, rot und durch einen Trenner abgesetzt. |
| `Dialog`, `Drawer`, `Confirm` | Native Dialoge. Beim Schließen geht der Fokus zum Auslöser; gibt es ihn nicht mehr, zu einem angegebenen Ersatz (`returnFocus`, im Detail die Zeile des Liquids) oder zu `main`. `Confirm` nennt die Folge und benennt den Button nach der Aktion. Auf dem Telefon ein Sheet in Inhaltshöhe. |
| `Toast` | Bestätigt jede Schreibaktion; „Rückgängig“ für Papierkorb, Status, Bewertung und das Löschen einer Ansicht. 4 s, mit Aktion 8 s; pausiert bei Hover und Fokus. Strg/⌘ Z löst das jüngste „Rückgängig“ aus, außer in Textfeldern; der Button zeigt das Kürzel. |
| `Notice`, `Empty`, `Skeleton` | Hinweise in vier Tönen. Leerzustand mit Titel, einem Satz und höchstens zwei Aktionen. Skelett ab 300 ms Ladezeit. |
| Diagramme | `BarList`, `Donut`, `Columns` (eine Serie in `--chart-single`), `StackBar` (Haltbarkeit). Ohne Bibliothek. Legende mit Zahlen, Tabelle für Screenreader. |

## 6. Texte

- Funktionsnamen sind kurz und vom Nutzer her gedacht.
- Aktionen behalten ihren Namen über den ganzen Ablauf („In Papierkorb“ → „… im Papierkorb“).
- Fehler sagen, was passiert ist und was zu tun ist.
- Keine Mittelpunkt-Ketten, keine Pfeile in Buttons, keine Großbuchstaben-Labels.

## 7. Barrierefreiheit (Ziel: WCAG 2.2 AA)

- Sichtbarer Fokus: 2-px-Ring mit Flächenabstand. Er ist ein Schatten plus eine transparente Kontur; im Modus „Erzwungene Farben“ wird die Kontur sichtbar (`Highlight`), Auswahl, aktive Navigation und Meter bekommen dort eigene Konturen.
- Skip-Link, auf Touch 44 px hoch.
- Beim Seitenwechsel springt der Fokus auf `main` (nicht bei Änderungen nur der Filter oder Sortierung).
- **Fokusführung** (`web/src/ui/focus.ts`):
  - Entfernt eine Aktion das fokussierte Element, geht der Fokus auf den Nachbarn in der Liste, sonst auf `main`. Nie auf `body`.
  - Nach „Rückgängig“ geht der Fokus auf das wiederhergestellte Element.
  - Elemente, die ein Liquid öffnen, tragen `data-open="<id>"`.
- **Tastatur:**
  - Strg/⌘ K öffnet die Schnellsuche. Es gibt kein Ein-Zeichen-Kürzel wie „/“ (WCAG 2.1.4).
  - Strg/⌘ Z: „Rückgängig“ des jüngsten Toasts.
  - Im Liquid-Formular speichern Enter in einem einzeiligen Feld und Strg/⌘ Enter überall.
  - Im Detail blättern Pfeil links/rechts nur, wenn der Fokus nicht in einem Bedienelement mit eigenen Pfeiltasten steht.
- **Ansagen:** Laden mit `aria-busy` und einem Statustext; ein Fehler beim Laden als `role="alert"`.
- **Landmarken:** Seitenleiste als `nav` mit Logo, Anmeldung und Einrichtung mit `main`.
- Genau eine `h1` je Seite.
- Status nie nur über Farbe.
- Touch-Ziele mindestens 40 bzw. 44 px.
- `prefers-reduced-motion` wird respektiert.
- Navigation in der Icon-Leiste: Der Text bleibt im zugänglichen Namen.
- axe lief in der Designphase auf allen Routen und Hauptdialogen der Preview und bei der Abnahme des Produkts auf den Hauptseiten. Die CI-Tests enthalten kein axe, weil das eine zusätzliche Abhängigkeit wäre. Ein manueller Test mit Screenreader steht aus.

## 8. Zulässig und unzulässig

| Zulässig | Unzulässig |
| --- | --- |
| Neue Seite aus `Panel`, `Field`, `Button`, `Table` usw. | Seiteneigene Buttons, Farben, Schriftgrößen oder Abstände |
| Layoutklassen in `styles/pages/*.css` | Dort eine Komponentenklasse umgestalten (Lint-Regel 5) |
| Neue Komponente bei echtem Bedarf, mit Eintrag in der Galerie | Zweite Implementierung eines vorhandenen Musters |
| Akzent für Primäraktion, Auswahl, Fokus, aktive Navigation; abgetönt für Diagramme mit einer Serie | Akzent für Überschriften, Icons, Rahmen, Status oder Haltbarkeit |
| Tagfarben aus der Palette | Freie Hexwerte im Code (Lint-Regeln 1 und 6) |
| Gewichte 400, 500, 600, 700 | Zwischengewichte, Webschriften, `system-ui` |

## 9. Prüfungen

| Befehl | Prüft |
| --- | --- |
| `python3 docs/scripts/lint-design.py` | Farbliterale, Schriftgrößen, z-index, `!important`, Seitenstile, die Bausteine umgestalten, Inline-Farben |
| `python3 docs/scripts/contrast.py` | WCAG-Kontrast aller Tokenpaare, beide Modi |
| `pnpm --dir web test` | Bausteine, Fokusführung, Formulare und Regressionen (Vitest) |
| `pnpm --dir web test:e2e` | Abläufe in Chromium, Firefox, WebKit und auf 360 px |
| `pnpm --dir web screenshots` | Screenshots für die Dokumentation aus der echten App |
| `/dev/galerie` im Entwicklungsserver | Jeder Baustein mit seinen Zuständen, in beiden Modi |

Neue Oberflächen werden auf dem Telefon und am Desktop, mit Tastatur, in beiden Modi und mit
200 % Zoom angesehen.
