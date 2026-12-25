import { expect, test } from "vite-plus/test";
import { blocks, data, example, mask, maskSession, text } from "../../testing/masking.ts";

test.for([
  "https://demo.test/a.zip?sp=r&sig=«demo%2Btide%3D»&se=2031-07-14T11:35:00Z#trace",
  "(GET /a?SIG=«demo+1==»&amp;Signature=«demo/2»#trace), /b?X-Goog-Signature=«demo_3». Retry",
  "/a?x-amz-signature=«demo_tide»&s%69g=«demo_sail»&v=9",
  "/a?bad%=ok&sig=«bad%zz»&se=2",
  String.raw`curl /a?sp=r\&sig=«demo%2Ftide»\&se=2`,
  `"/a?sig=«one_»" '/a?sig=«two_»' </a?sig=«three»> [/a?sig=«four»] {/a?sig=«five»} \`/a?sig=«six_»\``,
  "“/a?sig=«one_»” ‘/a?sig=«two_»’ |/a?sig=«three»| (/a?sig=«four»)",
  "/a?sig=«demo_tide»?! Next",
  'curl "/a?sig=[REDACTED]" or /a?signature=[OMITTED]',
  "signature=public /build.zip.sig?signatureVersion=4&design=blue#signature=ok",
])("the signature of a link is masked where it is: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test("the signature of a link can be on the next line or in the next block, unless that's an ordinary sentence", async () => {
  const previews = await maskSession(
    blocks("GET /a?sp=r&sig=", "demo%2Btide%3D&se=2", "Next block"),
    text("GET /a?sig= \r\n\tdemo_sail\nRetry"),
    blocks("/b?sig=", "Warning: quota exceeded", "/c?sig=", "HTTP 403 expired"),
  );

  expect(previews).toEqual([
    blocks("GET /a?sp=r&sig=", "[REDACTED]&se=2", "Next block").input,
    "GET /a?sig= \r\n\t[REDACTED]\nRetry",
    blocks("/b?sig=", "Warning: quota exceeded", "/c?sig=", "HTTP 403 expired").input,
  ]);
});

test.for([
  {
    signature: "demo%2Btide%3D%3d",
    copies: ["demo%2Btide%3D%3d", "demo%2Btide", "demo+tide==", "demo+tide"],
  },
  { signature: "demo/tide=", copies: ["demo/tide=", "demo/tide"] },
  { signature: "bad%zz", copies: ["bad%zz"] },
])(
  "$signature is protected with or without its encoding and padding",
  async ({ signature, copies }) => {
    const previews = await maskSession(
      ...copies.map((copy) => text(`echo ${copy} now`)),
      data({ url: `/report?sig=${signature}&expires=123` }),
    );

    expect(previews).toEqual([
      ...copies.map(() => "echo [REDACTED] now"),
      '{"url":"/report?sig=[REDACTED]&expires=123"}',
    ]);
  },
);

test("the signature of a link is still protected when the whole link is masked", async () => {
  const previews = await maskSession(
    text("trace demo+tide demo=sail"),
    data({ credentials: "/a?sig=demo%2Btide&se=2" }),
    text('password={"link":"/a?sig=demo%3Dsail"}'),
  );

  expect(previews[0]).toBe("trace [REDACTED] [REDACTED]");
});

test("the signature of a link under four characters doesn't mask the same characters elsewhere", async () => {
  const previews = await maskSession(text("/a?sig=x&signature=%20"), text("x marks a test"));

  expect(previews).toEqual(["/a?sig=[REDACTED]&signature=[REDACTED]", "x marks a test"]);
});
