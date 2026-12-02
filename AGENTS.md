# Hinweise für Coding-Agenten

Puffolio ist eine selbst gehostete Sammlungs-App für Liquids: Go und SQLite im Backend, React,
TypeScript und reines CSS im Frontend (`web/`). Das gebaute Frontend (`web/dist`) wird in das
Binary eingebettet. Die Oberfläche ist deutsch.

## Prüfen

```sh
pnpm --dir web typecheck
pnpm --dir web test          # Vitest
pnpm --dir web build         # vor dem Go-Build, wegen web/dist
go test ./... -count=1
go vet ./...
pnpm --dir web test:e2e      # Playwright gegen work/bin/puffolio
python3 docs/scripts/lint-design.py
python3 docs/scripts/contrast.py
```

`pnpm --dir web demo` startet die echte App mit Beispieldaten. `work/` ist lokal und wird nie
versioniert.

## Oberfläche

Verbindlich ist [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) („Feinschliff“). Die Kurzfassung:

- **Bausteine statt Eigenbau.** Neue Oberflächen entstehen aus `web/src/ui` (`controls`,
  `display`, `overlays`, `charts`). Keine zweite Implementierung eines vorhandenen Musters. Eine
  neue Komponente nur bei echtem Bedarf und mit Eintrag in der Galerie (`web/src/dev/Gallery.tsx`,
  im Entwicklungsserver unter `/dev/galerie`).
- **Nur Tokens.** Farben, Schriftgrößen, Abstände, Radien und z-Index kommen aus
  `web/src/styles/tokens.css`. Keine Hexwerte, keine Inline-Farben (außer Tagfarben als Custom
  Property), keine Webschriften, kein `system-ui`.
- **Stylesheets:** Bausteine in `components.css`, Rahmen in `shell.css`, Seitenlayout je Bereich in
  `styles/pages/*.css`. Eine Seite gestaltet keine Komponentenklasse um, höchstens unter ihrer
  eigenen Wurzelklasse (`.settings .panel`).
- **Texte:** kurz, vom Nutzer her, Satzanfang groß. Buttons nennen die Aktion („In Papierkorb“,
  nie „Bestätigen“), die Aktion behält ihren Namen bis in den Toast. Fehler sagen, was passiert
  ist und was zu tun ist. Keine Mittelpunkt-Ketten, keine Pfeile in Buttons, keine
  Großbuchstaben-Labels.
- **Barrierefreiheit (WCAG 2.2 AA):** alles per Tastatur erreichbar, sichtbarer Fokus, Namen an
  Icon-Buttons (`IconButton` mit `label`), Fehler am Feld (`Field`), Status nie nur über Farbe,
  Touch-Ziele mindestens 40 px. Fokusführung nach `web/src/ui/focus.ts`: Nach dem Entfernen geht
  der Fokus zum Nachbarn, nach „Rückgängig“ zum wiederhergestellten Element, nie auf `body`.
- **Responsiv:** Seitenleiste ab 1280 px, Icon-Leiste von 900 bis 1279 px, Tab-Leiste darunter.
  Sammlung und Übersicht richten sich nach der Containerbreite. Jede Änderung auf dem Telefon und
  am Desktop, in Hell und Dunkel ansehen.
- **Adressen bleiben:** `/dashboard`, `/liquids`, `/tools/nicotine`, `/settings?section=…`;
  `/liquids?new=1` öffnet den Editor, `/liquids?liquid=<id>` das Detail.

## Nicht ohne Freigabe der Maintainer

- Bestehende Funktionen, Optionen oder Einstellungen entfernen.
- Neue Abhängigkeiten oder externe Dienste.
- Datenbankschema, API oder Konfiguration ändern.
- Releases, Tags oder Pushes.
