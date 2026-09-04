# Shared values for prod. Every stack loads this file (-var-file ../../env/prod.tfvars)
# and declares every variable in it; a stack reads only what it needs.
env          = "prod"
prefix       = "atlas"
location     = "westeurope"
swa_location = "westeurope"

tags = {
  project    = "atlas"
  managed_by = "terraform"
}

# web-app / storybook
swa_sku = "Standard"
