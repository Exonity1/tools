# MP4TOMP3

Eine statische Frontend-App, die MP4-Dateien direkt im Browser in MP3-Dateien umwandelt.

## GitHub Pages

Die Website braucht kein Backend und keinen Build-Schritt.

1. Repository auf GitHub oeffnen.
2. `Settings` -> `Pages`.
3. Als Source `Deploy from a branch` auswaehlen.
4. Branch `main` und Ordner `/ (root)` waehlen.
5. Speichern.

Danach ist die App unter der GitHub-Pages-URL des Repositories erreichbar.

## Technik

- `index.html`, `styles.css` und `app.js` werden direkt von GitHub Pages ausgeliefert.
- Die MP4-Datei wird lokal per Web Audio API decodiert.
- Die MP3-Datei wird im Browser mit `lamejs` erzeugt.
- Es werden keine Dateien hochgeladen.
