# Studio design system

Studio uses a neutral silver/graphite workspace with blue interaction accents. Status colors carry meaning; do not use them as decoration.

- `apps/web/app/assets/tokens.css` owns paired light/dark colors, typography, spacing, radii, control sizes and motion. `color-scheme` selects each `light-dark()` pair; avoid duplicating a second dark palette. This requires modern browsers supporting CSS `light-dark()`.
- `apps/web/app/assets/primitives.css` owns shared controls and `.ui-panel` surfaces. `main.css` owns workspace layouts. Scoped component styles should describe layout and genuine component-specific behavior.
- Reuse `components/ui` (Vue/Reka), including Button variants shared by ToolbarButton. Do not install a parallel React/shadcn runtime or implement a fresh button for each page.
- Prefer `--font-sans` for readable UI and `--font-mono` for identifiers. Use `--ink`, `--ink-soft`, `--line`, `--surface` and `--interactive` rather than literal colors. Reuse radius, size and spacing tokens when adding controls.
- Use `.ui-panel` for a layout-only bordered surface; add a Vue component only when shared behavior or an actual props/slots contract is needed.
- Focus uses the single `.focus-ring` rule. Keep disabled, keyboard, light/dark and narrow-screen states usable. Respect reduced motion and avoid decorative rendering work on the workbench.
- Browser toolbar theme colors in `shared/theme.ts` mirror `--paper`; keep these two metadata values synchronized when changing the canvas color.

Existing feature layouts can migrate incrementally. Do not copy their historical one-off styles into new components.
