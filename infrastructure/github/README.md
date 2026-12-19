# Friction on GitHub

This OpenTofu root manages repository settings, GitHub Actions permissions and two rulesets for `main`. Core protections apply to everyone. Repository admins can bypass review thread resolution through a PR. Zero required approvals lets a solo maintainer merge their own work. Human authorization remains a separate step.

## Validate a change

Use OpenTofu 1.13.11 in this directory. Validation needs no GitHub credentials.

```sh
tofu fmt -check
tofu init -backend=false -lockfile=readonly
tofu validate
```

## Apply as a maintainer

Use a clean checkout of the reviewed revision. Keep a single local state file outside the checkout, backed up and accessible only to you. Supply a fine-grained token for `shouldworknow/friction` as `GITHUB_TOKEN` only for this session. Keep it out of Git, shell history and CI.

```sh
umask 077
state="$HOME/.local/state/friction/github/terraform.tfstate"
mkdir -p "$(dirname "$state")"
tofu init -lockfile=readonly
tofu plan -state="$state"
tofu apply -state="$state"
tofu plan -state="$state" -detailed-exitcode
unset GITHUB_TOKEN
```

Review the fresh plan shown by `apply` before confirming. Stop on unexpected changes. The provider can resend unrelated repository fields, so discard stale plans. Verify the final plan exits with 0. Keep state, plan files and diagnostic output private.

Set pull request creation to collaborators only and enable private vulnerability reporting in GitHub. Planning checks both settings. An unreadable policy needs investigation before applying.

## Recover local state

The import blocks identify all six existing resources. If state is missing, expect six imports with zero additions, changes or deletions for a repository matching this configuration. Verify any discrepancy before continuing. If a ruleset has been replaced, check its identity in GitHub and update its ID in `main.tf` before importing.
