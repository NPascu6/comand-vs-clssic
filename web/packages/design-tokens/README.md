# `@atlas/design-tokens` — Figma variables → every target

The palettes, fonts, radii, type ramp, spacing, a semantic vocabulary **and every component's
own visual configuration** are **owned in Figma**. This package turns the Figma Variables
export (W3C Design Tokens JSON) into the typed inputs `createAtlasTheme` reads — and into the
targets anything that is not React reads, so every consumer gets the same values.

```
figma/*.tokens.json  ──►  pnpm --filter @atlas/design-tokens build  ──►  the targets  ──►  every consumer
      (design)                     (transform, no deps)                  (committed)
```

No runtime dependency: the transform is pure TypeScript, the build runs on Node (≥ 23.6, which
executes `.ts` directly), and CI checks the committed output against the export.

## The targets

| target | file | who reads it |
|---|---|---|
| MUI theme inputs | `src/generated/theme-inputs.ts` | `@atlas/core` — `createAtlasTheme` |
| CSS custom properties | `generated/tokens.css` | any stylesheet, keyed on `[data-theme]` |
| Flat JSON bundle | `generated/tokens.json` | anything else — a native app, a report, an email |
| Figma sheets | `generated/figma/atlas-{light,dark}.svg` | a designer, imported into Figma with named layers |

## Layout

```
figma/
  Atlas.Base.tokens.json      what every mode shares: global tokens, component tokens, semantic aliases
  Atlas.{Light,Dark,Contrast}.tokens.json   each mode's palette and its series
  authors.json                the designers a release may be attributed to
  tokens.lock.json            the ledger: version, digest, and every release (see @atlas/figma-sync)

src/
  schema/      every token stated once — types, paths, readers and emit order derive from it
  parse/       DTCG files in, resolved values out: the cascade, alias chains, normalisation
  build/       token set → ThemeInputs; applyOverrides
  emit/        ThemeInputs → TypeScript, CSS, JSON, SVG
  validate/    WCAG contrast over the pairs the theme promises
  toolkit.ts   the entry point the build and the sync use — everything except generated output
```

Each folder's README says what it does.

## The cascade

Looking a token up for mode `M` walks two levels, most specific first — `Atlas.M → Atlas.Base` —
and follows alias chains, refusing cycles. The file name's second segment is the mode. A
semantic alias lives in `Base` **once** and resolves per mode, because it names a palette path
rather than a colour.

| level | holds | example |
|---|---|---|
| `Atlas.M` | that mode's palette and its series | `Atlas.Dark` → `color.primary.main` `#9DBDF5` |
| `Atlas.Base` | the shape tokens, the component tokens and the semantic aliases | `space.md` `16px` |

## The token groups

| group | where | paths |
|---|---|---|
| palette | each mode | `color.{primary.{main,light,soft,contrastText}, secondary, success, warning, error, info}.main`, `color.text.*`, `color.divider`, `color.background.*`, `border.*`, `focus.*`, optional `button.contained.*` |
| shape | Base | `font.*`, `radius.{control,surface}`, `opacity.{soft,disabled}`, `space.{xs…xl}`, `layout.{contentPadding,contentGap}` |
| type ramp | Base | `typography.{title,heading,subheading,body,bodySmall,caption}.{size,weight,lineHeight}`, `button.weight`, `overline.*` |
| components | Base | `component.button.*`, `component.icon.*`, `component.header.*` |
| semantic | Base, aliased per mode | `status.*`, `performance.*`, `exposure.*`, `assetClass.*`, `region.*`, `series.1–8` |

## Colour tokens are references, not copies

```json
"component": { "button": { "solidBackground": { "$type": "color", "$value": "{color.primary.main}" } } }
```

emits `components: { button: { solidBackground: 'primary.main', … } }` — the **palette path**,
not a hex. This is the one alias the transform deliberately leaves unresolved: there is one
`components` object but three palettes, and a hex resolved here would be right in one mode and
wrong in the others. The CSS, JSON and SVG targets have no theme to resolve against, so
`emit/flatten.ts` resolves the path once per mode for them — which is how core's
`var(--atlas-component-button-solid-background)` changes with the mode.

The path is checked against the palette's grammar, so an alias into a colour the palette does
not have (`{color.primary.dark}`) fails the build with the token's name instead of reaching a
component as an invalid colour.

## Commands

```bash
pnpm --filter @atlas/design-tokens build   # figma/*.tokens.json → every target, then tsc → dist/
pnpm --filter @atlas/design-tokens check   # exit 1 if any committed target is stale (what CI asserts)
deno test -A                               # from the repo root: the export ⇔ generated check + unit tests
```

## Changing the design

1. In Figma, edit the variables and publish — the Figma sync pipeline does the rest and opens
   a pull request. Locally: `node web/packages/figma-sync/scripts/figma-sync.ts --author-handle
   <handle>` (or `--fixture <name>`, or `--export <dir>` for a plugin's DTCG files), then
   `pnpm --filter @atlas/design-tokens build`.
2. Commit the export **and** the generated targets together; CI refuses a mismatch.

**Adding a token** is one line in `src/schema/` and the same variable in Figma. For a component
token, add it to the component's group in `src/schema/components.ts` (`'number'`,
`'fontWeight'`, or `'colorToken'` for a palette path), add
`component.<group>.<property>` to `figma/Atlas.Base.tokens.json`, rebuild, have the component
read it through `createAtlasTheme`, and run `pnpm --filter @atlas/core tokens:usage`. A
component token group nothing reads **fails CI**: designers retune components, they do not
invent them.

Who owns what, and what a token pull request must carry:
[docs/design-tokens-governance.md](../../../docs/design-tokens-governance.md).
