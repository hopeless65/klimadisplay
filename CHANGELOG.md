# Changelog

## 1.1.1 - 2026-12-01

- Vollständige ursprüngliche Klimadisplay-Karte wiederhergestellt; die verkürzte Zwischenversion wurde entfernt.
- Animierte Wetterkulisse mit differenzierten Wolkenformen, Sonne, Regen, Schnee, Gewitter, Sternen und Mondphase bleibt erhalten.
- Temperaturwechsel, Farblogik, Windsteuerung der Wolken und Regenerkennung sind wieder in der vollständigen Darstellung enthalten.
- Versionsangaben in Integration und Frontend auf 1.1.1 angehoben.
- Persönliche Entity-IDs bleiben aus dem Repository entfernt; jede Installation wählt ihre eigenen Entitäten.

## 1.1.0 - 2026-12-01

- Verbindungs-Watchdog mit konfigurierbarer Wartezeit ergänzt.
- Nach Wiederverbindung optionales Neuladen des Klimadisplay-Konfigurationseintrags.
- Alternativ gezieltes Aktualisieren der Home-Assistant-Zustände über WebSocket.
- Fallback auf Zustandsaktualisierung, falls das Neuladen des Eintrags fehlschlägt.
- Entity-Auswahl und Watchdog-Optionen im Integrationsdialog.

## 1.0.0

- Erste Version der Klimadisplay-Integration mit konfigurierbarer Entitätsauswahl.
- Animierte Lovelace-Karte für Innen-/Außentemperatur und Wetterdarstellung.
