# FITPRO Active â€” "Try the Look" runway

A shoppable runway for the FITPRO Active Sculpt Set: cut-out models in a carousel,
numbered pins on each garment, a colour/size sheet and a bag drawer.

**Live demo:** https://pv00039.github.io/fitpro-runway/

![Runway preview](images/cutout-01-sunbeam.webp)

## What's here

| Folder | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | Stand-alone demo page (no build step, open `index.html`) |
| `images/` | Six looks: original photos (`look-*`) and background-removed cut-outs (`cutout-*`) |
| `shopify/` | The same runway as a Shopify Online Store 2.0 section, using the real cart â€” see [shopify/README.md](shopify/README.md) |

## Demo features

- Centre look sharp, neighbours scaled and blurred; autoplays through all six looks
- 01â€“06 timeline with progress, arrows, pause, keyboard arrows and swipe
- Page glow tints to the current look's colour
- Pins on the bra and shorts open a sheet with colour swatches and sizes; picking a colour moves the runway
- Bag drawer with quantities and a free-shipping progress bar (demo checkout is not connected)

## Run locally

```sh
python -m http.server 8000
```

Then open http://localhost:8000.

## Shopify

Copy the files in `shopify/` into your theme (or follow the step-by-step guide in
[shopify/README.md](shopify/README.md)), then link your bra, shorts and set products to each look
in the theme editor.
