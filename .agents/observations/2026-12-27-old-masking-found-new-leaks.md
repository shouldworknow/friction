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
