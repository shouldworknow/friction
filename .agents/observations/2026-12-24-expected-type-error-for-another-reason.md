# An expected type error that came from another rule

A test was meant to prove that a statement cannot name a Workspace by a
plain ID. It called a persistence function with a string under
`@ts-expect-error` and passed. Typing the Workspace column as a plain
string again left it passing: the function's own parameter type still
rejected the string, so the directive never depended on the column.
Writing the statement against the table directly made the test fail
without the column's type and pass with it.

`@ts-expect-error` accepts any error on the line, so it cannot say which
rule it relies on. This is the same trap as the
[layout checks that could not fail](2026-12-21-layout-checks-that-could-not-fail.md).

When a test expects a type error, remove the type it protects once and
see the check fail.
