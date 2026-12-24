# PaintPro mobile — Phase 4 notes

## What was built (Texture studio skipped)

- **Shade book** (`More → Shade book`): the web's 10,504-shade catalogue (`src/shared/data/brand-colours.json`, copied unchanged) bundled in the app, so it works offline. Search by name, code or `#hex`; brand and family filters; closest match in the other brands (ΔE). Shades saved per site live on the phone only (`features/shades/savedShades.ts`).
- **Colour visualiser** (`More → Colour visualiser`): native Skia port of the web's recolour engine (`RECOLOUR_SKSL` in `features/visualiser/logic.ts` = `paintLayerInto`) on the five bundled sample rooms. Wall reference shades and the tap grid are precomputed by `scripts/room_refs.py`; rerun it if rooms change. Hold the photo to compare with the original. Share a JPEG, or save it to a site's photos (needs migrations 2 and 3).
- **Reports** (contractor): FY chart of wages and advances paid by month; Painter weekly report, Painter balances, Site profit, Material overrun (the web's `materialAlertUtils`, copied), Payment modes and Casual work. Each one shares as a PDF or CSV.
- **AI measure from photo** (Estimate tab): calls the Edge Function in `supabase/functions/ai-estimate-measurements` (ported from web `server.ts`). It is **not deployed**. To turn it on:
  ```
  supabase secrets set GEMINI_API_KEY=...
  supabase functions deploy ai-estimate-measurements
  ```
  Until then the app says AI measuring isn't set up. Unlike the web route, it never returns made-up "fallback" sizes.
- **Colour ideas** (`More → Colour ideas`): a room photo in, ranked colour schemes out, worked out on the phone. No AI service, key or internet, and the photo is not uploaded. `features/shades/photoLook.ts` decodes a 96 px copy with Skia, `colourEngine.ts` reads its light and main colours and scores schemes by rules, and `colourIdeas.ts` matches them to real shades. It is rules, not a trained model: it sees colours, not objects. Still to come: the web screen, opening a scheme in the visualiser, and recording which schemes people keep (needed to train a model).
