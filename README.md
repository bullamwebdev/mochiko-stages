# Mochiko — evolution stages

A standalone, live 3D viewer for **Mochiko**, the companion in [BingeBudget](https://bingebudget.vercel.app).

She starts as an egg and unlocks a new part of herself at every stage as you stay under budget:

| Stage | XP | Unlocks |
|-------|----|---------|
| Egg | 0 | The beginning |
| Hatchling | 50 | First crack |
| Critter | 150 | Her face |
| Companion | 350 | Limbs |
| Evolved | 700 | Fully grown |

Each card is the real, draggable Three.js companion — the same engine that runs in the app.

**Live:** https://bullamwebdev.github.io/mochiko-stages/

## Files
- `index.html` — the stages gallery
- `stage-view.html` — per-stage viewer (loaded in each card's iframe via `?s=0..4`)
- `mochiko3d.js` — the 3D companion module
- `vendor/three.module.min.js` — vendored Three.js r160 (no CDN)
