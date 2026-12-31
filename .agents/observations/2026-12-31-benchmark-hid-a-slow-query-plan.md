# A faster query was slower in a larger, newly imported Workspace

Loading more Records at once made search almost twice as fast with 200
Sources. With 400, right after importing them, it was slower than before:
11.0 s instead of 9.3 s. PostgreSQL hadn't gathered statistics yet, and
its plan went through every Source in the Workspace for each batch.

What found it was running the new version first, right after the imports,
at the largest size. `explain (analyze, buffers)` then showed 400 loops in
one batch. Earlier runs had measured the old version first or a smaller
Workspace.

When a query changes, compare it at two sizes, and both before and after
PostgreSQL has gathered statistics (`reltuples` in `pg_class` is above 0).
