# A wrong order that matched random IDs half of the time

Two tests checked the order of Sources: one by latest activity, one by the
order in which they were requested. Sorting by the wrong time, or by ID,
still passed whenever the random IDs happened to fall in the expected
order. With two Sources, that was about half of the runs.

It showed only because the same planted mistake was caught in one run and
missed in another. A single run would have reported the rule as covered.

When a test checks an order, make every other likely order give a
different result: ask for both orders, or give the items different values
in each field that could be sorted by.
