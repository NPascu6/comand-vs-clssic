# Azure DevOps pipelines

The Azure DevOps side of the repository: the Figma sync that turns a designer's publish into a
pull request, the gate that pull request has to pass, a deploy pipeline per static site and
the package publish. Each deploy pipeline owns exactly one Terraform stack
(`infra/stacks/<stack>`) and applies it before it deploys, so a site's infrastructure and its
build ship together. `.github/workflows/` holds the GitHub equivalents of the sync and the lint
gate.

How a token change is reviewed: [docs/design-tokens-governance.md](../docs/design-tokens-governance.md).

## Pipelines

| Pipeline | Runs on | Stack | What it does |
| --- | --- | --- | --- |
| `figma-sync.yml` | by hand, or a service hook relaying Figma's publish | — | The sync (`web/packages/figma-sync`) converts the export, checks it and versions it; on a change it regenerates the targets, commits on `figma/tokens-<version>` as the designer and opens the pull request, whose description is the release report. Publishes the decision trace as `figma-sync`. `fixture` rehearses with a recorded payload. |
| `/azure-pipelines.yml` | pull requests, pushes to `main` | — | The gate. **Web**: the package builds, `typecheck`, the proof-of-concept build → artefact `web-app`. **Design tokens** (`templates/validate-tokens.yml`): targets and token-usage map current, `deno lint` + `deno test -A`, the component tests, the token diff as `token-diff`, Storybook → artefact `storybook`. **Lint**: `deno lint` + `deno test -A`. **Infra**: `terraform fmt -check` + `validate` for the three stacks. Nothing deploys. |
| `deploy-web-app.yml` | `main`; paths `web/apps/designer-poc`, `web/packages`, `web/build`, `infra/stacks/web-app`, `infra/modules`, `infra/env` | `web-app` | Builds the proof of concept → artefact `web-app`. Per environment: apply the stack, deploy the artefact to Static Web App **app** with the token the stack outputs (`api_key`). Dev, then prod. |
| `deploy-storybook.yml` | `main`; paths `web/packages/core`, `web/packages/design-tokens`, `infra/stacks/storybook`, `infra/modules`, `infra/env` | `storybook` | The design-token job as its build → artefact `storybook`, so what ships is the Storybook that was reviewed. Per environment: apply the stack, deploy to Static Web App **storybook**. Dev, then prod. |
| `publish-packages.yml` | `main` and `v*` tags; paths `web/packages` | — | Stamps one version on every workspace package, builds them and `pnpm publish -r` to the npm feed. |
| `infra.yml` | pull requests: `infra/**`; `main`: `infra/stacks/foundation`, `infra/modules`, `infra/env` | `foundation` | Pull request: plan `foundation`, `web-app` and `storybook` against dev. `main`: apply dev → plan prod → apply prod. |

Every pipeline also triggers on its own YAML and on the templates it uses, so a pipeline fix
ships with the next run. Path triggers keep the sites independent: a change under
`web/apps/designer-poc/` deploys the proof of concept alone, one under `web/packages/core/` or
`web/packages/design-tokens/` redeploys both. Prod stages always follow a successful dev stage
of the same run — the same artefact — and wait for the `atlas-prod` approval.

### The sync, step by step

1. `node scripts/figma-sync.ts` in `web/packages/figma-sync` — from Figma with `FIGMA_TOKEN`
   and `FIGMA_FILE_KEY`, or from `--fixture`. It writes the changed token files, the ledger
   and `.sync/` (`sync.json`, `pull-request.md`, a preview), and sets the step's output
   variables (`changed`, `version`, `bump`, `branch`, `author`, `authorEmail`).
2. When `sync.changed` is `true`: `node scripts/build-tokens.ts` regenerates the theme inputs,
   the stylesheet, the JSON bundle and the Figma sheets.
3. Commit `web/packages/design-tokens` with the designer as author and the pipeline as
   committer, force-push `figma/tokens-<version>` — the branch belongs to the sync, so a second
   publish before the merge rebuilds it — and `az repos pr create` against the branch the run
   was queued on.

No change means no branch and no pull request; a rejected export fails the run, and its
reasons are in the `figma-sync` artefact.

### Versions of the packages

| Build | Version | npm dist-tag | Feed from |
| --- | --- | --- | --- |
| push to `main` | `0.1.0-ci.<Build.BuildId>` | `ci` | variable group `atlas-dev` |
| tag `vX.Y.Z` | `X.Y.Z` | `latest` | variable group `atlas-prod` |

Every workspace package gets the same version in one run, so `workspace:*` resolves to it in
the published manifests. Point both groups at one feed if you only have one.

## Templates (`templates/`)

| Template | Steps |
| --- | --- |
| `setup-pnpm.yml` | Node 24.x, pnpm 11, a cached store, `pnpm install --frozen-lockfile` in `web/`. |
| `setup-deno.yml` | Deno `v1.46.3` on `PATH`. |
| `validate-tokens.yml` | The design-token job: the checks above, the token diff and the Storybook artefact. Used by the gate and as `deploy-storybook`'s build. |
| `terraform.yml` | Parameters `stack` (`foundation` \| `web-app` \| `storybook`), `env`, `action` (`validate` \| `plan` \| `apply` \| `output`), `stateName`, `vars` and `outputs` (`{ name, variable, secret }`). Works in `infra/stacks/<stack>` with `-var-file ../../env/<env>.tfvars` and state key `<env>/<stateName or stack>.tfstate`; `plan` / `apply` / `output` run inside `AzureCLI@2` on `atlas-azure` and copy the requested outputs into job variables. |
| `deploy-static-web-app.yml` | Download an artefact and deploy it with `AzureStaticWebApp@0`, `skip_app_build`, the deployment token passed in. |

## One-time setup in Azure DevOps

### Service connection `atlas-azure`

An **Azure Resource Manager** service connection (workload identity federation recommended; a
client secret works too). Its identity needs `Contributor` on the subscription and `Storage
Blob Data Contributor` on the Terraform state storage account.

### Environments `atlas-dev` and `atlas-prod`

Under Pipelines → Environments. On **atlas-prod** add an *Approvals* check: `Deploy_Prod` in
both deploy pipelines and `Apply_Prod` in `infra.yml` wait there.

### Variable groups

| Group | Variable | Used by |
| --- | --- | --- |
| `figma` | `FIGMA_TOKEN` (secret) — a Figma token with `file_variables:read`; the Variables API is Enterprise-only | figma-sync |
| `figma` | `FIGMA_FILE_KEY` — the design system file | figma-sync |
| `atlas-dev`, `atlas-prod` | `NPM_FEED_URL` — `https://pkgs.dev.azure.com/<org>/<project>/_packaging/<feed>/npm/registry/` | publish-packages |
| `atlas-dev`, `atlas-prod` | `TF_STATE_RESOURCE_GROUP`, `TF_STATE_STORAGE_ACCOUNT`, `TF_STATE_CONTAINER` — the Terraform state (`infra/README.md`) | every stack apply |

Resource names are not variables — every pipeline derives them from the naming convention —
and the Static Web App deployment tokens come out of the stacks at run time, so there are no
other secrets to copy.

### Repository permissions for the sync

The project's build service identity (`<project> Build Service (<org>)`) needs **Contribute**,
**Create branch** and **Contribute to pull requests** on the repository. For the gate to run
on the sync's pull requests, add a *Build validation* branch policy on `main` for
`azure-pipelines.yml`.

### Feeds

An Azure Artifacts npm feed in the same organisation, with the build service identity as
**Contributor**. `npmAuthenticate@0` signs in with the pipeline's own token.

### Registering the pipelines

Pipelines → New pipeline → *Existing Azure Pipelines YAML file*, once per file: the gate,
`figma-sync`, `infra`, `publish-packages` and the two deploys. To run the sync on every publish,
point a Figma `LIBRARY_PUBLISH` webhook at a service hook or relay that queues `figma-sync`
with `authorHandle` and `label`.

## Run locally what CI runs

```bash
# web (from web/)
pnpm install --frozen-lockfile
pnpm --filter @atlas/design-tokens check && pnpm --filter @atlas/core tokens:usage:check
pnpm build:packages && pnpm typecheck && pnpm test
pnpm --filter @atlas/designer-poc build && pnpm build:storybook

# lint + the Deno suites (from the repository root)
deno lint && deno test -A

# the sync, rehearsed (from web/packages/figma-sync)
node scripts/figma-sync.ts --fixture type-refresh --author-handle mara.ilic

# infra (from the repository root)
terraform -chdir=infra fmt -check -recursive
for stack in foundation web-app storybook; do
  terraform -chdir=infra/stacks/$stack init -backend=false && terraform -chdir=infra/stacks/$stack validate
done
```
