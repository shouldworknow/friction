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
  can_approve_pull_request_reviews = false
}
