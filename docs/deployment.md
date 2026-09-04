# Atlas deployment

> Azure DevOps pipelines + Terraform: two Static Web Apps, an npm feed, and the Figma sync
> that feeds them. This is the guide; the pipelines are documented step by step in
> [`.azure-pipelines/README.md`](../.azure-pipelines/README.md) and the Terraform in
> [`infra/README.md`](../infra/README.md).

## 1. What gets deployed

| Unit | Sources | Build | Artefact | Runs as | Terraform stack |
|---|---|---|---|---|---|
| proof of concept | `web/apps/designer-poc` | `pnpm --filter @atlas/designer-poc build` (Vite) | `web/apps/designer-poc/dist/` | Static Web App `<prefix>-<env>-app` | `infra/stacks/web-app` |
| Storybook | `web/packages/core` | `pnpm build:storybook` | `web/packages/core/storybook-static/` | Static Web App `<prefix>-<env>-storybook` | `infra/stacks/storybook` |
| npm packages | `web/packages/*` | `pnpm build:packages` (`tsc -p tsconfig.build.json` per package) | `dist/` per package (ESM + `.d.ts`) | Azure Artifacts npm feed | — |
| foundation | `infra/stacks/foundation` | `terraform plan` / `apply` | the resource group | one per environment | `infra/stacks/foundation` |

And one thing that deploys nothing but starts everything: the **Figma sync**
(`figma-sync.yml`, on GitHub `.github/workflows/figma-sync.yml`), which turns a designer's
publish into a pull request. Merging that pull request is what ships a token change — the
path triggers below take it from there.

- **Both sites are static and environment-free.** There is no runtime configuration: the
  tokens are compiled in, so the same `dist/` goes to dev and then to prod.
- **The npm packages stay source-linked in development** (`main` → `./src/index.ts`,
  `workspace:*` between them). `publishConfig` in each `package.json` repoints `main`,
  `types` and `exports` at `dist/` for the published copy, and `files: ["dist"]` keeps the
  sources out of the tarball. `@atlas/designer-poc` is `private` and never published.

## 2. Pipelines

| Pipeline | Runs on | Does |
|---|---|---|
| `figma-sync.yml` | by hand or a Figma publish | sync → regenerate targets → branch `figma/tokens-<version>` → pull request |
| `azure-pipelines.yml` | pull requests + `main` | the gate: builds, typecheck, token checks, Deno and component tests, Terraform validate; deploys nothing |
| `deploy-web-app.yml` | `main`, web paths | build → dev → approval → prod, applying the `web-app` stack first |
| `deploy-storybook.yml` | `main`, core / design-tokens paths | the design-token job as its build → dev → approval → prod |
| `publish-packages.yml` | `main`, `v*` tags | `0.1.0-ci.<build>` on `main`, `X.Y.Z` on a tag |
| `infra.yml` | `infra/**` | plan on pull requests; `foundation` apply dev → prod |

So a merged token pull request touches `web/packages/design-tokens/` and redeploys both sites
and publishes the packages; a change to the proof of concept alone redeploys only it.

## 3. Environments and approvals

Two Azure DevOps environments, **`atlas-dev`** and **`atlas-prod`**; `atlas-prod` carries an
*Approvals* check. A run deploys to dev, and only a successful dev stage of the **same run**
continues to prod — the same artefact, the same stack code with `prod.tfvars`.

| Pipeline | Waits on `atlas-prod` | Look at, before approving |
|---|---|---|
| deploy-web-app, deploy-storybook | `Deploy_Prod` | the site on dev |
| infra | `Apply_Prod` | the `Plan_Prod` stage log |

`publish-packages.yml` has no gate: a `v*` tag is the release decision.

## 4. First bring-up

1. Bootstrap the Terraform state storage once per subscription and fill in the variable
   groups (`infra/README.md`, `.azure-pipelines/README.md`).
2. Create the service connection `atlas-azure`, the environments, and register the pipelines.
3. Run `infra.yml` — the resource group.
4. Run `deploy-web-app.yml` and `deploy-storybook.yml`, in either order. Each applies its
   stack, then deploys with the token that stack outputs.
5. For the sync: the `figma` variable group (or the GitHub secrets) and the repository
   permissions in `.azure-pipelines/README.md`. Rehearse it with `fixture: type-refresh`
   before pointing a Figma webhook at it.

## 5. Local equivalents

```bash
# the static builds and the packages (from web/)
pnpm build:packages
pnpm --filter @atlas/designer-poc build && pnpm preview   # http://localhost:4175
pnpm build:storybook
pnpm --filter @atlas/core pack --pack-destination ../out   # publishConfig applied: main / types / exports → dist/

# the gate (from the repository root)
deno lint && deno test -A
pnpm -C web --filter @atlas/core test

# the sync, rehearsed — rewrites figma/ and the ledger; `git restore web/packages/design-tokens` undoes it
node web/packages/figma-sync/scripts/figma-sync.ts --fixture type-refresh --author-handle mara.ilic
node web/packages/design-tokens/scripts/build-tokens.ts

# infra — no Azure access needed
terraform -chdir=infra fmt -check -recursive
for stack in foundation web-app storybook; do
  terraform -chdir=infra/stacks/$stack init -backend=false && terraform -chdir=infra/stacks/$stack validate
done
```

## 6. Runbook

### Ship a token change

A designer publishes in Figma (or saves from the token studio and runs the sync with
`--export`). The sync opens `figma/tokens-<version>` with the designer as author; the gate
runs; a reviewer reads the release report in the description and the Storybook artefact, and
merges. The deploys follow on their own. To undo a release, publish the previous values from
Figma: the sync versions the undo forward like any other change, so the ledger never reuses a
version.

### Ship or roll back a site

A merge to `main` under the site's paths builds, applies its stack (a no-op once the site
exists), deploys to dev, waits for the approval and deploys to prod. A rollback is an earlier
run of the same pipeline: re-run its deploy stage and the artefact built from that commit goes
back up.

### Rotate a Static Web App deployment token

1. Reset it: portal → the Static Web App → *Manage deployment token* → *Reset token*, or
   `az staticwebapp secrets reset-api-key --name atlas-<env>-app --resource-group atlas-<env>-rg`
   (`atlas-<env>-storybook` for the other site). The old token stops working at once.
2. Re-run the site's deploy stage. It re-applies the stack, which refreshes `api_key` from the
   resource, and deploys with the new value. Nothing to paste anywhere.
