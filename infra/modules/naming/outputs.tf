output "resource_group" {
  value = "${local.base}-rg"
}

output "web_app" {
  value = "${local.base}-app"
}

output "storybook" {
  value = "${local.base}-storybook"
}
