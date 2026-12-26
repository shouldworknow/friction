# Friction on GitHub

This OpenTofu root manages repository settings, GitHub Actions permissions and `main` rulesets. Zero required approvals lets a solo maintainer merge their own work, so GitHub doesn't enforce [who may merge](../../docs/decisions/0020-improvements-merge-after-review.md).

Before requiring a new status check, confirm it passes on the PR and comes from the expected GitHub App. Review workflow changes separately because another workflow can reuse the same job name.

## Manual GitHub settings

- Keep [Renovate](https://github.com/apps/renovate/installations/new) installed for `shouldworknow/friction` with read access to Dependabot alerts, using [its configuration](../../.github/renovate.json).
- Set pull request creation to collaborators only and enable private vulnerability reporting in GitHub. Planning verifies both settings; investigate any unreadable policy before applying.

## Let improvements merge

The [Improvements workflow](../../.github/workflows/improvements.yml) approves and merges nothing until these steps are done.

1. In the organization's **Settings → Actions → General**, allow GitHub Actions to create and approve pull requests.
2. [Apply](#apply-as-a-maintainer) this root, which creates the two environments.
3. Run `claude setup-token`. Save the result in the `improvement-review` environment as `CLAUDE_CODE_OAUTH_TOKEN`.
4. Create a fine-grained token for `shouldworknow/friction` alone that can read and write **Contents**, **Pull requests** and **Merge queues**. Save it in the `improvement-merge` environment as `MERGE_QUEUE_TOKEN`.
5. Create an `improvement` label.

Enter both secrets in GitHub's settings, never in a chat with an agent, and replace them before they expire. To stop one improvement, remove its label, and take it out of the merge queue if it is already there. To stop them all, disable the workflow on the **Actions** page.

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

The `import` blocks cover everything except the two environments and their branch policies. If local state is missing, import those with `tofu import` first, because recreating an environment deletes its secret. Then expect only imports with zero additions, changes or deletions; investigate any discrepancy before applying. If a ruleset was replaced, update its ID in [`main.tf`](main.tf) before importing.
