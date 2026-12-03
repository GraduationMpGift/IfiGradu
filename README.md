# Kastoria

A night-time pixel-art map of Kastoria with memory spots to discover and a small music player.

The project lives in [`city/`](city/): see [`city/README.md`](city/README.md) for how to run it, change the
memories and add music. [`DECISIONS.md`](DECISIONS.md) logs the design choices.

Every push to `main` builds `city/` and publishes it on GitHub Pages (`.github/workflows/pages.yml`).

`reference/` holds the map sources used to rebuild the data (`npm run bake`, `npm run terrain`).
Testing
