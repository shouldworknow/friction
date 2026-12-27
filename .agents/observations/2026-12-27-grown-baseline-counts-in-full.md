# A session that went on counts in full toward a Comparison's size

A Comparison sends only the Records of a Baseline Source that its Investigation
examined. The size limit is checked first, on
[whole Sources](../../capabilities/sources/operations/sources.ts). A Baseline
that grew since can therefore be refused, with advice to choose fewer later
Sources, although what would be sent fits.

A reviewing agent found this by reading the code. Nobody has met it. It takes an
Investigation close to the limit and a session that went on after it. Nothing is
sent or lost.

Reading each Source only up to a Record would fix it.
