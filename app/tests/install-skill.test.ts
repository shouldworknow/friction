import realFs, {
  realpathSync,
  rmSync,
  renameSync,
  mkdirSync,
  symlinkSync,
  unlinkSync,
  cpSync,
  writeFileSync,
  statSync,
  existsSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, test, vi, afterEach } from "vite-plus/test";
import { installSkill } from "@friction/cli/testing";
import { skillBundle as bundle } from "../assembly/cli.ts";
import { executeCli } from "../entrypoints/cli.ts";

// Intervene at the directory swap to exercise failures that ordinary files cannot trigger reliably.
vi.mock(import("node:fs"), async (importOriginal) => {
  const fs = await importOriginal();
  return {
    ...fs,
    rmSync: vi.fn<typeof fs.rmSync>(fs.rmSync),
    renameSync: vi.fn<typeof fs.renameSync>(fs.renameSync),
  };
});

const name = "friction-investigate";
const files = ["SKILL.md", "agents/openai.yaml"];
function fixture() {
  const local = mkdtempDisposableSync(join(tmpdir(), "friction-skill-"));
  const home = join(local.path, "custom codex");
  const destination = join(home, "skills", name);
  vi.stubEnv("HOME", local.path);
  vi.stubEnv("CODEX_HOME", home);
  const command = (...args: string[]) => executeCli(join(local.path, "postgres"), args, local.path);
  const setup = (...args: string[]) => Effect.runPromise(command("setup", "codex", ...args));
  return {
    root: local.path,
    home,
    destination,
    command,
    setup,
    [Symbol.dispose]: () => local[Symbol.dispose](),
  };
}
afterEach(() => vi.unstubAllEnvs());

test("offline setup advertises the skill and installs the bundle only on request", async () => {
  using local = fixture();
  const instructions = await local.setup();
  expect(existsSync(local.home)).toBe(false);
  expect(instructions).toContain(join(local.home, "config.toml"));
  const install = instructions
    .split("\n")
    .find((line) => line.includes("cli.ts' setup codex --install-skill"));
  expect(install).toContain(`CODEX_HOME='${local.home}'`);
  const result = await local.setup("--install-skill", "--client", "review");
  expect(result).toContain("mcp headers --client review");
  expect(result).toContain("workspace current");
  expect(result).toContain("access status review");
  expect(result).toContain("Installed");
  expect(result).toContain(local.destination);
  expect(result).toContain("$friction-investigate");
  for (const file of files)
    expect(readFileSync(join(local.destination, file))).toEqual(readFileSync(join(bundle, file)));
  const skill = readFileSync(join(local.destination, "SKILL.md"), "utf8");
  expect(skill).toContain("setup codex");
  expect(skill).not.toContain("access status codex");
  expect(readdirSync(local.home)).toEqual(["skills"]);
});

test("setup uses the same physical Codex home for config, instructions and installation", async () => {
  using local = fixture();
  const link = join(local.root, "link");
  const target = join(local.home, "target");
  mkdirSync(target, { recursive: true });
  symlinkSync(target, link);
  const config = join(local.home, "config.toml");
  writeFileSync(config, "# existing configuration");
  vi.stubEnv("CODEX_HOME", link + "/..");
  const instructions = await local.setup("--client", "review");
  const home = realpathSync(local.home);
  expect(instructions).toContain(join(home, "config.toml"));
  expect(instructions).toContain(`CODEX_HOME='${home}'`);
  await local.setup("--install-skill");
  expect(existsSync(local.destination)).toBe(true);
  expect(readFileSync(config, "utf8")).toBe("# existing configuration");
  expect(existsSync(join(local.root, "skills"))).toBe(false);
});

test("a repeat is a no-op and a new bundle replaces an unmodified installation offline", async () => {
  using local = fixture();
  const previous = olderBundle(local.root);
  writeFileSync(join(previous, "agents/openai.yaml"), "Earlier metadata");
  await Effect.runPromise(installSkill(previous));
  expect(readFileSync(join(local.destination, "SKILL.md"), "utf8")).toBe("Earlier instructions");
  const result = await local.setup("--install-skill");
  expect(result).toContain("Updated");
  for (const file of files)
    expect(readFileSync(join(local.destination, file))).toEqual(readFileSync(join(bundle, file)));
  const before = statSync(local.destination);
  expect(await local.setup("--install-skill")).toContain("up to date");
  expect(statSync(local.destination).ino).toBe(before.ino);
  expect(readdirSync(join(local.home, "skills"))).toEqual([name]);
});

function olderBundle(root: string) {
  const previous = join(root, "old");
  cpSync(bundle, previous, { recursive: true });
  writeFileSync(join(previous, "SKILL.md"), "Earlier instructions");
  return previous;
}

test.each(["SKILL.md", "agents/openai.yaml", "notes.md", ".friction-install.json"])(
  "preserves local changes to %s and offers a recovery path",
  async (file) => {
    using local = fixture();
    await Effect.runPromise(installSkill(olderBundle(local.root)));
    const path = join(local.destination, file);
    writeFileSync(path, "private customization");
    const main = join(local.destination, "SKILL.md");
    const before = readFileSync(main);
    const error = await Effect.runPromise(
      Effect.flip(local.command("setup", "codex", "--install-skill")),
    );
    expect(error).toContain(local.destination);
    expect(error).toMatch(/move.*outside.*skills/i);
    expect(error).not.toContain("private customization");
    expect(readFileSync(path, "utf8")).toBe("private customization");
    expect(readFileSync(main)).toEqual(before);
  },
);

test("preserves an installation with a missing file", async () => {
  using local = fixture();
  await Effect.runPromise(installSkill(olderBundle(local.root)));
  const path = join(local.destination, "agents/openai.yaml");
  unlinkSync(path);
  await expect(local.setup("--install-skill")).rejects.toMatch(/move.*outside.*skills/i);
  expect(existsSync(path)).toBe(false);
});

test("keeps an unfamiliar directory and never adopts an identical unmanaged copy", async () => {
  using local = fixture();
  mkdirSync(local.destination, { recursive: true });
  await expect(local.setup("--install-skill")).rejects.toMatch(/move.*outside.*skills/i);
  expect(readdirSync(local.destination)).toEqual([]);
  cpSync(bundle, local.destination, { recursive: true });
  expect(await local.setup("--install-skill")).toContain("up to date");
  expect(readdirSync(local.destination).toSorted()).toEqual(["SKILL.md", "agents"]);
  await expect(Effect.runPromise(installSkill(olderBundle(local.root)))).rejects.toMatch(
    /move.*outside.*skills/i,
  );
});

test("a symlink replacing metadata is preserved even if its contents match the original", async () => {
  using local = fixture();
  const previous = olderBundle(local.root);
  await Effect.runPromise(installSkill(previous));
  const path = join(local.destination, "agents/openai.yaml");
  unlinkSync(path);
  symlinkSync(join(previous, "agents/openai.yaml"), path);
  await expect(local.setup("--install-skill")).rejects.toMatch(/move.*outside.*skills/i);
  expect(readFileSync(join(local.destination, "SKILL.md"), "utf8")).toBe("Earlier instructions");
});

test("never follows a linked skills directory to write elsewhere", async () => {
  using local = fixture();
  const elsewhere = join(local.root, "elsewhere");
  mkdirSync(elsewhere);
  mkdirSync(local.home);
  symlinkSync(elsewhere, join(local.home, "skills"));
  await expect(local.setup("--install-skill")).rejects.toMatch(/link/i);
  expect(readdirSync(elsewhere)).toEqual([]);
});

test("respects an in-progress or interrupted installation and points to its recovery copy", async () => {
  using local = fixture();
  const work = join(local.home, "skills", "." + name + ".install");
  const recovery = join(work, "previous");
  mkdirSync(recovery, { recursive: true });
  writeFileSync(join(recovery, "SKILL.md"), "unpublished");
  await expect(local.setup("--install-skill")).rejects.toMatch(/outside.*skills/i);
  await expect(local.setup("--install-skill")).rejects.toContain(work);
  expect(readFileSync(join(recovery, "SKILL.md"), "utf8")).toBe("unpublished");
  expect(existsSync(local.destination)).toBe(false);
});

test("restores a local edit made just as setup replaces an older installation", async () => {
  using local = fixture();
  await Effect.runPromise(installSkill(olderBundle(local.root)));
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    writeFileSync(join(local.destination, "SKILL.md"), "edited during setup");
    realFs.renameSync(from, to);
  });
  await expect(local.setup("--install-skill")).rejects.toContain("changed during setup");
  expect(readFileSync(join(local.destination, "SKILL.md"), "utf8")).toBe("edited during setup");
  expect(readdirSync(join(local.home, "skills"))).toEqual([name]);
});

test("identifies the recovery copy if a new file blocks rollback", async () => {
  using local = fixture();
  await Effect.runPromise(installSkill(olderBundle(local.root)));
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    realFs.renameSync(from, to);
    writeFileSync(local.destination, "concurrent file");
  });
  const recovery = join(local.home, "skills", "." + name + ".install", "previous");
  await expect(local.setup("--install-skill")).rejects.toContain(recovery);
  expect(readFileSync(local.destination, "utf8")).toBe("concurrent file");
  expect(readFileSync(join(recovery, "SKILL.md"), "utf8")).toBe("Earlier instructions");
});

test("reports a completed update even if cleanup fails", async () => {
  using local = fixture();
  await Effect.runPromise(installSkill(olderBundle(local.root)));
  vi.mocked(rmSync).mockImplementationOnce(() => {
    throw new Error("Cannot remove");
  });
  const result = await local.setup("--install-skill");
  expect(result).toContain("Updated");
  expect(result).toContain(join(local.home, "skills", "." + name + ".install"));
  expect(readFileSync(join(local.destination, "SKILL.md"))).toEqual(
    readFileSync(join(bundle, "SKILL.md")),
  );
});

test("an incomplete bundle cannot damage the existing installation", async () => {
  using local = fixture();
  const previous = olderBundle(local.root);
  await Effect.runPromise(installSkill(previous));
  unlinkSync(join(previous, "agents/openai.yaml"));
  await expect(Effect.runPromise(installSkill(previous))).rejects.toContain("Could not install");
  expect(readFileSync(join(local.destination, "SKILL.md"), "utf8")).toBe("Earlier instructions");
  expect(readdirSync(join(local.home, "skills"))).toEqual([name]);
});

test("rejects ambiguous setup and unrelated flags before writing or connecting", async () => {
  using local = fixture();
  for (const args of [
    ["setup", "codex", "--install-skill", "--install-skill"],
    ["setup", "codex", "--workspace", "example", "--install-skill"],
    ["access", "grant", "codex", "--install-skill"],
    ["mcp", "headers", "--install-skill"],
    ["setup", "codex", "--client", "!invalid", "--install-skill"],
  ]) {
    await expect(Effect.runPromise(local.command(...args))).rejects.toContain("Usage");
  }
  const invalidPort = executeCli(
    join(local.root, "postgres"),
    ["setup", "codex", "--install-skill"],
    local.root,
    0,
  );
  await expect(Effect.runPromise(invalidPort)).rejects.toContain("port");
  expect(existsSync(local.home)).toBe(false);
});
