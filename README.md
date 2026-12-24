# Setje

Fitness-app die volledig op je eigen toestel werkt: geen account, geen server, geen kosten.

- `npm install` en `npm run dev`: ontwikkelen
- `npm test`: rekenregels testen
- `npm run build` en daarna `npm run e2e`: volledige app testen in Edge
- `npm run preview`: gebouwde app openen op http://localhost:4173

Zet je de app online, publiceer dan de inhoud van `dist` op een host met HTTPS. Installeren en offline openen werken op een telefoon alleen via HTTPS.

Alle grenswaarden staan bovenaan in `src/scores.ts`. De oefeningen staan in `src/data/exercises.json`.
Verander je het adres van de app, maak dan eerst een back-up: de opslag hoort bij het adres.

Zet het project in een map met een kort pad: bij een heel lang pad start TypeScript niet op Windows.
