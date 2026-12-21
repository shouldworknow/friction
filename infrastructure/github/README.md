# Friction on GitHub

This OpenTofu root manages repository settings, GitHub Actions permissions and `main` rulesets. Zero required approvals lets a solo maintainer merge their own work; human authorization remains a separate step.

Before requiring a new status check, confirm it passes on the PR and comes from the expected GitHub App. Review workflow changes separately because another workflow can reuse the same job name.

## Manual GitHub settings

- Install [Renovate](https://github.com/apps/renovate/installations/new) for `shouldworknow/friction` once [its configuration](../../.github/renovate.json) is on `main`, and grant it read access to Dependabot alerts.
- Set pull request creation to collaborators only and enable private vulnerability reporting in GitHub. Planning verifies both settings; investigate any unreadable policy before applying.

## Validate a change

Run OpenTofu (see [`versions.tf`](versions.tf)) in this directory; validation needs no GitHub credentials:

```sh
tofu fmt -check
tofu init -backend=false -lockfile=readonly
tofu validate
```

## Apply as a maintainer

Use a clean checkout of the reviewed revision, keep a single local state file outside the checkout (backed up and private) and supply a fine-grained token for `shouldworknow/friction` as `GITHUB_TOKEN` only for this session:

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

Review the fresh plan shown by `apply` before confirming and discard stale plans (the provider can resend unrelated repository fields). Confirm the final plan exits with `0`. Keep state, plan files and diagnostic output private.

## Recover local state

The `import` blocks cover all managed resources. If local state is missing, expect only imports with zero additions, changes or deletions; investigate any discrepancy before applying. If a ruleset was replaced, update its ID in [`main.tf`](main.tf) before importing.
