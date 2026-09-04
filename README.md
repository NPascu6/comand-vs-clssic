# Atlas — from Figma to a UI library, through CI

A designer changes a variable in Figma and publishes. A pull request arrives with the diff, the
version it implies and their name on it; CI has already checked it against the theme contract and
WCAG AA. Merge it, and every component in the UI library restyles — no application code changes.

## The loop

```
Figma Variables ──publish──▶ figma-sync ──▶ build-tokens ──▶ pull request ──merge──▶ @atlas/core
                              │ convert        theme, CSS,     authored as the         every consumer
                              │ check          JSON, Figma     designer; body is       restyles
                              │ version        sheets          the release report
                              │ attribute
```

1. **Publish** — the designer edits Figma Variables. A webhook relays `LIBRARY_PUBLISH` to CI.
2. **Sync** — [`figma-sync`](web/packages/figma-sync) converts the export to DTCG and runs five
   rules: the export is well formed, every mode satisfies the theme contract, the committed export
   matches its ledger, the change names its author, and text still clears WCAG AA. Any failure
   stops the run with the reason.
3. **Version** — the bump follows the shape of the change: a removed or retyped token is major, an
   added one minor, a moved value patch. `tokens.lock.json` records it with the designer's name.
4. **Build** — [`design-tokens`](web/packages/design-tokens) regenerates every target from the
   export: the TypeScript theme, CSS custom properties, a JSON bundle, and SVG sheets to import back
   into Figma.
5. **Review** — the pipeline commits as the designer and opens the pull request. Its description is
   the release report: what moved, in which mode, and which components read each token.

## Repository

```
web/
├── packages/
│   ├── design-tokens/   the Figma export (figma/), and the engine turning it into each target
│   ├── figma-sync/      Figma → a reviewed, versioned, attributed release
│   ├── commands/        the rule → validator → handler pattern the sync is written in
│   └── core/            the UI library: MUI's components bound to the tokens
└── apps/
    └── designer-poc/    the proof: a page built with no CSS, and a token studio to edit the export
.github/workflows/figma-sync.yml    the pipeline, on GitHub Actions
.azure-pipelines/figma-sync.yml     the same pipeline, on Azure DevOps
infra/                              Terraform for the Storybook and proof-of-concept static sites
```

## Run it

```bash
cd web && pnpm install
pnpm dev                                   # the proof of concept, and the token studio
pnpm build:storybook                       # every component, every token, interactively

# rehearse the pipeline with a recorded Figma payload — no Figma account needed
node packages/figma-sync/scripts/figma-sync.ts --fixture type-refresh --author-handle mara.ilic
node packages/design-tokens/scripts/build-tokens.ts
```

Tests, from the repository root — what CI runs:

```bash
deno lint && deno test -A                  # the token engine, the sync, the governance gates
pnpm -C web --filter @atlas/core test      # every component, with axe and contrast in every mode
```

## Set up the pipeline

| | GitHub Actions | Azure DevOps |
|---|---|---|
| Definition | `.github/workflows/figma-sync.yml` | `.azure-pipelines/figma-sync.yml` |
| Secrets | `FIGMA_TOKEN`, `FIGMA_FILE_KEY` | variable group `figma` with the same two |
| Trigger | `repository_dispatch` of type `figma-publish`, or run by hand | a service hook, or run by hand |

Both take a `fixture` input that rehearses the whole pipeline against a recorded payload.

**On Figma plans.** The Variables REST API the sync reads is Enterprise-only. On any other plan,
export DTCG with a plugin (Tokens Studio, Design Tokens) into a folder and pass `--export <folder>`,
or edit the export in the token studio, which saves to exactly that shape. The release still goes
through every rule.

## Documentation

- [Design-token governance](docs/design-tokens-governance.md) — who owns what, and how a change is reviewed
- [Architecture](docs/architecture-frontend.md) — the UI library, the tokens, overrides
- [Deployment](docs/deployment.md) — the static sites and their pipelines
- [`web/`](web/README.md) — the packages in detail
