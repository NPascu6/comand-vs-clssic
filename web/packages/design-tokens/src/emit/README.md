# emit

## Purpose

`ThemeInputs` becomes each target. `typescript.ts` writes the literal the design system imports,
walking the schema so key order is the schema's; `flatten.ts` is the one flattening `css.ts`,
and `json.ts` share, with component colours resolved against each mode's palette —
a stylesheet has no theme to resolve a path against; `cssVariables.ts` is that flattening as custom
properties, and the diff a scope sets on its subtree.

`svg.ts` draws a spec sheet — the header, a titled page with its actions, the type ramp, every
button variant and the palette — for a designer to import into Figma. Each group's `id` becomes a
layer name (`AppHeader`, `Button/solid`, `Swatch/primary.main`), and translucent colours are
written as a hex and a `fill-opacity`, the form Figma's importer honours. SVG cannot measure text,
so a label's width is estimated from its token size.
