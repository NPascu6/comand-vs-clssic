# Every stack loads env/<env>.tfvars, so every stack declares the whole set:
# a value in a var-file without a matching declaration warns on each plan.
# This file is identical in all stacks; a stack reads only what it needs.

variable "env" {
  description = "Environment name (dev, prod); second segment of every resource name and the state key prefix."
  type        = string
}

variable "prefix" {
  description = "First segment of every name (<prefix>-<env>-<unit>)."
  type        = string
}

variable "location" {
  description = "Region of the resource group."
  type        = string
}

variable "swa_location" {
  description = "Static Web Apps region (westeurope, eastus2, centralus, westus2 or eastasia)."
  type        = string
}

variable "tags" {
  description = "Tags applied to every resource; environment is added automatically."
  type        = map(string)
  default     = {}
}

# web-app / storybook

variable "swa_sku" {
  description = "Static Web App sku: Free or Standard."
  type        = string
}
