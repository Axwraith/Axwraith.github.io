# Axwraith.github.io

Personal site of Axwraith. Plain static page (no build step, no dependencies) served by GitHub Pages from `docs/`.
Theme: terminal / crawler. One monospace system font stack, one accent colour, no raster art.

## Development

```bash
npm run dev     # serves docs/ at http://localhost:8765
```

## Structure

- `docs/index.html`: the whole page (content, metadata, JSON-LD)
- `docs/assets/css/axwraith.css`: theme tokens and layout
- `docs/assets/js/`: `main.js` boots small modules: cursor-tracking ASCII background (`field.js`), live status card (`card.js`), terminal (`terminal.js`), themes (`theme.js`), Spotify now-playing box (`nowplaying.js`), optional track player (`player.js`)
- `scripts/` + `.github/workflows/nowplaying.yml`: Action that writes `docs/data/nowplaying.json` from Spotify (see `SPOTIFY_SETUP.md`)
- `docs/assets/img/og.png`: social preview, rendered from `design/og.html`
- `docs/favicon.svg`, `robots.txt`, `sitemap.xml`
- `design/`: private sources (`og.html`, old art, notes); not published
