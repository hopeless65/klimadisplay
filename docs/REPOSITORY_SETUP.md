# Repository auf GitHub veröffentlichen

Diese Anleitung beschreibt, wie du das vorbereitete Klimadisplay-Projekt in ein eigenes GitHub-Repository übernimmst.

## 1. GitHub-Repository anlegen

1. Auf GitHub anmelden.
2. Über **New repository** ein neues Repository erstellen, zum Beispiel mit dem Namen `klimadisplay`.
3. Eine kurze Beschreibung eintragen, zum Beispiel: `Animiertes Temperatur- und Wetterdisplay als Home-Assistant-Custom-Integration`.
4. Sichtbarkeit auswählen. Für die spätere Verwendung als HACS-Custom-Repository muss Home Assistant Zugriff auf das Repository haben.
5. Am einfachsten ein leeres Repository ohne automatisch erzeugte README-, Lizenz- oder `.gitignore`-Datei erstellen.

## 2. Platzhalter im Manifest anpassen

Das Manifest ist bereits auf `hopeless65/klimadisplay` eingestellt. Falls du später den Repository-Namen oder Besitzer änderst, musst du die URLs und `codeowners` dort anpassen.

Das Manifest enthält bereits diese Angaben:

```json
{
  "documentation": "https://github.com/hopeless65/klimadisplay#readme",
  "issue_tracker": "https://github.com/hopeless65/klimadisplay/issues",
  "codeowners": ["@hopeless65"]
}
```

Wenn dein Repository anders heißt als `klimadisplay`, auch den Repository-Namen in beiden URLs ändern.

## 3. Dateien in das Repository übertragen (Debian/Linux)

Das ZIP-Archiv entpacken. Im entpackten Verzeichnis müssen `README.md`, `hacs.json` und `custom_components/` direkt nebeneinander liegen.

### Variante A: Du hast ein neues, leeres GitHub-Repository angelegt

Im Terminal in das entpackte Projektverzeichnis wechseln und diese Befehle ausführen. Die URL anpassen:

```bash
git init -b main
git add .
git commit -m "Initial commit: Klimadisplay 1.1.0"
git remote add origin https://github.com/hopeless65/klimadisplay.git
git push -u origin main
```

### Variante B: Das Ziel-Repository existiert bereits

Zuerst das Repository klonen:

```bash
git clone https://github.com/hopeless65/REPOSITORY.git
```

Dann den Inhalt des entpackten Klimadisplay-Projektordners in den geklonten Repository-Ordner kopieren. Die vorhandenen Dateien nicht blind überschreiben, falls du dort bereits eigene Inhalte hast. Danach:

```bash
cd REPOSITORY
git status
git add .
git commit -m "Add Klimadisplay Home Assistant integration"
git push
```

## 4. Ergebnis in GitHub kontrollieren

Die oberste Verzeichnisebene deines Repositorys muss ungefähr so aussehen:

```text
README.md
CHANGELOG.md
hacs.json
custom_components/
└── klimadisplay/
    ├── manifest.json
    ├── __init__.py
    ├── config_flow.py
    ├── const.py
    ├── sensor.py
    ├── frontend/
    └── translations/
```

Wichtig: `custom_components` darf nicht versehentlich in einem zusätzlichen Unterordner liegen. HACS erwartet die Integration unter `ROOT/custom_components/klimadisplay/`.

## 5. Optional: Version 1.1.0 als GitHub Release veröffentlichen

1. Im GitHub-Repository **Releases → Draft a new release** öffnen.
2. Als Tag `v1.1.0` erstellen.
3. Als Titel `Klimadisplay 1.1.0` eintragen.
4. Die Änderungen aus `CHANGELOG.md` in die Beschreibung übernehmen.
5. Release veröffentlichen.

HACS kann auch den Standard-Branch verwenden. Releases sind aber für nachvollziehbare Versionen und spätere Updates empfehlenswert.

## 6. In HACS als benutzerdefiniertes Repository hinzufügen

1. In Home Assistant **HACS → Integrationen** öffnen.
2. Drei-Punkte-Menü → **Benutzerdefinierte Repositories** auswählen.
3. Deine vollständige GitHub-Repository-URL eintragen, zum Beispiel `https://github.com/hopeless65/klimadisplay`.
4. Kategorie **Integration** auswählen und hinzufügen.
5. Danach Klimadisplay in HACS suchen und herunterladen.
6. Home Assistant neu starten und die Integration unter **Einstellungen → Geräte & Dienste** hinzufügen.

Offizielle HACS-Dokumentation:

- Benutzerdefinierte Repositories: https://hacs.dev/docs/faq/custom_repositories/
- Anforderungen an Integrations-Repositories: https://hacs.dev/docs/publish/integration/

## 7. Spätere Änderungen veröffentlichen

Änderungen an Python- oder JavaScript-Dateien zunächst lokal testen. Danach die Versionsnummer in diesen Dateien synchron erhöhen:

- `custom_components/klimadisplay/manifest.json` → `version`
- `custom_components/klimadisplay/const.py` → `VERSION`
- `custom_components/klimadisplay/frontend/klimadisplay-card.js` → `KLIMADISPLAY_VERSION`
- `CHANGELOG.md`

Anschließend committen und pushen. Für eine HACS-Version einen passenden neuen Tag verwenden, z. B. `v1.2.0`.

## 8. Lizenz festlegen

Das vorbereitete Projekt enthält absichtlich keine `LICENSE`-Datei. Wenn du das Repository öffentlich veröffentlichst und anderen die Nutzung, Änderung oder Weitergabe erlauben möchtest, wähle eine passende Lizenz (z. B. MIT) und ergänze die offizielle Lizenzdatei. Ohne Lizenz solltest du nicht davon ausgehen, dass Dritte das Projekt frei weiterverwenden dürfen.
