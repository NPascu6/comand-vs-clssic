# What every other stack builds on: the resource group. The other stacks look
# it up by name (modules/naming), never by state.
module "naming" {
  source = "../../modules/naming"

  prefix = var.prefix
  env    = var.env
}

locals {
  tags = merge(var.tags, { environment = var.env })
}

module "resource_group" {
  source = "../../modules/resource-group"

  name     = module.naming.resource_group
  location = var.location
  tags     = local.tags
}
