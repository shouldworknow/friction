# Sixteen tests written first were never seen to fail

For `analyze` I wrote the command's whole test file before any production
code. None of it could run until the contract, the route and the operation
existed, so the first run was also the first run of the implementation.
Fifteen of sixteen tests passed at once. I had not seen any of them fail for
the right reason.

Breaking two behaviours on purpose showed that their tests noticed. An
independent review then found two that would not have: the notice was
checked for its text but not for coming before the analyst started, and
stopping an abandoned Analysis was checked only for its error message. A
test that waits for the analyst's own record of being stopped then found a
defect in the first fix. An analyst that exits cleanly when asked to stop was
reported as having answered badly.

The tests that held up were the ones driven one at a time after the review:
written, seen to fail, then made to pass.

For a command that needs several layers before anything runs, get one thin
path working with a single test, then add each behaviour with its test.
Where that order was skipped, break each behaviour once before relying on
its test.
