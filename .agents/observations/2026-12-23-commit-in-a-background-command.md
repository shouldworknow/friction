# A commit in a background command failed unseen

A commit ran in the same background command as the full verify, which was
there to save time. Its pre-commit lint failed, but only the verify's result
came back, so the failure went unnoticed. A later `git commit --amend
--no-edit`, meant to fold fixes into that commit, folded the whole change
into the commit before it instead. That commit had already been pushed.
`git reset --soft` to the pushed commit and a fresh commit restored the
history before anything was pushed.

Commit in the foreground and check that the commit exists before starting
anything that depends on it. Prefer a new commit to `--amend` when the commit
being amended hasn't been seen.

The pre-commit hook also lints more strictly than `vp check` run inside the
package: from the repository root it denies warnings and applies the root's
type settings. Run `vp check --deny-warnings` from the root before committing.
