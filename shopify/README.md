# FITPRO Runway — Shopify section

A "Try the Look" runway for Online Store 2.0 themes (Dawn and most modern themes):
cut-out models in a carousel, numbered pins on each garment, a colour/size sheet,
and a bag drawer that uses your store's real cart and checkout.

## What's in here

| Path | Goes to |
|---|---|
| `sections/fitpro-runway.liquid` | theme › `sections/` |
| `assets/fitpro-runway.css` | theme › `assets/` |
| `assets/fitpro-runway.js` | theme › `assets/` |
| `templates/page.runway.json` | theme › `templates/` (optional, pre-filled with the 6 looks) |
| `files-to-upload/*.webp` | Shopify admin › **Content › Files** |

## Install (no code tools needed)

1. **Duplicate your live theme first** (Online Store › Themes › ⋯ › Duplicate) and work on the copy.
2. **Upload the cut-outs**: Content › Files › Upload the six `cutout-0N-*.webp` files.
   Keep the file names — the page template looks for them by name.
3. **Add the code**: on the theme copy, ⋯ › Edit code, then:
   - Sections › *Add a new section* › name it `fitpro-runway` › paste the contents of `fitpro-runway.liquid`.
   - Assets › *Add a new asset* › create `fitpro-runway.css` and `fitpro-runway.js` and paste each file.
   - Templates › *Add a new template* › type **page**, JSON, name it `runway` › paste `page.runway.json`.
4. **Create the page**: Online Store › Pages › Add page, title "Runway", and set its
   **Template** to `page.runway`. Save.
5. **Link your products**: Customize theme › open the Runway page › click each **Look** block and pick:
   - *Pin 1* → the sports bra product
   - *Pin 2* → the shorts product
   - *Set / bundle* → the set product (shown in the shop row only)
6. Preview, then publish the theme copy when you're happy.

With the Shopify CLI instead: copy the folders into your theme and run `shopify theme push --unpublished`.

## How products are matched

- Products should have a **Color** (or Colour) option and a **Size** option.
- Each look's **Variant colour value** (defaults to the look name, e.g. `Sunbeam`) must match the
  product's colour option value exactly (case doesn't matter). That colour is pre-selected when a
  shopper taps a pin, and picking another colour swatch moves the runway to that look.
- Sizes that are sold out in the chosen colour are shown crossed out.
- Products without a size option (or with one size) skip the size step.

## Settings you can change in the theme editor

Heading, italic accent word, subheading, background colour, model height, seconds per look,
show/hide the shop row, size note ("— model wears S"), and the free-shipping threshold
(set it to 0 to hide the progress bar). Per look: name, image, accent colour, pin positions,
and the floor-shadow offset.

## Adding new looks

Cut-outs should all share one frame size so models appear the same height.
The current ones are 688 × 1389 px with transparent backgrounds. After adding the image,
drag the **Left / Top** sliders for each pin until it sits on the garment's logo.

## Notes

- The header cart count updates automatically on Dawn-style themes (`#cart-icon-bubble`).
  Other themes receive a `cart:updated` event on `document` and refresh on the next page load.
- Everything is scoped under `.fr-` classes so it won't restyle the rest of your theme.
