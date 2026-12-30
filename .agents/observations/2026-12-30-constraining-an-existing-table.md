# A check on an existing table takes two migrations

While adding `check` constraints to saved tables, the migration that `db:generate` wrote failed `db:check` three times, each for another reason:

- Squawk refuses a constraint without `NOT VALID`.
- With `NOT VALID` alone, the comparison with the declared schema fails, because PostgreSQL reports the constraint differently.
- Squawk refuses `VALIDATE CONSTRAINT` in the same file.

What passes is the pair in `0006_provenance_and_checks.sql` and `0007_validate_checks.sql`: add them as `NOT VALID`, then validate in a second migration made with `drizzle-kit generate --custom`.

Squawk's reason is that validating shouldn't hold the first migration's locks. Friction applies every pending migration in one transaction, so today the second file doesn't achieve that. It costs nothing locally, where nobody reads during an upgrade. It would matter for a hosted database with large tables.

If this comes up again, consider running each migration in its own transaction, or having `db:generate` write the pair.
