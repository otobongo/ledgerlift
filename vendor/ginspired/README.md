# GInspired, vendored copy

Source: https://claude.ai/artifact/YHsVhio1nSetavdUnnjdEY (Otobong's "GInspired Design System" Artifact, files `project/tokens.json` and `project/components/bundle.css`)
Version id: `1795612407-1cb9` (design system 0.1.0)
Copied: 2026-11-29

## Changes to the vendored files

| File | Change | Why |
| --- | --- | --- |
| `bundle.css` | Removed line 1: `@import url("https://fonts.googleapis.com/css2?family=Google+Sans...")` | Hard rule: no network at runtime. The font is self-hosted from npm (`@fontsource-variable/google-sans-flex`, see `src/index.css`). |
| `tokens.json` | none | Reference only. Nothing imports it at runtime. |

Everything else is byte-for-byte the Artifact's content. Project-specific overrides never go into these files: they live in `src/ginspired.custom.css`.

`bundle.css` is imported into the `ginspired` cascade layer by `src/index.css`, so its global `body` rule and its `gi-` component classes sit below Tailwind and the app's own styles.
