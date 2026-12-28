import { describe, expect, test } from "vite-plus/test";
import { example, mask, maskSession, text } from "../../testing/masking.ts";

describe("a credential after its label", () => {
  test.for([
    "AWS_SECRET_ACCESS_KEY=«demo_tide» failed",
    "auth=«demo_one» session_id=«demo_two»; API_KEY=«demo_three»&nextPageToken=abc",
    "https://host.invalid?access_token=«demo_tide»&limit=2",
    "api key: «demo_tide», private key: «demo_sail», session id: «demo_wave»",
    "SECRET_KEY=«demo_tide» DB_PASS=«demo_sail»",
    "Secret key: «demo_tide», AWS secret access key: «demo_sail»",
    "pre-shared key: «demo_tide», pre shared key: «demo_sail», preshared key: «demo_wave»",
    "password \t= \n «demo_tide»",
    "body {password:«demo_tide»}",
    "password=«*demo*tide»",
    "password=«demo_tide[1234]oops»; retry",
    "password=«[1234]demo_tide» retry",
    'body {"password":"«demo_tide»"',
    'password=«demo_tide»"[REDACTED]" 403',
    "passwordless, password expired, nextPageToken=abc",
  ])("ends where the value does: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    ["double quotes", 'password="«two words, one»" now'],
    ["escaped double quotes", String.raw`password="«demo\"tide»" now`],
    ["an escaped backslash", String.raw`password="«demo\\»" now`],
    ["a leading space", 'password="« demo tide»" now'],
    ["single quotes", "export OPENAI_API_KEY='«demo key»' now"],
    ["backticks", "password: `«two words»` now"],
    ["several backticks", "password=``«demo```tide»`` now"],
    ["Markdown emphasis", "password: *«demo»*, pwd: **«tide»**. secret: ***«sail»***"],
    ["a quoted label", `"password":"«demo_tide»" 'password':'«demo_sail»'`],
  ])("can be wrapped in %s", async ([, marked]) => {
    const { input, masked } = example(String(marked));

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    '"password=«demo_tide»"',
    "'password=«demo'tide»'",
    String.raw`"password=«demo\"tide»" now`,
    "Use `password=«demo_tide»`.",
    "Use *password=«demo_tide»*, not __password=«demo_sail»__",
    "**Password:** «demo_tide»",
    "**Password**: «demo_tide»",
    '"Password:" «demo_tide»',
    "'X-API-Key:' «demo_tide»",
    String.raw`"Authorization: «demo_tide\"»" localhost`,
    'curl -H "X-API-Key: «demo_tide!»" localhost',
    'curl -H"X-API-Key: «demo_tide»"|cat',
    "curl -H 'X-API-Key: «demo_tide»'|cat",
    'curl -H "Authorization: Bearer «demo_tide»" localhost',
  ])("can share its wrapping with the label: %s", async (marked) => {
    const { input, masked, secret } = example(marked);

    const previews = await maskSession(text(`echo ${secret}`), text(input));

    expect(previews).toEqual(["echo [REDACTED]", masked]);
  });
});

test.for(["`", "*", "**"])(
  "a long credential wrapped in %s is masked whole, and so are its copies",
  async (wrapper) => {
    const token = "demoTide7".repeat(200);
    const phrase = "demo tide ".repeat(200).trim();

    const previews = await maskSession(
      text(`Copied ${token} here`),
      text(`Session token: ${wrapper}${token}${wrapper}`),
      text(`Password: ${wrapper}${phrase}${wrapper} now`),
    );

    expect(previews).toEqual([
      "Copied [REDACTED] here",
      `Session token: ${wrapper}[REDACTED]${wrapper}`,
      `Password: ${wrapper}[REDACTED]${wrapper} now`,
    ]);
  },
);

test("an empty quoted value has nothing to mask", async () => {
  const input = `mysql --password "" --user public, password=''`;

  expect(await maskSession(text(input))).toEqual([input]);
});

describe("a credential after a command option", () => {
  test.for([
    "mysql --password «demo_tide» -u demo",
    "vercel deploy --token «demoTide7», then retry",
    "run --api-key  «demo,tide» | tee log",
    'run --client-secret \'«demo tide»\' --auth "«demo\\"sail»" now',
    "Use `mysql --password «demo_tide»`.",
    "mysql --password «tide» --user demo",
    "mysql --user demo --password «tide»",
    "mysql --password «tide» && retry",
    "mysql --password «tide»\nRetry",
    "mysql --password=«tide» --user demo",
    "psql --password «tide» production_db",
    "Run `psql -h db.invalid --password «tide» production` again",
    "PGUSER=demo psql --password «tide» production",
    "cd app && login --password «tide!»",
    "$ login --password «tide» production\nThen use --password first to log in",
  ])("is masked: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    "Pass the --password flag to log in, or --token instead.",
    "The --api-key option",
    "Without --token set, pass --password first. With --token both work.",
    "Then add --token again.",
    "Set --token.",
    "Use --password or --token to log in",
    "run --password --user demo",
    "run --token <token>, --token $TOKEN or --token ${TOKEN}",
    "run --with-token < token.txt && run --token | cat",
    "run --max-tokens 4096 --page-token-size 20",
    "a--password demo_tide",
    "pass --token again to retry",
    "mysql --password prompts for the password",
    "login --password fails sometimes",
    "handle --token parsing errors",
    "fix: handle --token parsing in_place",
    "error: option --token missing max_tokens",
    "src/cli.ts:12:  // --token overrides max_tokens",
    "2.3.0 drops --api-key support entirely",
    "it asked for --password twice today",
    "usage: login [--password PASSWORD] [--token YOUR_TOKEN]\n  --token string\n",
  ])("isn't confused with other uses of the option: %s", async (message) => {
    expect(await mask(message)).toBe(message);
  });

  test("is protected without the punctuation that ends its sentence", async () => {
    const previews = await maskSession(text("echo demo7 now"), text("Run login --token demo7."));

    expect(previews).toEqual(["echo [REDACTED] now", "Run login --token [REDACTED]"]);
  });
});

describe("a credential in a quoted argument", () => {
  test.for([
    'curl -H "X-API-Key: «demo,tide; sail» " localhost',
    "curl -d 'password=«demo tide»' localhost",
    'curl -d "password=«demo&tide»"',
    `curl -d "password='«demo tide»'" localhost`,
    'curl -d "password=«demo tide»&retry=2" localhost',
    'curl -d "password=«demo tide», user=sail" localhost',
    'curl -H "X-API-Key: «demo»; Accept: json" localhost',
    'curl -H "Set-Cookie: «sid=demo_tide»; Secure; Path=/" localhost',
  ])("ends at the quote or at the next assignment: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    'Failed: "Password: «demo_tide» is wrong. Retry in 5 minutes" now',
    'curl -d "password=«demo_tide» is wrong\nRetry',
    'curl -d "user=demo_sail&password=«demo_tide» wrong" localhost',
  ])("ends at the first space elsewhere: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test("is protected in copies with and without what follows it", async () => {
    const previews = await maskSession(
      text("Saw demo, then demo,tide"),
      text('curl -H "X-API-Key: demo,tide" localhost'),
    );

    expect(previews[0]).toBe("Saw [REDACTED], then [REDACTED]");
  });
});

describe("a value after its label", () => {
  test.for([
    ["a quote that never closes", 'password=demo_tide"', 'demo_tide"'],
    ["a quote that never opens", '"password":demo_tide"', 'demo_tide"'],
    ["mismatched quotes", "\"password=demo_tide'", "demo_tide'"],
    ["an escaped closing quote", String.raw`"password=demo_tide\"`, String.raw`demo_tide\"`],
    ["a number in brackets", "password=demo_tide[1234]", "demo_tide[1234]"],
    ["emphasis inside a word", "password=*demo*tide", "*demo*tide"],
  ])("includes %s", async ([, input, value]) => {
    expect(await maskSession(text(`echo ${value}`), text(String(input)))).toEqual([
      "echo [REDACTED]",
      String(input).replace(String(value), "[REDACTED]"),
    ]);
  });

  test.for(["[demo_tide]", "demo[1234]tide"])(
    "can hold brackets inside its quotes: %s",
    async (value) => {
      for (const label of ["password=", "Authorization: "]) {
        const previews = await maskSession(text(`echo ${value}`), text(`${label}"${value}"`));

        expect(previews[0]).toBe("echo [REDACTED]");
        expect(previews[1]).not.toContain("tide");
      }
    },
  );

  test.for(["password=demo_tide", "Paste Bearer demo_tide"])(
    "is protected with and without the punctuation that ends its sentence: %s",
    async (assignment) => {
      const previews = await maskSession(text("echo demo_tide now"), text(`${assignment}.`));

      expect(previews).toEqual([
        "echo [REDACTED] now",
        assignment.replace("demo_tide", "[REDACTED]"),
      ]);
    },
  );
});

test("punctuation inside the quotes around a credential belongs to it", async () => {
  const previews = await maskSession(
    text("echo demo_tide"),
    text('"X-API-Key: demo_tide!" localhost'),
  );

  expect(previews).toEqual(["echo demo_tide", '"X-API-Key: [REDACTED]" localhost']);
});

describe("an authorization header", () => {
  test.for([
    "Authorization: «demo_tide»",
    "Authorization: Bearer «demo_tide»",
    "Authorization: «demo:tide»\nRetry after 30s",
    "Authorization: Basic «demo:tide»",
    "Authorization: «Key: demo_tide»",
    "Authorization:\n«demo:tide»",
    'curl -H "Authorization: «demo:tide»" localhost',
    'Authorization: "«Bearer demo tide»"\nRetry after 30s',
    "Authorization: «Digest username=demo, response=tide»\nRetry after 30s",
    "Authorization: Bearer\n«demo_tide=»\nRetry after 30s",
    "Authorization:\nBearer «demo_tide»\nRetry after 30s",
    "Authorization:\nBearer\n«demo_tide»\nRetry after 30s",
    "Proxy-Authorization: Basic\r\n  «ZGVtbzp0aWRl»\nRetry after 30s",
    "Authorization:\nAuthorization: Bearer\n«demo_tide»\nRetry after 30s",
  ])("loses only its value: %j", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    "Authorization: Bearer «HEAD»\r\n\t«TAIL=»\r\n  Warning: quota exceeded",
    "Authorization: Bearer «demo_tide  »\n  «a+b/c.d~e-f==» (response 401)",
    'Authorization: "«demo tide»"\n  «TAIL»\nWarning: retry',
    "Authorization: Bearer «HEAD»\n\n  «TAIL»",
  ])("can continue on an indented line: %j", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test("doesn't mistake a value that looks like a label for the next header", async () => {
    const preview = await mask("Authorization: Bearer\ndemo-tide-token=\nRetry after 30s");

    expect(preview).not.toContain("demo-tide");
    expect(preview).toContain("after 30s");
  });

  test.for(["Authorization:", "Authorization: Bearer", "Authorization:\nBearer", "Cookie:"])(
    "that is unfinished can't hide the credential after it: %j",
    async (header) => {
      for (const value of ["\ndemo_tide", ' "a\ndemo_tide"']) {
        const preview = await mask(`${header}\nX-API-Key:${value}\nRetry`);

        expect(preview).not.toContain("demo_tide");
        expect(preview).toContain("Retry");
      }
    },
  );
});

describe("a token in a sentence", () => {
  test.for([
    "Paste bearer «a+b/c.d~e-f==» and retry",
    "Paste Bearer\n«demo_tide»\nand retry",
    "Use basic «ZGVtbzp0aWRlMQ==» and retry",
    "Use Basic «dXNlcjpwYXNz» and retry",
    "Payment plan Basic included",
    "Payment plan Basic\nWarning: quota exceeded",
  ])("is masked after its scheme, but a plan's name isn't one: %j", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });
});

describe("personal information", () => {
  test.for([
    "Ask «one+lead@example.org», «A.B%c-d@mail.example.ORG» or a@b",
    "mailto:«alex@example.invalid»",
    "Read «/Users/demo/plan» and «/home/demo/plan»",
    String.raw`Read «C:\Users\demo\plan.txt» and «d:/Users/demo/plan»`,
    "Read '«~/plan»', \"«~/sail»\" or <«~/tide»>",
    "Read /usr/share/plan and /var/home",
  ])("is masked, but not what resembles it: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test("a login in a link isn't an email address, and its password is protected on its own", async () => {
    const previews = await maskSession(
      text("Copied demo_tide"),
      text("postgres://demo:demo_tide@db.invalid/main"),
    );

    expect(previews).toEqual(["Copied [REDACTED]", "postgres://[REDACTED]@db.invalid/main"]);
  });
});

test("a credential after a word of four mebibytes still masks earlier copies", async () => {
  const word = "a".repeat(4 * 1024 * 1024);

  const previews = await maskSession(text("demo_tide"), text(`${word} password=demo_tide`));

  expect(previews).toEqual(["[REDACTED]", `${word} password=[REDACTED]`]);
});

describe("the login of a curl command", () => {
  test.each([
    "curl -u «svc:mypassword» https://host.invalid",
    "curl -u«svc:Test-6Lf» https://host.invalid",
    'curl -s "https://host.invalid?a=1&b=2" --user "«svc:my secret; pw»" -v',
    "curl --user='«svc:fake-1a2b!»' https://host.invalid",
    "$ curl https://host.invalid \\\n  -H 'Accept: text/html' \\\n  -u «svc:your_token_x»",
    "Run `curl -u «svc:example-Kq82»` again",
  ])("is masked: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.each([
    "curl -u $USER:$PASSWORD https://host.invalid",
    'curl -u "svc:${API_PASSWORD}" https://host.invalid',
    "curl -u <user>:<password> https://host.invalid",
    "curl -u user:password https://host.invalid",
    "curl -u svc https://host.invalid",
    "curl -O https://host.invalid; docker run -u 1000:1000 app",
    "curl https://host.invalid\ndocker run -u 1000:1000 app",
  ])("stays visible without a password of its own: %s", async (command) => {
    expect(await mask(command)).toBe(command);
  });
});
