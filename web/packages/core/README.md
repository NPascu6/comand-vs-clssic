# `@atlas/core` — the Atlas UI library

MUI, styled entirely from tokens a designer owns in Figma, with a handful of thin wrappers
that add a vocabulary. An application installs this one package: MUI comes with it, through
`@atlas/core/mui` and `@atlas/core/mui-icons`.

> **Application code carries behaviour; the designer's tokens carry the look.**
> Every visual decision arrives as a prop on a core component, or as a token.

## The contract

| owner | owns | changes it by |
|---|---|---|
| **Designers** | every visual value: palettes, the type ramp, spacing, radii — and each component's own dimensions and colours | publishing Figma variables; the sync opens the pull request |
| **Developers** | behaviour, composition, accessibility, and *which* tokens a component reads | editing this package |
| **Applications** | which tokens they lay over the shipped ones | `tokens` on the provider, or `AtlasTokenScope` |

- **A designer may retune a value, not invent behaviour.** The usage map
  (`src/generated/token-usage.ts`) is generated from a scan of the source, and CI fails when a
  component's token group has no reader.
- **A developer may not invent a value.** No colour, radius, spacing or dimension literal lives
  in `src/**` — every one is a `var(--atlas-…)` custom property or read from the theme.

## How it works

```
Figma Variables  ──►  @atlas/design-tokens  ──►  createAtlasTheme  ──►  <AtlasThemeProvider>
                      theme-inputs.ts,           MUI theme whose       writes the tokens as
                      tokens.css                 styleOverrides are    custom properties on
                                                 var(--atlas-…)        <html>, per mode
```

A designer changes a padding in Figma, the sync regenerates the targets, and every component
restyles — no component edit, no application edit.

## Use it

```tsx
import { AppHeader, AtlasThemeProvider, Brand, Button, Page, Text } from '@atlas/core';

<AtlasThemeProvider>
  <AppHeader end={<Button variant="solid">Invite</Button>}>
    <Brand name="Atlas" />
  </AppHeader>
  <Page title="Overview">
    <Text>Everything on this page is styled by the tokens.</Text>
  </Page>
</AtlasThemeProvider>
```

The provider persists the mode (`light`, `dark`, `contrast`), stamps `data-theme` on `<html>` and
exposes `useAtlasTheme()`. `atlasTheme` is a ready-made default for a host that configures
nothing.

## The inventory

| | |
|---|---|
| **Theme** | `AtlasThemeProvider`, `AtlasTokenScope`, `ThemeSwitcher`, `useAtlasTheme`, `useAtlasTokens`, `createAtlasTheme`, `getAtlasTheme`, `atlasTheme` |
| **Primitives** | `Stack`, `Text`, `Icon` |
| **Layout** | `AppHeader` (+ `MenuButton`), `Brand`, `Page` |
| **Controls** | `Button`, `IconButton` |

Every wrapper's props **extend the MUI props** of what it renders, so anything MUI accepts —
`sx`, `className`, `component`, event handlers — still works. The vocabulary on top:
`Button` `variant` `solid · soft · outline · ghost · link` and `size` `sm · md · lg`; `Text` the
ramp's variants and a `tone`; `Stack` a `gap` on the space scale. Each folder's README says
what its components add.

## Overrides: how an application re-skins

```tsx
// The whole application.
<AtlasThemeProvider tokens={{ components: { button: { radius: 4 } } }}>

// One subtree — where a consumer would otherwise have reached for a stylesheet.
<AtlasTokenScope tokens={{ palettes: { light: { primary: { main: '#7A4E24' } } } }}>
  <Button>Save</Button>
</AtlasTokenScope>

// Any component can read what the theme resolved.
const tokens = useAtlasTokens();
```

`AtlasTokenScope` starts from the tokens its parent resolved, so scopes nest.
`theme/tokenOverrides.test.tsx` proves an override reaches the **emitted CSS**, not merely the
theme object.

## Storybook

`pnpm --filter @atlas/core storybook` — a story per component with its controls, the token
pages (every token, its value and the components that read it), and a playground that restyles
live. The toolbar switches light / dark / high contrast.

## Adding a component token

1. Add it to `src/schema/components.ts` in `@atlas/design-tokens` and to Figma under
   `component/<name>/<property>`; rebuild the tokens.
2. Read it in `theme/build/createAtlasTheme.ts` as `token('component.<name>.<property>')`.
3. `pnpm --filter @atlas/core tokens:usage` to regenerate the usage map.

A component token group with no reader fails CI, on purpose; the usage map shows which
components each token reaches.
