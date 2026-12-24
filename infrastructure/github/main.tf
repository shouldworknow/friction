locals {
  main_rulesets = {
    main-core   = 30004546
    main-review = 30004547
  }
}

import {
  for_each = local.main_rulesets
  to       = github_repository_ruleset.main[each.key]
  id       = "friction:${each.value}"
}

# Only main-review allows an administrator bypass, and only through a PR.
resource "github_repository_ruleset" "main" {
  for_each    = local.main_rulesets
  repository  = github_repository.friction.name
  name        = each.key
  target      = "branch"
  enforcement = "active"

  conditions {
    ref_name {
      include = ["refs/heads/main"]
      exclude = []
    }
  }

  dynamic "bypass_actors" {
    for_each = each.key == "main-review" ? [5] : []
    content {
      actor_type  = "RepositoryRole"
      actor_id    = bypass_actors.value
      bypass_mode = "pull_request"
    }
  }

  rules {
    deletion                = each.key == "main-core"
    non_fast_forward        = each.key == "main-core"
    required_linear_history = each.key == "main-core"

    dynamic "required_status_checks" {
      for_each = each.key == "main-review" ? [true] : []
      content {
        # The merge queue tests each change against the latest main.
        strict_required_status_checks_policy = false

        required_check {
          context        = "verify"
          integration_id = 15368 # GitHub Actions
        }

        required_check {
          context        = "title"
          integration_id = 15368 # GitHub Actions
        }
      }
    }

    dynamic "merge_queue" {
      for_each = each.key == "main-review" ? [true] : []
      content {
        merge_method      = "SQUASH"
        grouping_strategy = "ALLGREEN"
      }
    }

    pull_request {
      allowed_merge_methods             = ["squash"]
      required_approving_review_count   = 0
      required_review_thread_resolution = each.key == "main-review"
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}

# GitHub can omit bypass_actors for readers without ruleset write access.
# The provider alone interprets an omitted list as an empty one.
data "github_rest_api" "ruleset" {
  for_each = local.main_rulesets
  endpoint = "repos/shouldworknow/friction/rulesets/${each.value}"

  lifecycle {
    postcondition {
      condition = self.code == 200 && try(
        jsondecode(self.body).name == each.key &&
        can(tolist(jsondecode(self.body).bypass_actors)) && jsondecode(self.body).bypass_actors != null,
        false
      )
      error_message = "Cannot verify bypass actors for ${each.key}. Check ruleset write access before proceeding."
    }
  }
}
