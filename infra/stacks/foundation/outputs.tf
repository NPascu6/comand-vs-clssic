# For people. The pipelines never read these: they derive every name from the
# shared convention (resource group <prefix>-<env>-rg),
# so nothing here has to be copied into a variable group.
output "resource_group_name" {
  value = module.resource_group.name
}

output "location" {
  value = module.resource_group.location
}

