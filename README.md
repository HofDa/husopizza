<img src="public/favicon.svg" width="64" height="64" alt="HusoPizza">

# HusoPizza — Pizzateig & Backplan (PWA)

Installierbare Progressive Web App (PWA) für Pizzateig mit anpassbaren Rezepten, Bäckerprozenten, Vorteig-Berechnung (Poolish & Biga), Rückwärts-/Vorwärts-Timeline und Erinnerungen.

## Features

- **14 kuratierte Pizzateig-Rezepte** (u. a. Neapolitanischer 8-Stunden-Teig, Kefir-Pizza, Neapolitanisch 24h/48h, 72-Stunden-Teig, Poolish Canotto, 100 % Biga, Sauerteig Napoletana, New York Style, Tonda Romana, Detroit Pan, Pinsa, Teglia, 5h Feierabend-Teig) + eigene Rezepte erstellen, kopieren & JSON Import/Export.
- **Präziser Teigrechner (Bäckerprozente):** Ballenanzahl, Ballengewicht, Hydration, Salz, Öl, Zucker/Honig, Frischhefe / Trockenhefe / Sauerteig (mit automatischer Hefe-Berechnung nach Gärzeit & Temperatur) sowie getrennte Vorteig-/Hauptteig-Zutaten.
- **Interaktive Timeline & Reminder:** Rückwärts-Planung („Wann essen?“) oder Start ab jetzt, Live-Countdown, automatisches Nachjustieren bei Zeitabweichungen, Abwiege-Checkliste, Display-Wach-Schalter (Wake Lock), **Push-Erinnerungen, die auch bei gesperrtem Handy oder geschlossener App ankommen** (über einen kleinen Cloudflare Worker), Signalton in der App sowie **`.ics` Kalender-Export mit Alarmen**.
- **Rezepte per Link teilen:** Ein Tipp auf „Teilen“ erzeugt einen Link (Rezept komprimiert im Link, kein Server). Wer ihn öffnet, kann das Rezept mit einem Tipp übernehmen.
- **Belag & Einkaufsliste:** 52 Sorten in 7 Kategorien – Klassisch, Italien, Gourmet, Preisgekrönt (Weltmeister-Margheritas von Gemignani & Di Francesco, Franco Pepes Margherita sbagliata, Pascarellas Ragù-Pizza, Bianco’s Rosa …), Kult & Legenden (Hellboy/Hot Honey, White Clam Pie, Detroit Red Top, Chicago Deep Dish, Di Fara, Mastunicola …), Verrückt (Hawaii, Africana, Döner …) und Süß – jeweils mit Belegen-Anleitung, „Nach dem Ofen“-Zutaten und Hintergrundgeschichte. „Überrasch mich“ würfelt einen Mix, der Backplan zeigt einen Belag-Spickzettel. Belag wird passend zur Teiggröße berechnet und mit dem Teig zu einer abhakbaren Einkaufsliste mit Packungsgrößen zusammengefasst – auch zum Teilen.
- **Offline-fähig (PWA):** Service Worker + Web App Manifest inkl. Icons, Screenshots und App-Kurzbefehlen. Neue Versionen werden im Hintergrund geladen und per „Aktualisieren“-Hinweis eingespielt – ein laufender Backplan wird nie unterbrochen.

## App öffnen & installieren

👉 **https://hofda.github.io/husopizza/**

- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“ / „Zum Startbildschirm hinzufügen“.
- **iPhone (Safari):** Seite öffnen → Teilen-Symbol → „Zum Home-Bildschirm“. Benachrichtigungen funktionieren auf iOS nur in der installierten App (ab iOS 16.4).

## Entwicklung & Start

```bash
npm install
npm run dev
```

## Produktion & Tests

```bash
npm run build
npm run preview
npm test
```

## Deployment

Jeder Push auf `main` baut die App per GitHub Actions (`.github/workflows/deploy.yml`) und veröffentlicht sie auf GitHub Pages unter `/husopizza/`.

Die Push-Erinnerungen kommen von einem Cloudflare Worker in [`push-worker/`](push-worker/README.md) (`https://husopizza-push.husopizza.workers.dev`), der separat mit `npx wrangler deploy` veröffentlicht wird.
