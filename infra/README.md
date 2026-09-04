# Atlas infrastructure

Terraform for the Azure resources behind the two static sites — the proof of concept and
Storybook. **One stack per deployable unit**, each with its own state and its own
plan/apply inside that unit's deploy pipeline. Nothing here builds or deploys application
code; that is the job of the pipelines under `.azure-pipelines/`.

## Why one stack per unit

Each site has to be deployed and rolled back on its own. In one root module every apply
would plan the whole environment, a broken change in one unit would block the other, and
every pipeline would queue on the same state lock. So:

- each unit owns a stack under `stacks/<unit>` with its own state blob
  (`<env>/<unit>.tfstate`), applied only by that unit's pipeline;
- stacks share nothing but a naming convention (`modules/naming`) and the per-environment
  values in `env/<env>.tfvars`;
- what a stack needs from another it reads **by name** through data sources, never through
  remote state;
- `foundation` holds what is shared by definition — the resource group — and changes rarely.

```
infra/
├── env/
│   ├── dev.tfvars            shared values for dev  (every stack loads this file)
│   └── prod.tfvars           shared values for prod
├── modules/
│   ├── naming/               the names every stack agrees on (no resources)
│   ├── resource-group/
│   └── static-web-app/       one Azure Static Web App
└── stacks/
    ├── foundation/           the resource group
    ├── web-app/              Static Web App "app"
    └── storybook/            Static Web App "storybook"
```

Every stack has the same files: `backend.tf` (empty `backend "azurerm" {}`, settings via
`-backend-config`), `versions.tf` (terraform >= 1.9, azurerm ~> 4.0), `providers.tf`,
`variables.tf`, `main.tf`, `outputs.tf` and a committed `.terraform.lock.hcl`.

## Stacks

| Stack | Creates | Reads from foundation (by name) | Applied by | State key | Outputs |
|---|---|---|---|---|---|
| `foundation` | `<prefix>-<env>-rg` | nothing | `.azure-pipelines/infra.yml` | `<env>/foundation.tfstate` | `resource_group_name`, `location` |
| `web-app` | Static Web App `<prefix>-<env>-app` | resource group | `.azure-pipelines/deploy-web-app.yml` | `<env>/web-app.tfstate` | `hostname`, `url`, `api_key` (sensitive) |
| `storybook` | Static Web App `<prefix>-<env>-storybook` | resource group | `.azure-pipelines/deploy-storybook.yml` | `<env>/storybook.tfstate` | `hostname`, `url`, `api_key` (sensitive) |

`api_key` is the Static Web App's deployment token. The npm packages have no stack: their
feed lives in Azure DevOps, not in the subscription. The foundation outputs are for people;
the pipelines derive every name from the convention instead, and no stack reads another
stack's outputs.

## Naming and variables

`modules/naming` turns `prefix` + `env` into `<prefix>-<env>-<unit>` — `atlas-dev-rg`,
`atlas-dev-app`, `atlas-dev-storybook`. Everything carries the `tags` variable plus
`environment = <env>`.

All values for an environment live in `env/<env>.tfvars`, and every stack loads it.
Terraform warns about a var-file value the root module does not declare, so `variables.tf`
is **identical in every stack**; a stack reads only what it needs. To add a knob, add it to
both tfvars files and to every stack's `variables.tf`.

| Variable | dev | prod | Read by |
|---|---|---|---|
| `env` | `dev` | `prod` | all |
| `prefix` | `atlas` | `atlas` | all |
| `location` | `westeurope` | `westeurope` | foundation |
| `swa_location` | `westeurope` | `westeurope` | web-app, storybook — Static Web Apps run in westeurope, eastus2, centralus, westus2, eastasia |
| `tags` | `project`, `managed_by` | same | all |
| `swa_sku` | `Free` | `Standard` | web-app, storybook |

Backend values (`resource_group_name`, `storage_account_name`, `container_name`, `key`) are
not variables: they go through `-backend-config`, so the same code initialises against any
state account.

## Prerequisites

- Terraform >= 1.9 (the pipeline template installs 1.16.0; each stack's lock file pins the
  azurerm provider).
- An Azure subscription and a service principal — the `atlas-azure` service connection in
  Azure DevOps — with **Contributor** on the subscription.
- Locally: `az login`, then `export ARM_SUBSCRIPTION_ID=<subscription id>`.

## Bootstrap the state storage (once per subscription)

The one resource Terraform does not manage:

```bash
LOCATION=westeurope
STATE_RG=atlas-tfstate-rg
STATE_SA=atlastfstate$RANDOM        # 3-24 lowercase alphanumerics, globally unique

az group create --name $STATE_RG --location $LOCATION
az storage account create \
  --name $STATE_SA --resource-group $STATE_RG --location $LOCATION \
  --sku Standard_LRS --kind StorageV2 \
  --min-tls-version TLS1_2 --allow-blob-public-access false
az storage container create --name tfstate --account-name $STATE_SA --auth-mode login
```

Put `$STATE_RG`, `$STATE_SA` and `tfstate` into both variable groups as
`TF_STATE_RESOURCE_GROUP`, `TF_STATE_STORAGE_ACCOUNT` and `TF_STATE_CONTAINER`. One account
and one container serve every environment and stack; `init` creates each stack's blob on
first use.

## Run a stack locally

```bash
cd infra/stacks/web-app                 # any stack
ENV=dev

terraform init \
  -backend-config="resource_group_name=$STATE_RG" \
  -backend-config="storage_account_name=$STATE_SA" \
  -backend-config="container_name=tfstate" \
  -backend-config="key=$ENV/web-app.tfstate"

terraform plan  -var-file=../../env/$ENV.tfvars -out=$ENV.tfplan
terraform apply $ENV.tfplan
terraform output                        # -raw api_key for the sensitive one
```

Without Azure access you can still check the code:

```bash
cd infra && terraform fmt -check -recursive
for stack in foundation web-app storybook; do
  (cd stacks/$stack && terraform init -backend=false && terraform validate)
done
```

## First bring-up of an environment

1. **`foundation`** — `infra.yml` (dev on `main`, prod after the approval), or locally as
   above.
2. **`web-app`** and **`storybook`**, in either order — run their deploy pipelines. Each
   applies its own stack, then deploys the build with the token it just read.

## How the pipelines apply the stacks

Every Terraform step goes through `.azure-pipelines/templates/terraform.yml`, which takes a
`stack` and an `env`, initialises the backend from the `TF_STATE_*` variables with the key
`<env>/<stack>.tfstate`, passes `-var-file ../../env/<env>.tfvars`, and runs validate, plan,
apply or output — the last three inside `AzureCLI@2` on the `atlas-azure` connection.

| Pipeline | Terraform it runs |
|---|---|
| `azure-pipelines.yml` (the gate) | `fmt -check` + `init -backend=false` + `validate` for the three stacks; no Azure access |
| `infra.yml` | `foundation`: plan on pull requests, apply dev on `main`, apply prod behind the `atlas-prod` approval; a pull request also plans `web-app` and `storybook` |
| `deploy-web-app.yml`, `deploy-storybook.yml` | per environment: apply the site's stack, read `api_key` into a secret variable, deploy the build with it |

So the deployment tokens are never stored anywhere: each deploy reads its own stack's
output at deploy time.
