# Klimadisplay für Home Assistant

Eine eigene Home-Assistant-Integration mit konfigurierbarer Lovelace-Karte für eine animierte Innen-/Außentemperatur- und Wetteranzeige.

**Aktuelle Version:** `1.1.0`  
**Domain:** `klimadisplay`  
**Karten-Typ:** `custom:klimadisplay-card`

> Hinweis: Diese Integration wurde als individuelle Custom Integration erstellt. Sie wurde vor der Veröffentlichung nicht auf allen Home-Assistant-Versionen und Installationsarten praktisch getestet. Rückmeldungen und Fehlerberichte sind willkommen.

## Funktionen

- Innen- und Außentemperatur werden abwechselnd im Vollbild angezeigt.
- CO₂-Wert unter der Innentemperatur; die Farbe ändert sich abhängig vom Messwert.
- Außen- und Innentemperatur erhalten abhängig vom Messwert unterschiedliche Farben.
- Animierter Wetterhintergrund mit Sonne, Wolken, Regen, Schnee, Gewitter, Sternenhimmel und Mondphase.
- Wolkengeschwindigkeit kann anhand eines Windsensors angepasst werden.
- Regentropfen erscheinen nur bei tatsächlich gemeldetem Niederschlag durch den ausgewählten Regensensor.
- Sensoren werden im Home-Assistant-Konfigurationsdialog ausgewählt; Entity-IDs müssen nicht in der Karten-YAML eingetragen werden.
- Verbindungs-Watchdog: Bei Verlust der Verbindung zum Home-Assistant-Frontend wird nach einer einstellbaren Wartezeit nach Wiederverbindung aktualisiert oder der Integrationseintrag neu geladen.
- Keine externen JavaScript-Bibliotheken erforderlich.

## Voraussetzungen

- Home Assistant mit Unterstützung für Config Flows und Lovelace-Custom-Cards.
- Die Home-Assistant-HTTP-Integration muss aktiv sein (in einer normalen Home-Assistant-Installation ist sie standardmäßig vorhanden).
- HACS ist optional. Die Integration kann auch manuell installiert werden.

## Installation über HACS

Nach dem Hochladen dieses Projekts auf GitHub kann es als benutzerdefiniertes Repository in HACS hinzugefügt werden:

1. Home Assistant öffnen und **HACS → Integrationen** aufrufen.
2. Oben rechts das Drei-Punkte-Menü öffnen und **Benutzerdefinierte Repositories** auswählen.
3. Die GitHub-Adresse dieses Repositorys eintragen, zum Beispiel `https://github.com/hopeless65/klimadisplay`.
4. Als Kategorie **Integration** auswählen und hinzufügen.
5. In HACS nach **Klimadisplay** suchen und die Integration herunterladen.
6. Home Assistant neu starten.
7. Unter **Einstellungen → Geräte & Dienste → Integration hinzufügen** nach **Klimadisplay** suchen.

Die Integration muss in einem Repository liegen, in dessen Wurzelverzeichnis `custom_components/klimadisplay/` vorhanden ist.

Offizielle HACS-Anleitung: <https://hacs.dev/docs/faq/custom_repositories/>

## Manuelle Installation

1. Den Ordner `custom_components/klimadisplay` aus diesem Repository herunterladen.
2. Den Ordner in das Home-Assistant-Konfigurationsverzeichnis kopieren, sodass diese Struktur entsteht:

   ```text
   config/
   └── custom_components/
       └── klimadisplay/
           ├── __init__.py
           ├── config_flow.py
           ├── const.py
           ├── manifest.json
           ├── sensor.py
           ├── frontend/
           │   └── klimadisplay-card.js
           └── translations/
               ├── de.json
               └── en.json
   ```

3. Home Assistant neu starten.
4. **Einstellungen → Geräte & Dienste → Integration hinzufügen** öffnen.
5. Nach **Klimadisplay** suchen und die Einrichtung starten.

## Sensoren auswählen

Im Einrichtungsdialog sind die beiden Temperatur-Entitäten erforderlich. Alle weiteren Einträge sind optional.

| Auswahl | Verwendung |
|---|---|
| Innentemperatur | Große Temperaturanzeige für den Innenbereich (erforderlich) |
| Außentemperatur | Große Temperaturanzeige für den Außenbereich (erforderlich) |
| CO₂ | Wert unter der Innentemperatur und farbliche CO₂-Warnung |
| Wetterzustand | Bestimmt die Wetterlage und den Hintergrund |
| Regen | Steuert die Regentropfen anhand des Messwerts |
| Wind | Steuert die Geschwindigkeit der Wolkenanimation |
| Bewölkungsgrad | Beeinflusst Wolkenanzahl und Sonnensichtbarkeit |
| Mondphase | Zeigt die von Home Assistant ermittelte Mondphase nachts an |
| Sonnenstand | Unterscheidet Tag und Nacht über `sun.sun` |

Die Wetterauswahl akzeptiert einen normalen Sensor mit beschreibendem Zustand (zum Beispiel `sensor.openweathermap_weather`) oder eine Wetter-Entität aus der Domain `weather`.

### Entitäten nachträglich ändern

Unter **Einstellungen → Geräte & Dienste → Klimadisplay → Konfigurieren** können die ausgewählten Sensoren und Watchdog-Optionen jederzeit geändert werden.

## Lovelace-Ressource eintragen

Die Integration stellt die JavaScript-Datei unter folgender URL bereit:

```text
/klimadisplay/klimadisplay-card.js
```

Die Datei muss zusätzlich einmalig als Dashboard-Ressource registriert werden.

### Dashboard im Storage-Modus (übliche UI-Verwaltung)

1. **Einstellungen → Dashboards** öffnen.
2. Oben rechts das Drei-Punkte-Menü öffnen und **Ressourcen** auswählen.
3. **Ressource hinzufügen** anklicken.
4. Folgende Werte eintragen:

   - **URL:** `/klimadisplay/klimadisplay-card.js`
   - **Ressourcentyp:** `JavaScript-Modul`

5. Speichern und das Dashboard im Browser mit `Strg` + `F5` neu laden.

Falls der Menüpunkt Ressourcen nicht angezeigt wird, den erweiterten Modus im Benutzerprofil aktivieren.

### YAML-Dashboard

Wenn die Ressourcen in der YAML-Konfiguration verwaltet werden, folgende Ressource in den vorhandenen Ressourcen-Block eintragen (nicht einen zweiten `resources:`-Block anlegen):

```yaml
resources:
  - url: /klimadisplay/klimadisplay-card.js
    type: module
```

## Karte einfügen

Die Karte benötigt keine Entity-IDs. Sie findet die Konfiguration der Integration automatisch:

```yaml
type: custom:klimadisplay-card
```

Für ein Vollbild-Klimadisplay empfiehlt sich eine Panel-Ansicht. Eine Beispielkonfiguration befindet sich in [`lovelace-example.yaml`](lovelace-example.yaml).

## Verbindungs-Watchdog (ab Version 1.1.0)

Die Watchdog-Einstellungen befinden sich in den Optionen der Klimadisplay-Integration.

- **Wartezeit:** 15 bis 1800 Sekunden; Standard ist 60 Sekunden.
- **Nur Daten aktualisieren (Standard):** Nach einer ausreichend langen Unterbrechung und erfolgter Wiederverbindung fragt die Karte die aktuellen Zustände über die Home-Assistant-WebSocket-API erneut ab.
- **Integration neu laden:** Alternativ ruft die Karte `homeassistant.reload_config_entry` für den Klimadisplay-Konfigurationseintrag auf. Dafür sind Administratorrechte erforderlich. Wenn das Neuladen fehlschlägt, versucht die Karte, die Zustände direkt zu aktualisieren.

Der Timer läuft im Browser. Während Home Assistant nicht erreichbar ist, kann der Browser keine Aktion an Home Assistant senden. Deshalb wird nach Ablauf der Wartezeit die Wiederherstellung vorgemerkt und erst bei wiederhergestellter Verbindung ausgeführt. Der Watchdog startet weder Home Assistant noch den Browser neu.

Die offizielle Home-Assistant-Dokumentation beschreibt das gezielte Neuladen eines einzelnen Integrationseintrags: <https://www.home-assistant.io/actions/homeassistant.reload_config_entry/>.

## Update

### Bei Installation über HACS

In HACS die verfügbare Aktualisierung der Integration installieren und Home Assistant anschließend neu starten, falls HACS dazu auffordert.

### Bei manueller Installation

1. Den vorhandenen Ordner `custom_components/klimadisplay` sichern.
2. Den Ordner durch die neue Version ersetzen.
3. Home Assistant neu starten.

Die ausgewählten Entitäten werden in der Konfiguration von Home Assistant gespeichert und liegen nicht in den Python-Dateien. Sie bleiben bei einem normalen Datei-Update erhalten.

## Fehlerbehebung

### „Klimadisplay-Konfiguration nicht gefunden“

Prüfen, ob die Integration unter **Einstellungen → Geräte & Dienste** eingerichtet wurde und ob der Konfigurationssensor der Integration vorhanden ist. Anschließend die Seite neu laden.

### „Custom element doesn't exist: klimadisplay-card“

Prüfen, ob die Ressource `/klimadisplay/klimadisplay-card.js` als **JavaScript-Modul** registriert ist. Danach Browser-Cache bzw. Companion-App vollständig aktualisieren.

### Karte bleibt nach einem Update leer

Browser mit `Strg` + `F5` neu laden. Bei der Companion-App kann ein vollständiges Beenden und erneutes Öffnen erforderlich sein.

### Integration neu laden funktioniert nicht

Die Aktion `homeassistant.reload_config_entry` setzt Administratorrechte voraus. In diesem Fall in den Optionen **Nur Daten aktualisieren** verwenden.

## Repository-Struktur

```text
.
├── .github/workflows/validate.yml
├── custom_components/klimadisplay/
│   ├── frontend/klimadisplay-card.js
│   ├── translations/de.json
│   ├── translations/en.json
│   ├── __init__.py
│   ├── config_flow.py
│   ├── const.py
│   ├── manifest.json
│   └── sensor.py
├── docs/REPOSITORY_SETUP.md
├── CHANGELOG.md
├── hacs.json
├── lovelace-example.yaml
└── README.md
```

## Lizenz

Dieses Projekt steht unter der **MIT-Lizenz**. Du darfst die Software verwenden, kopieren, verändern, zusammenführen, veröffentlichen, verbreiten, unterlizenzieren und verkaufen, sofern der Copyright- und Lizenzhinweis in allen Kopien oder wesentlichen Teilen enthalten bleibt. Die Software wird ohne Gewährleistung bereitgestellt. Den vollständigen Lizenztext findest du in der Datei [`LICENSE`](LICENSE).

Copyright (c) 2026 hopeless65.
