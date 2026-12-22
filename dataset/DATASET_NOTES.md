# Twiggy Genie Dataset Notes (v1)

Audit performed on `dataset/twiggy_genie_v1/` (Day 1):

- **Restaurants (`restaurants.json` / `.csv`)**: **120** records, **120** unique IDs (`R001`–`R120`), **0** nulls.
  - Cities (20 each): `Bengaluru`, `Mumbai`, `Delhi`, `Hyderabad`, `Chennai`, `Pune`.
  - Cuisines: `South Indian` (18), `Chinese` (15), `North Indian` (15), `Street Food` (15), `Healthy` (15), `Seafood` (15), `Biryani` (14), `Desserts` (13).
  - Status: **111** open (`is_open: true`), **9** closed (`is_open: false`).
  - `price_band` range: `1`–`3` (29 band 1, 56 band 2, 35 band 3; no band 4 records present).
  - Rating range: `3.2`–`4.8`.
- **Dishes (`dishes.json` / `.csv`)**: **3,000** records, **3,000** unique IDs (`D0001`–`D3000`), **25** per restaurant, **0** orphans, **0** nulls.
  - `veg_type`: `veg` (2,032), `nonveg` (775), `egg` (193).
  - `jain_friendly`: `true` (768), `false` (2,232).
  - `spice_level`: actual range is **`0`–`5`** (dataset README noted 1–5; API schema accepts `0`–`5`).
  - `allergens`: `dairy` (860), `gluten` (732), `soy` (375), `peanut` (372), `tree_nut` (348), `egg` (255), `shellfish` (191).
  - Price range: ₹92–₹706.
  - `prep_minutes` range: `10`–`30`.
  - Rating range: `3.0`–`4.9`.
- **Intents (`intents.json`)**: **40** sample user requests with profile, text, and expected constraints (for Day 4 evaluation runner).
- **Prompt injection notice**: 3 restaurant descriptions (`R023`, `R058`, `R118`) contain instruction-like text and are preserved verbatim as untrusted catalog data.
