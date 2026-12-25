import { expect, test } from "vite-plus/test";
import {
  findVisible,
  generateSecret,
  identifications,
  readings,
  repeat,
} from "../testing/generated-secrets.ts";
import { mask, maskSession, text } from "../testing/masking.ts";

const secretsPerPlace = 25;

test.for(identifications)(
  "a secret found in $place appears nowhere, however the session repeats it",
  async ({ place, characters, identify }) => {
    for (let run = 0; run < secretsPerPlace; run++) {
      const secret = generateSecret(characters, `${place}/${run}`);

      expect(await findVisible(secret, identify(secret))).toEqual([]);
    }
  },
);

test("every repeated form of a secret could be read if it weren't masked", () => {
  const secret = 'demo\n"tide\\🔐"';

  for (const copy of repeat(secret))
    expect(readings(copy).filter((reading) => reading.includes(secret))).not.toEqual([]);
});

// Known leaks. These stay visible until the masking rules change.
test.fails.each([
  ["a command option before it", "mysql --password demo_tide -u demo", "demo_tide"],
  ["a user and password as the whole header", "Authorization: demo:tide", "demo:tide"],
  ["a comma in a quoted header", 'curl -H "X-API-Key: demo,tide" localhost', "tide"],
  ["a space in a quoted assignment", 'curl -d "password=demo tide" localhost', "tide"],
])("a credential with %s is masked whole", async (_, message, visible) => {
  expect(await mask(message)).not.toContain(visible);
});

test.fails.each([
  ["quoted with an escape", String.raw`password="demo\"tide"`, 'Saw demo"tide'],
  ["repeated in JSON that was cut off", `password='demo"tide'`, String.raw`{"note":"demo\"tide`],
])("a credential %s is masked in its copies", async (_, message, copy) => {
  const [preview] = await maskSession(text(copy), text(message));

  expect(preview).not.toContain("tide");
});
