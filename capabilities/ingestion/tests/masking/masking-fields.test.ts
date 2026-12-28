import { describe, expect, test } from "vite-plus/test";
import { blocks, data, example, mask, maskSession, result, text } from "../../testing/masking.ts";

describe("a field's name", () => {
  test.for([
    "auth",
    "jwt",
    "cookies",
    "credential",
    "credentials",
    "pwd",
    "bearer",
    "sessionId",
    "session_id",
    "accessToken",
    "GITHUB_TOKEN",
    "Proxy-Authorization",
    "authentication",
    "password",
    "passwd",
    "passphrase",
    "X-API-Key",
    "privateKey",
    "preSharedKey",
    "client_secret",
    "aws_secret_access_key",
    "accessKeyId",
  ])("%s marks its value as a credential", async (name) => {
    expect(await maskSession(data({ [name]: "demo_tide", id: "public" }))).toEqual([
      JSON.stringify({ [name]: "[REDACTED]", id: "public" }),
    ]);
  });

  test.for([
    "nextPageToken",
    "continuationToken",
    "max_tokens",
    "passwordHint",
    "secretary",
    "author",
    "cookiePolicy",
    "authenticationMethod",
    "signature",
    "publicCode",
  ])("%s only resembles a credential", async (name) => {
    const field = data({ [name]: "public" });

    expect(await maskSession(field)).toEqual([field.input]);
  });
});

describe("the ending of a field's name", () => {
  test.for([
    "secret_key",
    "DJANGO_SECRET_KEY",
    "awsSecretKey",
    "ACCESS_KEY",
    "awsAccessKey",
    "PUBLIC_API_SECRET_KEY",
    "PUBLIC_SITE_AUTH_KEY",
    "REPUBLIC_SECRET_KEY",
    "signing-key",
    "ENCRYPTION_KEY",
    "masterKey",
    "TS_AUTH_KEY",
    "DB_PASS",
    "MYSQL_PASS",
    "smtpPass",
    "PRIVATE_KEY_PEM",
    "API_KEY_VALUE",
    "PASSWORD_BASE64",
    "privateKeyPem",
    "CREDENTIALS_JSON",
    "SESSION_COOKIE",
    "session_cookie",
    "sessionCookie",
    "secure-cookie",
    "session_cookies",
    "SESSION_COOKIE_VALUE",
  ])("in %s marks its value as a credential", async (name) => {
    expect(await maskSession(data({ [name]: "demo_tide" }))).toEqual([
      JSON.stringify({ [name]: "[REDACTED]" }),
    ]);
  });

  test.for([
    "next_page_token_value",
    "auth.json",
    "credentials.json",
    "token.json",
    "publicSigningKey",
    "PUBLIC_KEY_PEM",
    "primaryKey",
    "accesskey",
    "accessKey",
    "pass",
    "bypass",
    "first_pass",
    "login_pass",
    "auth_pass",
    "proxy_pass",
    "value",
    "base64Value",
    "accept_cookies",
    "third_party_cookies",
    "num_cookies",
    "session_cookie_name",
  ])("in %s only resembles a credential's", async (name) => {
    const field = data({ [name]: "public" });

    expect(await maskSession(field)).toEqual([field.input]);
  });
});

test("authentication marks every value inside it as a possible credential", async () => {
  const previews = await maskSession(
    data({ authentication: { value: "demo_tide", nested: ["demo_sail"] }, id: "public" }),
    text("Then demo_tide"),
  );

  expect(previews).toEqual([
    '{"authentication":{"value":"[REDACTED]","nested":["[REDACTED]"]},"id":"public"}',
    "Then [REDACTED]",
  ]);
});

describe("a label next to a value", () => {
  test.for(["name", "key"])("can be its %s", async (label) => {
    const headers = [
      { [label]: "X-API-Key", value: "demo_tide" },
      { value: "demo_sail", [label]: "X-API-Key" },
      { [label]: "Accept", value: "application/json" },
    ];
    const masked = JSON.stringify(headers).replaceAll(/demo_\w+/g, "[REDACTED]");

    expect(await maskSession(data(headers))).toEqual([masked]);
    expect(await mask(JSON.stringify(headers))).toBe(masked);
  });

  test.for([
    '{"name":"password","key":"Database","value":"«demo_tide»"}',
    '{"name":"Database","key":"password","value":"«demo_tide»"}',
    '{"key":"password","name":"Database","value":"«demo_tide»"}',
    '{"key":"Database","name":"otp","value":"«048261»"}',
    '{"key":"otp","name":"Database","value":"«048261»"}',
  ])("masks it if any of them names a secret: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await maskSession({ kind: "data", input })).toEqual([masked]);
    expect(await mask(input)).toBe(masked);
  });
});

describe("a list item after a command option", () => {
  test.for([
    '["mysql","--password","«demo_tide»","--user","public"]',
    '["--API-Key","«demo tide»"]',
    '["--token","«tide»","public"]',
    '["--token","«$demo!»"]',
    '["--authorization","«Bearer demo_tide»"]',
    '["--otp","«048261»","--retries","048262"]',
  ])("is masked if the option names a secret: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await maskSession({ kind: "data", input })).toEqual([masked]);
    expect(await mask(`Failed ${input} now`)).toBe(`Failed ${masked} now`);
  });

  test.for([
    '["--password","--token","-u","public"]',
    '["--token","$TOKEN","--token","${token}","--token","<token>","--token","YOUR_TOKEN"]',
    '["--token","string","--password","password"]',
    '["password","public","--max-tokens","4096","see --password","public"]',
    '["--password",["public"],"--token",{"id":"public"},"--token",true]',
  ])("isn't confused with other lists: %s", async (input) => {
    expect(await maskSession({ kind: "data", input }, text(input))).toEqual([input, input]);
  });

  test.for(["428156", "9007199254740993"])("can be the number %s", async (number) => {
    const input = `["--password",${number}]`;

    const previews = await maskSession({ kind: "data", input }, text(`Saw ${number}`));

    expect(previews).toEqual(['["--password","[REDACTED]"]', "Saw [REDACTED]"]);
    expect(await mask(`Failed ${input}`)).toBe("Failed [OMITTED]");
  });
});

describe("a list item after a command option", () => {
  test.for([
    '["mysql","--password","«demo_tide»","--user","public"]',
    '["--API-Key","«demo tide»"]',
    '["--token","«tide»","public"]',
    '["--token","«$demo!»"]',
    '["--authorization","«Bearer demo_tide»"]',
    '["--otp","«048261»","--retries","048262"]',
  ])("is masked if the option names a secret: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await maskSession({ kind: "data", input })).toEqual([masked]);
    expect(await mask(`Failed ${input} now`)).toBe(`Failed ${masked} now`);
  });

  test.for([
    '["--password","--token","-u","public"]',
    '["--token","$TOKEN","--token","${token}","--token","<token>","--token","YOUR_TOKEN"]',
    '["--token","string","--password","password"]',
    '["password","public","--max-tokens","4096","see --password","public"]',
    '["--password",["public"],"--token",{"id":"public"},"--token",true]',
  ])("isn't confused with other lists: %s", async (input) => {
    expect(await maskSession({ kind: "data", input }, text(input))).toEqual([input, input]);
  });

  test.for(["428156", "9007199254740993"])("can be the number %s", async (number) => {
    const input = `["--password",${number}]`;

    const previews = await maskSession({ kind: "data", input }, text(`Saw ${number}`));

    expect(previews).toEqual(['["--password","[REDACTED]"]', "Saw [REDACTED]"]);
    expect(await mask(`Failed ${input}`)).toBe("Failed [OMITTED]");
  });
});

test("everything inside a credential field is masked", async () => {
  const input = data({
    credentials: { user: ["demo_tide", { other: "demo_sail" }] },
    password: { password: "demo_wave" },
    id: "public",
  });

  expect(await maskSession(input)).toEqual([
    '{"credentials":{"user":["[REDACTED]",{"other":"[REDACTED]"}]},"password":{"password":"[REDACTED]"},"id":"public"}',
  ]);
});

test("a header inside a credential field still protects its own value", async () => {
  const credentials = {
    Authorization: "Bearer demo_tide",
    headers: [{ name: "cookie", value: "sid=demo_sail" }],
    "Set-Cookie": { value: "sid=demo_wave; Path=/private; Secure" },
  };

  const previews = await maskSession(
    data({ credentials }),
    text(JSON.stringify({ credentials })),
    text("demo_tide demo_sail demo_wave"),
  );

  const masked = JSON.stringify({
    credentials: {
      Authorization: "[REDACTED]",
      headers: [{ name: "[REDACTED]", value: "[REDACTED]" }],
      "Set-Cookie": { value: "[REDACTED]" },
    },
  });
  expect(previews).toEqual([masked, masked, "[REDACTED] [REDACTED] [REDACTED]"]);
});

test.for(["Basic", "bearer"])(
  "the scheme isn't part of an authorization's %s value",
  async (scheme) => {
    const previews = await maskSession(
      data({ Authorization: { value: `${scheme} demo_tide` } }),
      text(`demo_tide, not ${scheme}`),
    );

    expect(previews).toEqual([
      '{"Authorization":{"value":"[REDACTED]"}}',
      `[REDACTED], not ${scheme}`,
    ]);
  },
);

describe("a number", () => {
  test("is masked in a credential field, and nearby numbers keep every digit", async () => {
    const input = '{"password":123456,"id":9007199254740993}';

    expect(await maskSession({ kind: "data", input })).toEqual([
      '{"password":"[REDACTED]","id":9007199254740993}',
    ]);
  });

  test("that might be a credential is replaced in a message without breaking its JSON", async () => {
    const document = '{"authentication":758294,"id":9007199254740993}';
    const masked = document.replace("758294", '"[REDACTED]"');

    expect(await mask(`response ${document}`)).toBe(`response ${masked}`);
    expect(await mask(`request ${JSON.stringify(document)}`)).toBe(
      `request ${JSON.stringify(masked)}`,
    );
  });

  test("that is a credential omits the whole document in a message", async () => {
    expect(await mask('Error: {"password":123456} after retry')).toBe(
      "Error: [OMITTED] after retry",
    );
  });

  test("still protects the copies of everything in a document that was omitted", async () => {
    const previews = await maskSession(
      text('{"password":123456,"token":"demo_tide"}'),
      text("123456 demo_tide"),
    );

    expect(previews).toEqual(["[OMITTED]", "[REDACTED] [REDACTED]"]);
  });
});

describe("what a session keeps", () => {
  test("empty, true and missing values stay, even in a credential field", async () => {
    const input = data({ password: "", token: null, secret: true, list: [], object: {} });

    expect(await maskSession(input)).toEqual([input.input]);
  });

  test("names that look the same once masked keep their values apart", async () => {
    const previews = await maskSession(
      data({ "a@example.org": 1, "b@example.org": 2, "[REDACTED]": 3 }),
    );

    expect(previews).toEqual(['{"[REDACTED]":1,"[REDACTED] 2":2,"[REDACTED] 3":3}']);
  });
});

test("structured data that can't be read is refused without quoting it", async () => {
  const reading = maskSession({ kind: "data", input: '{"example":demo_tide}' });

  await expect(reading).rejects.toThrow(/^Invalid structured Record$/);
});

test("only text blocks are read together", async () => {
  const content = [
    { type: "text", text: "same" },
    { type: "Text", text: "Authorization: Bearer" },
    null,
    { type: "image" },
    { text: "ignored" },
    { type: "resource", text: "ignored" },
    { type: "text", text: "demo_tide" },
  ];

  const [masked] = await maskSession(result({ content }));

  expect(masked).toBe(result({ content }).input.replace("demo_tide", "[REDACTED]"));
});

test("a credential in the block after its label is masked, but not the blocks that follow", async () => {
  const previews = await maskSession(
    blocks("token=", "demo_tide", "Payment plan Basic"),
    blocks('{"name":"Authorization",', '"value":"demo_sail"}', "Warning: quota exceeded"),
  );

  expect(previews).toEqual([
    blocks("token=", "[REDACTED]", "Payment plan Basic").input,
    blocks('{"name":"Authorization",', '"value":"[REDACTED]"}', "Warning: quota exceeded").input,
  ]);
});
