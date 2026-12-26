import {
  to = github_actions_repository_permissions.friction
  id = "friction"
}

resource "github_actions_repository_permissions" "friction" {
  repository           = github_repository.friction.name
  enabled              = true
  allowed_actions      = "selected"
  sha_pinning_required = true

  allowed_actions_config {
    github_owned_allowed = true
    verified_allowed     = false
    patterns_allowed     = []
  }
}

import {
  to = github_workflow_repository_permissions.friction
  id = "friction"
}

resource "github_workflow_repository_permissions" "friction" {
  repository                       = github_repository.friction.name
  default_workflow_permissions     = "read"
  can_approve_pull_request_reviews = true # The Improvements workflow approves.
}

# Each holds a secret that only workflows on main can read.
resource "github_repository_environment" "improvement" {
  for_each    = toset(["review", "merge"])
  repository  = github_repository.friction.name
  environment = "improvement-${each.key}"

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "improvement" {
  for_each       = github_repository_environment.improvement
  repository     = github_repository.friction.name
  environment    = each.value.environment
  branch_pattern = "main"
}
