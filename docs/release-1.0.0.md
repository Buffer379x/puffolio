# Puffolio 1.0.0

Ein neues Erscheinungsbild: „Feinschliff“. Puffolio bleibt Limette auf dunklem Grün und Oliv auf
Papier, bekommt aber ein neues Zeichen, eine neue Navigation und überall dieselben Bausteine.

![Die Sammlung als Kacheln](https://raw.githubusercontent.com/Buffer379x/puffolio/v1.0.0/docs/screenshots/liquids-kacheln.png)

## Neu

- **Logo und App-Icon:** ein P, dessen Innenraum der bisherige Puffolio-Tropfen ist.
- **Schnellsuche:** Strg/⌘ K findet Liquids, Hersteller und Seiten.
- **Detail im Seitenpanel:** Bewertung und Status lassen sich dort direkt ändern, und es geht zum
  vorherigen und nächsten Liquid, auch mit den Pfeiltasten.
- **Rückgängig:** „In Papierkorb“, Bewertung, Status und das Löschen einer gespeicherten Ansicht
  lassen sich im Toast oder mit Strg/⌘ Z zurücknehmen.
- **Komponenten-Galerie** für die Entwicklung unter `/dev/galerie`, nur im Entwicklungsserver.

## Geändert

- **Namen:** „Dashboard“ heißt „Übersicht“, „Liquids“ heißt „Sammlung“. Alle Adressen und
  Lesezeichen bleiben gültig.
- **Navigation:** Seitenleiste ab 1280 px, schmale Symbolleiste von 900 bis 1279 px, darunter eine
  Tab-Leiste am unteren Rand. Erscheinungsbild, Profil und Abmelden liegen im Kontomenü.
- **Besucher** starten in der Sammlung statt in der Übersicht.
- **Sammlung:** Sortierung und Anzeige sind Menüs, Filter ein Seitenpanel mit Trefferzahl und
  Schnellfiltern. Gespeicherte Ansichten stehen als Leiste über der Sammlung. Auf schmalen
  Bildschirmen wird die Tabelle zu Zeilen, in breiten bleibt beim seitlichen Scrollen der Name
  stehen.
- **Papierkorb aus dem Detail** ohne Rückfrage, dafür mit „Rückgängig“. Für mehrere ausgewählte
  Liquids bleibt die Rückfrage.
- **Formulare** zeigen Fehler am Feld. Im Liquid-Formular speichert Strg/⌘ Enter.
- **Übersicht:** Nebeneinanderliegende Kennzahlen bilden ein Band. Widgets werden über ihr Menü
  bearbeitet, verschoben und entfernt; die Breite heißt Schmal, Mittel oder Breit. Das
  Kreisdiagramm hat eine feste Größe.
- **Einstellungen:** eigene Bereiche für Haltbarkeit, Zuordnungen, Export und Import, Papierkorb
  und Sicherung. Auf dem Telefon führt eine Übersicht zu den Bereichen.
- **Nikotinrechner:** rechnet beim Tippen; Fehler stehen am Feld, „So wird gerechnet“ erklärt die
  Formel.
- **Einrichtung:** Danach führt „Erstes Liquid anlegen“ direkt zum Formular.

## Barrierefreiheit

Alle Seiten und Hauptdialoge wurden in Hell und Dunkel, am Desktop und auf dem Telefon mit axe
geprüft, ohne Befund. Auf Sammlung, Übersicht, Feldern und Rechner sind alle Touch-Ziele
nachgemessen mindestens 40 px groß. Der Fokus ist sichtbar und kehrt nach Dialogen an seinen
Ausgangspunkt zurück.

## Update

Das Datenbankschema bleibt gleich, eine Migration läuft nicht. Ein Rückweg auf 0.4.1 ist möglich,
und Sicherungen beider Versionen sind untereinander austauschbar.
