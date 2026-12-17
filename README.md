# 5th Room — Garden Design Studio

5th Room is a 100% static, zero-cost client-side web application for reimagining outdoor spaces. Upload or take a photograph of your garden, choose from six garden styles, arrange 24 interactive plants, pots, furniture, and ornaments on the canvas, and transform your space directly in the browser via the public Hugging Face ZeroGPU space (`black-forest-labs/FLUX.1-Kontext-dev`).

## Features

- **Zero Backend, Zero API Keys**: Runs completely in the browser with no server runtime, database, or paid credentials.
- **Browser-Side Photo Optimization**: Automatically scales uploaded garden photos proportionally up to 1024px (JPEG, 0.9 quality) using HTML5 Canvas.
- **Keyless Location Lookup**: Uses OpenStreetMap Nominatim reverse geocoding with zero API keys to tailor plant recommendations to your climate.
- **Local Browser Storage**: Saves recent redesigns in IndexedDB and studio presets in `localStorage`, complete with a Recent Designs strip and client-side JPEG download (`5th-room-garden-design.jpg`).

## Development & Static Deployment

```sh
npm install
npm run dev
```

Build a static production bundle ready to upload directly to **Cloudflare Pages** or **GitHub Pages** (`dist/`):

```sh
npm run build
```

All generated HTML, CSS, JavaScript, and `./garden-objects/*` assets use relative (`./`) paths so the `dist/` folder works both at root domains and project subpaths.
