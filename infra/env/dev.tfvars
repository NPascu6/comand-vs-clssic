# Shared values for dev. Every stack loads this file (-var-file ../../env/dev.tfvars)
# and declares every variable in it; a stack reads only what it needs.
env          = "dev"
prefix       = "atlas"
location     = "westeurope"
swa_location = "westeurope"

tags = {
  project    = "atlas"
  managed_by = "terraform"
}

# web-app / storybook
swa_sku = "Free"
