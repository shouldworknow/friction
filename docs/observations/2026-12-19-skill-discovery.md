# A path check missed a skill Codex had loaded

When checking whether Codex could discover `grill`, we searched the output of
`codex debug prompt-input` for `.agents/skills/grill/SKILL.md`. The check failed
even though Codex listed the skill.

Codex assigned the skills directory an alias and listed the file as
`r1/grill/SKILL.md`. Claude Code listed skill names in its session metadata.

A shared check could compare the skills each agent discovers with those in
`.agents/skills/` and show how it resolved each match.
