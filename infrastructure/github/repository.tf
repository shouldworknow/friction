import {
  to = github_repository.friction
  id = "friction"
}

resource "github_repository" "friction" {
  name                        = "friction"
  visibility                  = "public"
  has_issues                  = true
  allow_merge_commit          = false
  allow_rebase_merge          = false
  allow_squash_merge          = true
  squash_merge_commit_title   = "PR_TITLE"
  squash_merge_commit_message = "PR_BODY"
  delete_branch_on_merge      = true
  allow_auto_merge            = false

  security_and_analysis {
    secret_scanning {
      status = "enabled"
    }
    secret_scanning_push_protection {
      status = "enabled"
    }
  }

  lifecycle {
    prevent_destroy = true
    ignore_changes = [
      description, homepage_url, topics, has_downloads, has_discussions, has_projects,
      has_wiki, is_template, archived, allow_update_branch, merge_commit_title, merge_commit_message
    ]
  }
}

import {
  to = github_repository_vulnerability_alerts.friction
  id = "friction"
}

resource "github_repository_vulnerability_alerts" "friction" {
  repository = github_repository.friction.name
  enabled    = true
}

# These two settings are managed manually until the provider supports them.
data "github_rest_api" "repository" {
  endpoint = "repos/shouldworknow/friction"
  lifecycle {
    postcondition {
      condition = self.code == 200 && try(
        jsondecode(self.body).has_pull_requests &&
        jsondecode(self.body).pull_request_creation_policy == "collaborators_only",
        false
      )
      error_message = "Cannot confirm collaborators-only pull requests. Check repository access and the pull request creation policy."
    }
  }
}

data "github_rest_api" "reporting" {
  endpoint = "repos/shouldworknow/friction/private-vulnerability-reporting"
  lifecycle {
    postcondition {
      condition     = self.code == 200 && try(jsondecode(self.body).enabled == true, false)
      error_message = "Cannot confirm private vulnerability reporting. Check repository access and enable private reporting."
    }
  }
}
