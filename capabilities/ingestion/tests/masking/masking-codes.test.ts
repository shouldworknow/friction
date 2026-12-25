import { describe, expect, test } from "vite-plus/test";
import { blocks, data, example, mask, maskSession, result, text } from "../../testing/masking.ts";

describe("an invitation code in a message", () => {
  test.for([
    "🌱 The invitation shows a join code of «PINE-83LQ-5JZA». Can anyone join?",
    'invite_code=«orchid». Invite code: "«maple»". Invitation code is `«SAND-4YK8»`, the join code was ‘«tulip»’',
    "join_code=«449812»&team=PUBLIC-4265, invite-code:  «WAVE.PINE»",
    "\"invitecode\": “«fern»”, 'join code' = «K9XQ»",
  ])("is masked after its label: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    "The join code differs from the public team ID WXYZ-7964.",
    "Join code: invalid. Invitation code is expired.",
    "The invite code field is required. The invitation code wasn't provided.",
    "Invite code HTTP 403. No code returned.",
    "Is the join code read-only? See the invitation code input-field.",
    "The join code MUST be provided. An invitation code is REQUIRED.",
    "Directory ID: PINE-83LQ-5JZA. Code: 778899. The rejoin code 4482",
    "The join code is [REDACTED], and join codex 4482",
  ])("isn't confused with a mention: %s", async (message) => {
    expect(await mask(message)).toBe(message);
  });
});

test("an invitation code in a field is masked, but not a public ID or a description", async () => {
  const previews = await maskSession(
    data({ inviteCode: "orchid", teamId: "WAVE-3481" }),
    result({ structuredContent: { join_code: 428156, publicCode: 671289 } }),
    text(String.raw`response {"invitation-code":"ALP\u0048A-84","traceId":"PINE-34"}`),
    data({ "join code": "not needed", inviteCode: "no", joinCodes: "WAVE-3481" }),
  );

  expect(previews).toEqual([
    '{"inviteCode":"[REDACTED]","teamId":"WAVE-3481"}',
    '{"structuredContent":{"join_code":"[REDACTED]","publicCode":671289}}',
    'response {"invitation-code":"[REDACTED]","traceId":"PINE-34"}',
    '{"join code":"not needed","inviteCode":"no","joinCodes":"WAVE-3481"}',
  ]);
});

describe("a one-time passcode in a message", () => {
  test.for([
    "Your one-time password (OTP) is «483597».",
    'Your 2FA code is **«957403»**. MFA code: "«378571»"',
    "Your authentication code is '«957402»'. The passcode was `«4836»`",
    "Your one-time code is ‘«4836»’, the SMS code “«4837»”",
    "OTP: «049572». Error code: 530128. TOTP=«049573», HOTP code «049574»",
    "Your one time password: «53194627», one_time_code: «53194628», onetimecode «53194629»",
    "One‑time code: **«038 496»**. One‐time passcode: «0384-0496». Error code: 038495.",
    "Sign-in code «704592», sign in code «704593», signin_code «704594», login-code «704595»",
    "«538241» is your verification code. Use '«118329»' as the one-time passcode in 90s.",
    "**«4571-0831»** is OTP, “«118 329»” is your login code",
  ])("is masked beside its label: %s", async (marked) => {
    const { input, masked } = example(marked);

    expect(await mask(input)).toBe(masked);
  });

  test.for([
    "OTP expired. Error code: 218417. The passcode is valid for 1200 seconds.",
    "Request 321375 timed out. OTP: disabled. Build code 470104. Code: 049572.",
    "I never received the one-time passcode. The error code is 053192.",
    "OTP: 123, OTP: 123456789, laptop 4482, OTP 4482nd, a4482 is your OTP",
  ])("isn't confused with another number: %s", async (message) => {
    expect(await mask(message)).toBe(message);
  });
});

test("a one-time passcode in a field is masked, but not nearby codes", async () => {
  const previews = await maskSession(
    data({ oneTimePasscode: "008531", otp: " 472801 ", errorCode: "008532", otpExpiresIn: 1200 }),
    result({ structuredContent: { otp: 429036, requestId: 429037 } }),
    text(String.raw`Trace {"verification_code":"032\u003889","status":"sent"}`),
    data({ otp: "sent 008533 today" }),
    blocks("One-time code:", "839274. Retry in 60 seconds."),
  );

  expect(previews).toEqual([
    '{"oneTimePasscode":"[REDACTED]","otp":" [REDACTED] ","errorCode":"008532","otpExpiresIn":1200}',
    '{"structuredContent":{"otp":"[REDACTED]","requestId":429037}}',
    'Trace {"verification_code":"[REDACTED]","status":"sent"}',
    '{"otp":"sent 008533 today"}',
    blocks("One-time code:", "[REDACTED]. Retry in 60 seconds.").input,
  ]);
});

const groupings = (digits: string, half = digits.length / 2) =>
  ["", " ", "\u00a0", "\u202f", "\u2010", "\u2011", "-"].map(
    (separator) => digits.slice(0, half) + separator + digits.slice(half),
  );

test.for([...groupings("401286"), ...groupings("45710831")])(
  "a passcode shown as %j is protected however its digits are grouped",
  async (code) => {
    const copies = groupings(code.replaceAll(/\D/g, ""));

    const previews = await maskSession(
      ...copies.map((copy) => text(`Echo ${copy}. HTTP 401.`)),
      data({ oneTimePassword: code }),
    );

    expect(previews).toEqual([
      ...copies.map(() => "Echo [REDACTED]. HTTP 401."),
      '{"oneTimePassword":"[REDACTED]"}',
    ]);
  },
);
