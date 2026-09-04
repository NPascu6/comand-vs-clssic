# Atlas web — the UI library and its Figma pipeline

A **pnpm workspace**: the token export a designer owns, the UI library built on it, the sync
that carries a Figma publish into a pull request, and one page that consumes the library the
way a client application would.

```
web/
├── packages/
│   ├── design-tokens/ @atlas/design-tokens — Figma variables → every target (no dependencies)
│   │   ├── figma/          the export: Atlas.{Base,Light,Dark,Contrast}.tokens.json + the ledger — the source of truth
│   │   ├── generated/      tokens.css, tokens.json, figma/atlas-{light,dark}.svg — committed, checked in CI
│   │   └── src/            one folder per stage:
│   │       ├── schema/         every token stated once; types, paths, readers and emit order derive from it
│   │       ├── parse/          DTCG files in, resolved values out (the cascade, the aliases)
│   │       ├── build/          token set → ThemeInputs, and overrides deep-merged onto it
│   │       ├── emit/           ThemeInputs → TypeScript, CSS, JSON, and SVG sheets to import into Figma
│   │       ├── validate/       the WCAG gate a release has to clear
│   │       └── generated/      theme-inputs.ts — what createAtlasTheme reads
│   ├── core/        @atlas/core       — the UI library: MUI styled from the tokens, and thin wrappers over it
│   │   └── src/
│   │       ├── theme/          createAtlasTheme, AtlasThemeProvider, AtlasTokenScope, useAtlasTokens, ThemeSwitcher
│   │       ├── primitives/     Stack, Text, Icon — MUI's, with the space scale and the type ramp
│   │       ├── layout/         AppHeader, Brand, Page — the bar, its app mark, the body
│   │       ├── controls/       Button, IconButton — MUI's, styled by the button tokens through the theme
│   │       ├── system/         the Tone vocabulary
│   │       ├── a11y/           axe and contrast over every component, in every mode
│   │       ├── generated/      token-usage.ts — token path → the components that read it (checked in CI)
│   │       ├── mui.ts, mui-icons.ts   MUI re-exported, so an application installs one package
│   │       └── index.ts        the barrel (stories sit next to each component)
│   ├── figma-sync/  @atlas/figma-sync — Figma Variables → a reviewed, versioned, attributed release
│   │   └── src/            figma/ (their payload, converted and hashed) · release/ (diff, ledger,
│   │                       report) · command/ (the command, its rules, its handler)
│   └── commands/    @atlas/commands   — the rule → validator → handler pattern the sync is written in
└── apps/
    └── designer-poc/ @atlas/designer-poc — one page with no CSS of its own, and the token studio
```

## What it shows

**The designer owns every value.** Tokens come in two classes: *global* (colour, spacing,
radius, typography — reusable everywhere) and *component* (`button.paddingInlineMd`,
`header.height` — one component's own configuration), so a designer moves a button's padding
from 16 to 20 without a developer touching `Button.tsx`. `@atlas/design-tokens` turns the
Figma export into the typed inputs `createAtlasTheme` reads, a stylesheet of custom
properties, a JSON bundle and SVG sheets for Figma — at build time, pure TypeScript. CI refuses
a stale target and a component token group nothing reads. Who owns what, and what a token pull
request carries: [docs/design-tokens-governance.md](../docs/design-tokens-governance.md).

**The library does as little as it can.** The theme styles MUI's own components with
`var(--atlas-…)` custom properties; the wrappers extend MUI's props and add a small vocabulary
(`variant`, `tone`, `gap`, `size`). The proof-of-concept page draws with them and styles
nothing itself (the token studio beside it is a dev tool, and sizes its inputs with `sx`):

```bash
git grep -nE "sx=|style=|\.css'" -- web/apps/designer-poc/src/App.tsx   # prints nothing
```

**An application re-skins with tokens, never with CSS.** Three modes — light, dark and high
contrast — from one export. Any token can be laid over: `tokens` on `AtlasThemeProvider` for
the whole application, `AtlasTokenScope` for one subtree, and the two compose. The tests in
`theme/tokenOverrides.test.tsx` check the emitted CSS, not the theme object.

**A publish in Figma becomes a pull request.** `@atlas/figma-sync` reads the Variables API (or
a DTCG export from a plugin or the token studio), checks the export against the schema and
WCAG AA, versions it by the shape of the change, records it in the ledger with the designer as
author, and writes the pull request's description. The pipelines around it are
`.github/workflows/figma-sync.yml` and `.azure-pipelines/figma-sync.yml`.

## Code design rules (every `.ts` / `.tsx` under `web/`)

- **Comments only for why.** A comment survives where a reader would otherwise get the
  behaviour wrong. Documentation lives in the READMEs and in Storybook.
- **Functional.** Pure functions and function components, no classes, `const` over `let`, side
  effects at the edges.
- **Small files**, split by responsibility into siblings named for what they are; **no util
  modules** — a function lives with the concept that owns it.
- **Strict types.** A union over `string`, a typed record over an index signature, no `any`,
  `unknown` only where data crosses a boundary.

## Run it

```bash
# from web/
pnpm install
pnpm dev                                   # the proof of concept and the token studio, http://localhost:5175
pnpm build                                 # production build (apps/designer-poc/dist)
pnpm build:packages                        # tsc every package to its own dist/ (ESM + .d.ts) — what gets published
pnpm build:storybook                       # static Storybook → packages/core/storybook-static
pnpm typecheck                             # tsc --noEmit across every package
pnpm test                                  # the component suite, with axe and contrast
pnpm --filter @atlas/core storybook        # the library on http://localhost:6006 — toolbar: light / dark / high contrast
pnpm --filter @atlas/design-tokens build   # figma/*.tokens.json → every generated target
pnpm --filter @atlas/design-tokens check   # exit 1 if a generated target is stale (what CI asserts)
pnpm --filter @atlas/core tokens:usage     # rescan core for token reads → packages/core/src/generated/token-usage.ts
pnpm --filter @atlas/core tokens:usage:check

# from the repository root — config in deno.jsonc
deno lint && deno test -A                  # the token engine, the sync, the governance gates
```

In development the packages stay source-linked (`main` → `src/index.ts`); `publishConfig`
points the published artefact at `dist/`. How the pipelines build, deploy and publish:
[docs/deployment.md](../docs/deployment.md).
