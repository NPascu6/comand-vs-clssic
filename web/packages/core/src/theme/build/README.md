# theme/build

## Purpose

The tokens bound to a MUI theme. `createAtlasTheme` maps them onto MUI's palette, type ramp and
radius, and styles MUI's `Button`, `IconButton`, `SvgIcon`, `AppBar` and `Toolbar` through
`components.styleOverrides`. Every value there is a `var(--atlas-…)` custom property rather than a
number, so a token scope that rewrites the properties on a subtree restyles it without a new theme.
