# Atlas — architecture

> A small UI library whose every visual value is owned in Figma, and the pipeline that
> carries a designer's change from Figma into it as a pull request.

## 1. Context

A company-wide design system starts small and grows one component at a time. What has to
be right from the first component is the channel: a designer changes a value in Figma, and
every application that uses the library picks it up — without a developer translating a
redline into CSS, and without a stylesheet in any application to drift from it.

## 2. The shape — a pnpm monorepo (`web/`)

```
web/
  packages/
    design-tokens/  Figma variables (figma/*.tokens.json, one file per mode) → the generated
                    targets: typed theme inputs, CSS custom properties, a JSON bundle, SVG sheets
    core/           the UI library: the theme, MUI's components styled from the tokens,
                    and a handful of thin wrappers — Storybook is its shopfront
    figma-sync/     Figma Variables → a reviewed, versioned, attributed token release
    commands/       the rule → validator → handler pattern the sync is written in
  apps/
    designer-poc/   one page built with no CSS of its own, and the token studio
```

Tooling: Vite, React 18, TypeScript (strict), MUI with Emotion, pnpm workspaces; Deno runs
lint and the pure-TypeScript tests in CI.

## 3. Tokens — one export, every target

The schema (`design-tokens/src/schema/`) declares every token once, as data; the types, the
path table, the reader and the emit order are all derived from it, so adding a token is one
line in one place.

- *Global tokens* — colour, `space` (xs…xl), `radius`, `opacity`, `border`, the type ramp,
  page `layout` — are reusable everywhere.
- *Component tokens* under `component.<name>.<property>` are one component's own visual
  configuration (`button`, `icon`, `header`). A value only one component uses does not
  belong in the global scale, and a value three components share does not belong to one.
- A *semantic vocabulary* aliases the palette under the names the domain uses, authored
  once and resolved per mode.

Figma exports one file per mode; a lookup cascades `Atlas.<Mode> → Atlas.Base` and follows
alias chains. A component **colour** token is the one alias left unresolved in the theme
inputs — it stays a palette path (`solidBackground: 'primary.main'`), because there is one
`components` object but three palettes; the CSS and JSON targets, which have no theme at
render time, carry it resolved per mode.

One build (`scripts/build-tokens.ts`) writes every target from that export, so no consumer
can drift from another, and CI refuses a stale one:

| target | read by |
|---|---|
| `src/generated/theme-inputs.ts` | `createAtlasTheme` — the MUI theme |
| `generated/tokens.css` | any page: one custom property per token, per `data-theme` |
| `generated/tokens.json` | anything that is not React |
| `generated/figma/atlas-{light,dark}.svg` | a designer, imported back into Figma |

## 4. `core` — MUI, styled by the designer

`@atlas/core` does as little as it can. The theme's `components.styleOverrides` style MUI's
own `Button`, `IconButton`, `SvgIcon`, `AppBar` and `Toolbar`, and every value in them is a
`var(--atlas-…)` custom property rather than a number. `AtlasThemeProvider` writes the tokens
as those properties on `<html>` and stamps `data-theme`, so one mode switch or one token
override restyles everything with no re-render of the components.

The wrappers are thin and add a vocabulary, not a new API: each one's props **extend the MUI
props** of what it renders, so everything MUI accepts still works.

| component | renders | adds |
|---|---|---|
| `Button` | `Button` | `variant`: `solid · soft · outline · ghost · link`, `size`: `sm · md · lg` |
| `IconButton` | `IconButton` | an `icon`, a required `aria-label`, the Button's `size` |
| `Text` | `Typography` | the ramp's seven variants, a `tone`, `truncate` |
| `Stack` | `Stack` | `gap` on the space scale, `align`, `justify`, `wrap`, `grow` |
| `Icon` | `Box` as `span` | a size from the icon tokens, for any SVG |
| `Brand` | `Stack` | a `logo`, a `name` and a `subtitle` |
| `Page` | `Box` | the layout tokens' inset and rhythm; `title`, `description`, `start`, `actions` |
| `AppHeader` | `AppBar` + `Toolbar` | `start` / `end` adornments, a menu button, `size`, `surface`, `bordered` |

Anything the library does not wrap yet comes from `@atlas/core/mui` and
`@atlas/core/mui-icons`, which re-export MUI — so an application installs one package, and
there is one copy of MUI and one Emotion cache.

## 5. Overrides — how an application re-skins without CSS

| level | reaches | for |
|---|---|---|
| `tokens` on `AtlasThemeProvider` | the whole application | a host that wants its own brand |
| `<AtlasTokenScope tokens={…}>` | one subtree | what would otherwise be a one-off stylesheet |
| `useAtlasTokens()` | any component | reading what the theme actually resolved |

A scope starts from the tokens its parent resolved, so scopes nest. The tests read the
**emitted CSS** rather than the theme object, because an override that reaches the theme
and not the screen is not an override.

## 6. Governance

A token change arrives as a pull request with a semver bump, a ledger entry and the
designer as its author; CI checks contrast in every mode, that every component's tokens have
a reader, that every story's tokens exist and that the generated targets are current.
Who may change what: [design-tokens-governance.md](design-tokens-governance.md).

## 7. Trade-offs

- **MUI underneath** → a mature, accessible kit and nothing to reinvent; the price is that
  the tokens style MUI's structure, so a component MUI does not have is ours to build.
- **The theme is the only styling channel** → three modes for free, but a component that
  hard-codes a colour breaks high contrast; the contrast and axe gates fail on it.
- **A deliberately small component set** → the library grows by what applications actually
  need, and every component's tokens have a reader. Two applications may build a similar thing twice
  before it earns a place in core.
- **Figma's Variables API is Enterprise-only** → the sync also takes a DTCG export from a
  plugin or the token studio (`--export`), so the pipeline works on any plan.

## 8. Run it

```bash
cd web && pnpm install
pnpm dev                                     # the proof of concept and the token studio on :5175
pnpm --filter @atlas/core storybook          # the library on :6006 — toolbar: light / dark / high contrast
pnpm --filter @atlas/design-tokens build     # figma/*.tokens.json → the generated targets
pnpm --filter @atlas/design-tokens check     # exit 1 if a target is stale (what CI asserts)

# tests — what CI runs, from the repository root
deno lint && deno test -A
pnpm -C web --filter @atlas/core test
```

## 9. Deployment

Two static sites and a set of packages. The proof of concept and Storybook each go to their
own Azure Static Web App, each its own Terraform stack with its own state; the packages build
to `dist/` and publish to an npm feed. See [deployment.md](deployment.md).
