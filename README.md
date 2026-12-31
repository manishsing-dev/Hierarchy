# Tiwari Family Tree

An interactive, responsive family-tree website built with HTML, CSS and vanilla JavaScript. The textured color ribbons use Canvas 2D and continuously flowing gradients. Includes dark/light/system themes, automatic member colors, per-member color customization, mobile panning and pinch zoom, a circular member picker, search, editable family profiles, timeline, and gallery.

## Run locally

Clone the repository, then start a local web server from the repository root:

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. No package installation or build step is required.

## Project structure

- `dist/index.html` — application markup
- `dist/style.css` — responsive design, themes and transitions
- `dist/app.js` — family data, graph and animation rendering, navigation, persistence
- `dist/assets/portraits.png` — fictional demo portrait sprite from the supplied design mockup

The family data is fictional sample data. Changes and preferences are stored in each browser's localStorage; there is no shared backend or cross-device synchronization. Use the Settings export/import controls to make backups.

Live site: https://tiwari-family-tree.wakeru-4040.chatgpt.site
