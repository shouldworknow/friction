# Comparing with the old masking found leaks that a thousand tests didn't

A change to the masking rules made repetitive text faster to read. Every test
and benchmark passed. Then we masked the same random texts with the old and the
new rules, and looked for words that only the new ones left visible. In a
minute and a half, 43 of about 830,000 texts had one.

Each came from a value inside another one, next to a quote that closed too
early. The generator only joined pieces that the rules look for, such as
`token=`, `Cookie:` and a lone quote. Nobody would have written those examples
by hand.

It missed a leak too. A new limit cut off long values between backticks, and
the generator only made short ones. A reviewer with a fresh view found it.

The script compared a copy of the previous commit with the working tree and was
thrown away. A kept version would suit any change to the rules that is meant to
leave the results alone.

The next day, the same comparison would have caught a scanner upgrade. Kingfisher
1.1.5 passed every test and benchmark, and its pull request said that nothing had
regressed. The fresh agent that wrote its brief compared the two versions and found
npm, DigitalOcean and Heroku tokens left visible in bold text, HTML and links. The
probes only tried a space or a period after a token.

Comparing 29,000 texts made from the patterns of the scanner's own rules took ten
seconds per version. Realistic tokens, with the value that a rule depends on far
away, then showed the same problem for Artifactory and Supabase.

It took four reviews to find every loss that mattered, because each comparison only held
the forms that its author had thought of. Joining random pieces of commands, code and
tokens found more, and so did masking them with the code of `main` as well as the old
scanner. Masking 2,400 real documentation and source files showed that the new rules hide
nothing else. This is the second time a throwaway script found what the kept tests missed.

One rule read `curl` commands as a shell would, and stopped at syntax it didn't know, so
any credential after that stayed visible. A rule that only looks for what it masks, and
ignores the rest, was shorter and missed nothing.

Reviews then listed six providers whose tokens stayed visible in markup. Reading the
scanner's rules instead of adding six formats showed that 362 of its 601 rules share one
limit: they only match before whitespace or a quote. One more pass of a scan that Friction
already repeated for punctuation covered them all.

The same comparison passed a change to cookie names that did leak. In 1.2 million texts, it
only looked for each value where it was written. A secret inside a field that is now masked
whole was no longer known on its own, so its copies in other Records stayed visible. A fresh
reviewer added one Record per value that repeats it, and found hundreds of cases a minute.
A comparison has to repeat every value somewhere else in the session.
