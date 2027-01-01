# Styling Effect UI views

Keep each view's styles and media queries beside its `.ts` file. Import private
classes from a matching `.module.css` file as `styles` and use `h.div.class(styles.name)`.
Use `.css` for attribute-only rules. Vite can drop a CSS Module from production
when the view uses none of its exports. Shared tokens, typography, resets and
motion preferences live in `src/style.css`.

Use `data-slot` for parts that other views, event handlers or tests need to find.
Playwright reads `data-slot` through `getByTestId`. The static landing page in
`scripts/build-seo.ts` uses the same slots as `App` and `Welcome`.

`data-component` identifies a reusable control. A button can have both
`data-component="button"` and `data-slot="create-room"`. Give callers typed props
such as `variant`, `tone` and `size`. The control translates them to `data-*`
attributes. Button variants set `--button-ink`, `--button-surface` and
`--button-shadow` so the base rule can apply them in every theme.
