import { expect, test } from "vite-plus/test";
import { redactSession } from "../../operations/redaction/index.ts";
import { data, example, findNothing, mask, maskSession } from "../../testing/masking.ts";

const url = "https://host.invalid";

test.each([
  `curl -u «svc:my-secret-pw» ${url}`,
  `curl -u«svc:my-secret-pw» ${url}`,
  `curl -sSfu «svc:my-secret-pw» ${url}`,
  `curl --user=«svc:my-secret-pw» ${url}`,
  `curl --user "«svc:my secret; pw»" ${url}`,
  `curl --user='«svc:my-secret-pw»' ${url}`,
  `curl -u «svc:"my secret pw"» ${url}`,
  `curl -u "«:my-secret-pw»" ${url}`,
  `curl "-u" "«svc:my-secret-pw»" ${url}`,
  `curl '-u' '«svc:my-secret-pw»' ${url}`,
  `curl "-u" «svc:my-secret-pw» ${url}`,
  `curl -u «svc:Password» ${url}`,
])("the login of a curl command is masked however it's written: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test.each([
  `curl -H "Content-Type: application/json; charset=utf-8" -u «svc:my-secret-pw» ${url}`,
  `curl -s '${url}?q=a|b&c=d' -u «svc:my-secret-pw»`,
  `curl ${url}?a=1&b=2 -u «svc:my-secret-pw»`,
  `curl -d "{\\"a\\": \\"b;c\\"}" -u «svc:my-secret-pw»`,
  `curl -d '{\n  "name": "x"\n}' -u «svc:my-secret-pw»`,
  `curl -d '${"word ".repeat(1000)}' -u «svc:my-secret-pw»`,
  `curl ${url} \\\n  -H 'Accept: text/html' \\\r\n  -u «svc:my-secret-pw»`,
  `curl ${url} \`\n  -u «svc:my-secret-pw»`,
  `curl ${url}\n  -u «svc:my-secret-pw»`,
  `curl -H "X-Id: $(uuidgen)" -H X-Day:$(date +%F) -u «svc:my-secret-pw»`,
  `curl -d '{"id":"'"$ID"'"}' -u «svc:my-secret-pw»`,
  `curl -d '{"q":"it'\\''s"}' -u «svc:my-secret-pw»`,
  `curl "$BASE"'/x' -u «svc:my-secret-pw»`,
  `curl ${url}/"$ID" -u «svc:my-secret-pw»`,
  `curl -H "X: $(jq -r ".a" f)" -u «svc:my-secret-pw»`,
  `curl ${url}?t=$(echo $(cat f)) -u «svc:my-secret-pw»`,
  `curl ${url}?t=\`date\` -u «svc:my-secret-pw»`,
  `curl -d @<(jq -n '{a:1}') -u «svc:my-secret-pw»`,
  `curl -d "$(cat <<'EOF'\n{"a": "b"}\nEOF\n)" -u «svc:my-secret-pw»`,
  `curl -H "Accept: text/html" {{baseUrl}}/items -u «svc:my-secret-pw» -H "X-Trace: 1"`,
  `curl -H "Accept: text/html" [::1]:80 -u «svc:my-secret-pw» -d "x"`,
  `curl -A curl/8 ${url} -u «svc:my-secret-pw»`,
])("whatever comes before the login doesn't hide it: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test.each([
  `Run \`curl -u «svc:my-secret-pw»\` again`,
  `Run "curl -u «svc:my-secret-pw»" or "make login"`,
  `bash -c "cd app && curl -u \\"«svc:my-secret-pw»\\" ${url}"`,
  `bash -c "curl -b \\"a=1; b=2\\" -u «svc:my-secret-pw» ${url}"`,
  `ID=$(curl -u «svc:my-secret-pw») && echo`,
  `Try curl -u «svc:my-secret-pw», then retry`,
])("the login ends where the command does: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test("the login of a command in JSON is masked", async () => {
  const command = `curl -b "a=1; b=2" --user "svc:my-secret-pw" ${url}`;

  expect(await maskSession(data({ command }))).toEqual([
    JSON.stringify({ command: `curl -b "a=1; b=2" --user "[REDACTED]" ${url}` }),
  ]);
});

test.each([
  `curl -u $USER:$PASSWORD ${url}`,
  `curl -u "svc:\${API_PASSWORD}" ${url}`,
  `curl -u svc:"$PASSWORD" ${url}`,
  `curl -u svc:$(cat password) ${url}`,
  `curl -u <user>:<password> ${url}`,
  `Pass it as curl -u user:password.`,
  `curl -u svc ${url}`,
  `curl -u`,
])("a login without a password of its own stays visible: %s", async (command) => {
  expect(await mask(command)).toBe(command);
});

const listed = [
  `["curl", "-s", "${url}", "-u", "«svc:my-secret-pw»"]`,
  `["curl","--user","«svc:Zk8vQ2mL9xRt4»","${url}"]`,
  `["/usr/bin/curl", "-u«svc:my-secret-pw»", "--user=«dev:my-secret-pw»"]`,
  `{"command": [\n  "curl",\n  "-u",\n  "«svc:my \\"secret\\" pw»"\n]}`,
  `["curl", "-H", "X-Acme-Key: «my-secret-value»", "--header=X-Key: «my-secret-key»"]`,
  `{"command": "curl", "args": ["-u", "«svc:my-secret-pw»", "-H", 1]}`,
];

test.each([
  ...listed,
  `subprocess.run(['curl', '-u', '«svc:my-secret-pw»', url])`,
  `subprocess.run(("curl", "-u", "«svc:my-secret-pw»"), check=True)`,
  `execFile("curl", ["-u", "«svc:my-secret-pw»", url])`,
  `run(["curl", "-u", f"«svc:my-secret-pw»", url])`,
  `command:\n  - curl\n  - -u\n  - «svc:my-secret-pw»\n  - ${url}`,
  `command:\n  - "curl"\n  - "--user"\n  - "«svc:my-secret-pw»"`,
])("the login of a curl command given as a list is masked: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test.each(listed)("the login of such a list is masked in a tool's input: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await maskSession({ kind: "data", input })).toEqual([JSON.stringify(JSON.parse(masked))]);
});

test("a key that an item repeats is recognized where the header has it", async () => {
  const list = ["curl", "-H", "X-Key: 1a-2b-3c-4d (not x1a-2b-3c-4d)"];

  const { fields } = await redactSession([data(list)], findNothing);

  expect(fields[0]?.redactions[0]).toMatchObject({ start: 7, reason: "Credential in context" });
});

test.each([
  `["curl", "-u", "$USER:$PASSWORD", "${url}"]`,
  `["curl", "-u", "svc", "${url}"]`,
  `["curl", "-H", "X-Acme-Key: undefined", "-H", "Accept: text/html"]`,
  `["docker", "run", "-u", "app:staff-group"]`,
  `{"name":"curl","notes":["Release 8\\n-url: fixed\\n+url: ok\\nMore notes"]}`,
  `spawn("curl",["-u",user,"-H","Accept: x"],{timeout:5000})`,
])("a list without a login of its own stays visible: %s", async (command) => {
  expect(await mask(command)).toBe(command);
});

test.each([
  `curl -O ${url} && docker run -u 1000:1000 app`,
  `curl -O ${url} && date -u +%Y-%m-%dT%H:%M:%SZ`,
])("another command's option isn't a login: %s", async (command) => {
  expect(await mask(command)).toBe(command);
});

test("an option long after a curl command isn't curl's", async () => {
  const session = `curl ${url}\n${"Compiled a file\n".repeat(20)}chown -u svc:staff-group`;

  expect(await mask(session)).toBe(session);
});

test.each([
  `curl -H "X-Functions-Key: «test_9f8e7d6c»" ${url}`,
  `curl -s ${url} --header 'x-acme-key: «my-secret-value»'`,
  `curl -H "Key: «fake-1a2b3c»" ${url}`,
  `curl -d '{"id":"'"$ID"'"}' -H \\"X-Key: «my-secret-value»\\"`,
])("the key in a header of a curl command is masked: %s", async (marked) => {
  const { input, masked } = example(marked);

  expect(await mask(input)).toBe(masked);
});

test.each([
  `curl -H "X-Acme-Key: $ACME_KEY" ${url}`,
  `curl -H "X-Acme-Key: undefined" ${url}`,
  `curl -H "X-Acme-Key: YOUR_KEY" ${url}`,
  `curl -H "X-Acme-Key: xxxxxxxxxxxx" ${url}`,
  `curl -H "Accept: application/json" ${url}`,
  `Send -H "X-Acme-Key: my-secret-value"`,
])(
  "a header without a key of its own, or outside of a command, stays visible: %s",
  async (command) => {
    expect(await mask(command)).toBe(command);
  },
);
