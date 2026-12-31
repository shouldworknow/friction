import { describe, expect, test } from "vite-plus/test";
import { redactSession, type Detect } from "../../operations/redaction/index.ts";
import { blocks, data, mask, maskSession, text } from "../../testing/masking.ts";

const encode = (json: string, depth: number) => {
  let encoded = json;
  for (let level = 0; level < depth; level++) encoded = JSON.stringify(encoded);
  return encoded;
};

describe("JSON inside a message", () => {
  test.for([0, 1, 2, 3])("is masked in place when it's encoded %i times over", async (depth) => {
    const document = String.raw`{"note":"☕ \"ok\"", "pass\u0077ord":"a\"b\\c\n🪁", "id":9007199254740993, "pageToken":"continue"}`;
    const masked = document.replace(String.raw`a\"b\\c\n🪁`, "[REDACTED]");

    expect(await mask(`Request: ${encode(document, depth)} (retry)`)).toBe(
      `Request: ${encode(masked, depth)} (retry)`,
    );
  });

  test("ends where its brackets do, not at a bracket in a string", async () => {
    const first = String.raw`{"warning":"} \" ]","list":[["a"],{"b":1}],"token":"demo_tide"}`;
    const second = '[true,{"token":"demo_sail"}]';

    expect(await mask(`Got ${first} then ${second} [search]`)).toBe(
      `Got ${first} then ${second} [search]`.replaceAll(/demo_\w+/g, "[REDACTED]"),
    );
  });

  test.for(["[1", "[-1", "[true", "[false", "[null", '["a"', "[[2]", '{"a":1'])(
    "after %s that never ends is still masked, on this line and the next",
    async (broken) => {
      const document = '{"value":"demo_tide","name":"X-API-Key"}';

      const preview = await mask(`Notice: ${broken},\nthen ${document}\nand ${document}`);

      expect(preview).not.toContain("demo_tide");
    },
  );

  const next = '\n{"nextPageToken":"continue"}';
  const documents = ['{"user":"abc","pass":"demo_tide"}', '[{"user":"abc"},{"pass":"demo_tide"}]'];

  test.for(documents)("is masked whole after a credential's label: %s", async (document) => {
    for (const label of ["credentials=", "credentials:\n", "**Password:** "])
      expect(await mask(`${label}${document}${next}`)).toBe(`${label}[REDACTED]${next}`);
  });

  test.for(["", "`", "``", "*", "***"])(
    "can be wrapped in %j after a credential's label, and protects the values it holds",
    async (wrapper) => {
      for (const document of ['["demo_tide"]', '[["demo_tide"]]']) {
        const previews = await maskSession(
          text("echo demo_tide"),
          text(`password: ${wrapper}${document}${wrapper} now`),
        );

        expect(previews).toEqual([
          "echo [REDACTED]",
          `password: ${wrapper}[REDACTED]${wrapper} now`,
        ]);
      }
    },
  );

  test("that was masked before stays as it is", async () => {
    const document = '{"warning":"}","token":"[REDACTED]","id":9007199254740993}';

    expect(await mask(`Got ${document}`)).toBe(`Got ${document}`);
  });
});

describe("JSON inside a message or a field", () => {
  test("inside a credential field protects the values it holds", async () => {
    const packed = String.raw`{"token":"demo\u005ftide","status":"public-trace"}`;

    const previews = await maskSession(
      data({ authentication: "demo_tide" }),
      data({ credentials: JSON.stringify(packed), password: ' \t["demo\\u005fsail"]\r\n' }),
      text('credentials: {"authentication":"demo_wave"}'),
      text("Later demo_tide demo_sail demo_wave public-trace"),
    );

    expect(previews).toEqual([
      '{"authentication":"[REDACTED]"}',
      '{"credentials":"[REDACTED]","password":"[REDACTED]"}',
      "credentials: [REDACTED]",
      "Later [REDACTED] [REDACTED] [REDACTED] public-trace",
    ]);
  });

  test("that is nested too deeply is omitted, and the text after it is still masked", async () => {
    const nested = `${"[".repeat(20_000)}0${"]".repeat(20_000)}`;

    expect(await mask(`body ${nested} retry {"password":"demo_tide"}`)).toBe(
      'body [OMITTED] retry {"password":"[REDACTED]"}',
    );
  });

  test("that is encoded too often to inspect is omitted", async () => {
    let document = '{"note":"demo_tide"}';
    for (let level = 0; level < 13; level++) document = JSON.stringify({ a: document });

    const preview = await mask(document);

    expect(preview).toContain("[OMITTED]");
    expect(preview).not.toContain("demo_tide");
  });

  test.for(["_meta", "blob", "binary", "Base64", "image_url", "input_audio"])(
    "leaves out private and binary content under %s",
    async (name) => {
      const document = {
        title: "ok",
        [name]: { value: "private", size: 5 },
        empty: { [name]: "" },
      };

      const preview = await mask(`body ${JSON.stringify(document)}`);

      expect(preview).not.toContain("private");
    },
  );

  test.for(["_meta", "blob"])("leaves out a value beside the name %s", async (name) => {
    const document = JSON.stringify({ name, value: "private", title: "ok" });

    expect(await mask(document)).toBe(document.replace("private", "[OMITTED]"));
  });

  test("leaves out the data of an image, audio or video, but not of other types", async () => {
    const media = ["image", "Audio", "video"].map((type) => ({ data: "private", type }));
    const invoice = { type: "invoice", data: "public", blobs: "public" };

    const preview = await mask(JSON.stringify([...media, invoice]));

    expect(preview).toBe(JSON.stringify([...media, invoice]).replaceAll("private", "[OMITTED]"));
  });
});

const begin = "-----BEGIN OPENSSH PRIVATE KEY-----";
const end = "-----END OPENSSH PRIVATE KEY-----";
const pgpBlock = (type: string) =>
  `-----BEGIN PGP ${type} KEY BLOCK-----\ndemo_tide\n-----END PGP ${type} KEY BLOCK-----`;

describe("a private key", () => {
  test.for(["", "RSA ", "ENCRYPTED "])("can be a %jkey", async (type) => {
    const key = `-----BEGIN ${type}PRIVATE KEY-----\ndemo_tide\n-----END ${type}PRIVATE KEY-----`;

    expect(await mask(`Failed ${key} Retry`)).toBe("Failed [REDACTED] Retry");
  });

  test("can be a PGP key block, but not a public one", async () => {
    expect(await mask(`Failed ${pgpBlock("PRIVATE")} Retry`)).toBe("Failed [REDACTED] Retry");
    expect(await mask(pgpBlock("PUBLIC"))).toBe(pgpBlock("PUBLIC"));
  });

  test("is masked across blocks, but not the text around it", async () => {
    const previews = await maskSession(
      blocks(`Failed\n${begin}`, "demo_tide", '["demo_sail"]', `demo_wave\n${end}\nRetry`),
    );

    expect(previews).toEqual([
      blocks("Failed\n[REDACTED]", "[REDACTED]", "[REDACTED]", "[REDACTED]\nRetry").input,
    ]);
  });

  test("is masked across an empty block", async () => {
    const previews = await maskSession(blocks(`${begin}\ndemo_tide`, "", `demo_sail\n${end}`));

    expect(previews).toEqual([blocks("[REDACTED]", "", "[REDACTED]").input]);
  });

  test("is masked around a document, but not the document after it", async () => {
    expect(await mask(`${begin}\n{"a":"demo_tide"}\n${end}\n{"b":"public"}`)).toBe(
      '[REDACTED]\n{"b":"public"}',
    );
  });

  test("that is wholly inside JSON is masked there", async () => {
    expect(await mask(JSON.stringify({ error: `${begin}\ndemo_tide`, status: "retry" }))).toBe(
      '{"error":"[REDACTED]","status":"retry"}',
    );
  });

  test("that never ends is masked up to the end of its result", async () => {
    const previews = await maskSession(blocks(begin, "demo_tide"), blocks("All good"));

    expect(previews).toEqual([blocks("[REDACTED]", "[REDACTED]").input, blocks("All good").input]);
  });

  const headers = [{ name: "Authorization", value: "demo_sail" }];

  test("that begins inside JSON leaves the document readable", async () => {
    const opening = JSON.stringify({ headers, error: begin, status: "retry" });
    const masked = JSON.stringify({
      headers: [{ name: "Authorization", value: "[REDACTED]" }],
      error: "[REDACTED]",
      status: "retry",
    });

    expect(await maskSession(blocks(opening, "demo_tide", end, "Done"))).toEqual([
      blocks(masked, "[REDACTED]", "[REDACTED]", "Done").input,
    ]);
  });

  test("that ends inside JSON masks the whole document", async () => {
    const closing = JSON.stringify({ end, headers });

    expect(await maskSession(blocks(begin, closing, "Retry"))).toEqual([
      blocks("[REDACTED]", "[REDACTED]", "Retry").input,
    ]);
  });
});

test("the scanner reads each text as it was written and as it decodes", async () => {
  const scanned: string[] = [];
  const document = String.raw`{"value":"demo\u005ftide"}`;

  await redactSession([text(`body ${document}`)], async (value) => {
    scanned.push(value);
    return [];
  });

  expect(scanned).toEqual(expect.arrayContaining([`body ${document}`, "demo_tide"]));
});

test("the scanner reads a text once, however often a session repeats it", async () => {
  const scanned: string[] = [];
  const issue = data({ state: "open" });

  await redactSession([issue, blocks(issue.input, issue.input)], async (value) => {
    scanned.push(value);
    return [];
  });

  expect(scanned).toEqual([...new Set(scanned)]);
});

const findToken: Detect = async (value) =>
  Array.from(value.matchAll(/demo_tide/g), ({ index: start }) => ({
    kind: "provider",
    confidence: "high",
    start,
    end: start + "demo_tide".length,
  }));
const findSplitToken: Detect = async (value) =>
  Array.from(value.matchAll(/demo\ntide/g), ({ index: start }) => ({
    kind: "provider",
    confidence: "high",
    start,
    end: start + "demo\ntide".length,
  }));
const findWholeToken: Detect = async (value) => (value === "demo_tide" ? findToken(value) : []);
const failOnToken: Detect = async (value) => {
  if (value.includes("demo_tide")) throw new Error("Credential scan failed");
  return [];
};

test("what the scanner finds in decoded text is masked where it was written", async () => {
  const document = String.raw`{"value":"demo\u005ftide"}`;

  const { fields } = await redactSession([text(`body ${document}`)], findToken);

  expect(fields[0]?.preview).toBe('body {"value":"[REDACTED]"}');
});

test("what the scanner finds only across blocks is masked in each of them", async () => {
  const { fields } = await redactSession([blocks("Saw demo", "tide there")], findSplitToken);

  expect(fields[0]?.preview).toBe(blocks("Saw [REDACTED]", "[REDACTED] there").input);
});

test("what the scanner finds only in a block on its own is masked there", async () => {
  const { fields } = await redactSession([blocks("Saw", "demo_tide")], findWholeToken);

  expect(fields[0]?.preview).toBe(blocks("Saw", "[REDACTED]").input);
});

test("a scanner that fails on decoded text stops the import", async () => {
  const document = String.raw`{"value":"demo\u005ftide"}`;

  const masking = redactSession([text(document)], failOnToken);

  await expect(masking).rejects.toThrow("Credential scan failed");
});
