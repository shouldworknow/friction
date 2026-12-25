import realFs, {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codex as codexAgent, installSkill } from "@friction/cli/testing";
import { Effect } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { skillBundle as bundle } from "../../assembly/cli.ts";
import { executeCli } from "../../entrypoints/cli.ts";

// Intervene at the directory swap to exercise failures that ordinary files cannot trigger reliably.
vi.mock(import("node:fs"), async (importOriginal) => {
  const fs = await importOriginal();
  return {
    ...fs,
    rmSync: vi.fn<typeof fs.rmSync>(fs.rmSync),
    renameSync: vi.fn<typeof fs.renameSync>(fs.renameSync),
  };
});

afterEach(() => vi.unstubAllEnvs());

const name = "friction-investigate";
const files = ["SKILL.md", "agents/openai.yaml"];

function openHome() {
  const local = mkdtempDisposableSync(join(tmpdir(), "friction-skill-"));
  const root = local.path;
  const home = join(root, "custom codex");
  const skills = join(home, "skills");
  const installed = join(skills, name);
  vi.stubEnv("HOME", root);
  vi.stubEnv("CODEX_HOME", home);

  const run = (args: string[], port?: number) =>
    Effect.runPromise(executeCli(join(root, "postgres"), args, root, port));
  const setup = (...args: string[]) => run(["setup", "codex", ...args]);

  function createOlderBundle() {
    const older = join(root, "older");
    cpSync(bundle, older, { recursive: true });
    writeFileSync(join(older, "SKILL.md"), "Earlier instructions");
    writeFileSync(join(older, "agents/openai.yaml"), "Earlier metadata");
    return older;
  }

  return {
    root,
    home,
    skills,
    installed,
    work: join(skills, `.${name}.install`),
    run,
    setup,
    install: () => setup("--install-skill"),
    createOlderBundle,
    installOlder: () => Effect.runPromise(installSkill(codexAgent, createOlderBundle())),
    read: (file: string) => readFileSync(join(installed, file), "utf8"),
    [Symbol.dispose]: () => local[Symbol.dispose](),
  };
}

const bundled = (file: string) => readFileSync(join(bundle, file), "utf8");
const moveOutside = /move.*outside.*skills/i;

test("setup offers to install the skill in the same Codex home, without installing it", async () => {
  using codex = openHome();

  const instructions = await codex.setup();

  const offer = instructions.split("\n").find((line) => line.includes("--install-skill"));
  expect(offer).toContain(`CODEX_HOME='${codex.home}'`);
  expect(offer).toContain("cli.ts' setup codex --install-skill");
  expect(existsSync(codex.home)).toBe(false);
});

test("installing copies the bundled files and touches nothing else in the Codex home", async () => {
  using codex = openHome();

  await codex.install();

  for (const file of files) expect(codex.read(file)).toBe(bundled(file));
  expect(readdirSync(codex.home)).toEqual(["skills"]);
  expect(readdirSync(codex.skills)).toEqual([name]);
});

test("installing says where the skill is and how to use it", async () => {
  using codex = openHome();

  const output = await codex.install();

  expect(output).toContain(`Installed the Investigation skill at ${codex.installed}`);
  expect(output).toContain("$friction-investigate");
});

test("installing still prints the instructions for the chosen client", async () => {
  using codex = openHome();

  const output = await codex.setup("--install-skill", "--client", "review");

  expect(output).toContain("mcp headers --client review");
  expect(output).toContain("workspace current");
  expect(output).toContain("access status review");
});

test("the skill refers to the instructions from setup instead of assuming a client", () => {
  expect(bundled("SKILL.md")).toContain("printed by Friction’s `setup` command");
  expect(bundled("SKILL.md")).not.toMatch(/codex|claude/i);
});

test.for([
  { directory: "custom claude", setting: (root: string) => join(root, "custom claude") },
  { directory: ".claude", setting: () => undefined },
])("the skill can be installed for Claude Code, in $directory", async ({ directory, setting }) => {
  using home = openHome();
  vi.stubEnv("CLAUDE_CONFIG_DIR", setting(home.root));

  const output = await home.run(["setup", "claude", "--install-skill"]);

  const installed = join(home.root, directory, "skills", name);
  expect(output).toContain(`Installed the Investigation skill at ${installed}`);
  expect(output).toContain("/friction-investigate");
  expect(readFileSync(join(installed, "SKILL.md"), "utf8")).toBe(bundled("SKILL.md"));
  expect(existsSync(home.home)).toBe(false);
});

function linkCodexHome({ root, home }: ReturnType<typeof openHome>) {
  const target = join(home, "target");
  mkdirSync(target, { recursive: true });
  symlinkSync(target, join(root, "link"));
  vi.stubEnv("CODEX_HOME", `${join(root, "link")}/..`);
}

test("the instructions name the Codex home that a link leads to", async () => {
  using codex = openHome();
  linkCodexHome(codex);

  const instructions = await codex.setup();

  const home = realpathSync(codex.home);
  expect(instructions).toContain(join(home, "config.toml"));
  expect(instructions).toContain(`CODEX_HOME='${home}'`);
});

test("installing leaves the Codex configuration alone", async () => {
  using codex = openHome();
  const config = join(codex.home, "config.toml");
  mkdirSync(codex.home);
  writeFileSync(config, "# existing configuration");

  await codex.install();

  expect(readFileSync(config, "utf8")).toBe("# existing configuration");
});

test("installing replaces an older version that hasn't been modified", async () => {
  using codex = openHome();
  await codex.installOlder();
  expect(codex.read("SKILL.md")).toBe("Earlier instructions");

  expect(await codex.install()).toContain("Updated");

  for (const file of files) expect(codex.read(file)).toBe(bundled(file));
  expect(readdirSync(codex.skills)).toEqual([name]);
});

test("installing the same version again changes nothing", async () => {
  using codex = openHome();
  await codex.install();
  const before = statSync(codex.installed);

  expect(await codex.install()).toContain("up to date");

  expect(statSync(codex.installed).ino).toBe(before.ino);
  expect(readdirSync(codex.skills)).toEqual([name]);
});

test.for([...files, "notes.md", ".friction-install.json"])(
  "a local change to %s is kept, and the error says how to continue",
  async (file) => {
    using codex = openHome();
    await codex.installOlder();
    writeFileSync(join(codex.installed, file), "private customization");
    const instructions = codex.read("SKILL.md");

    const error = await codex.install().catch(String);

    expect(error).toContain(codex.installed);
    expect(error).toMatch(moveOutside);
    expect(error).not.toContain("private customization");
    expect(codex.read(file)).toBe("private customization");
    expect(codex.read("SKILL.md")).toBe(instructions);
  },
);

test("an installation with a missing file is kept as it is", async () => {
  using codex = openHome();
  await codex.installOlder();
  const metadata = join(codex.installed, "agents/openai.yaml");
  unlinkSync(metadata);

  await expect(codex.install()).rejects.toMatch(moveOutside);

  expect(existsSync(metadata)).toBe(false);
});

test("an unfamiliar directory with the skill's name is kept", async () => {
  using codex = openHome();
  mkdirSync(codex.installed, { recursive: true });

  await expect(codex.install()).rejects.toMatch(moveOutside);

  expect(readdirSync(codex.installed)).toEqual([]);
});

test("a copy made by hand counts as up to date but never becomes managed", async () => {
  using codex = openHome();
  cpSync(bundle, codex.installed, { recursive: true });

  expect(await codex.install()).toContain("up to date");

  expect(readdirSync(codex.installed).toSorted()).toEqual(["SKILL.md", "agents"]);
  await expect(codex.installOlder()).rejects.toMatch(moveOutside);
});

test("a file replaced by a link is kept, even if the contents are the same", async () => {
  using codex = openHome();
  await codex.installOlder();
  const metadata = join(codex.installed, "agents/openai.yaml");
  const elsewhere = join(codex.root, "openai.yaml");
  renameSync(metadata, elsewhere);
  symlinkSync(elsewhere, metadata);

  await expect(codex.install()).rejects.toMatch(moveOutside);

  expect(codex.read("SKILL.md")).toBe("Earlier instructions");
});

test("installing never writes through a linked skills directory", async () => {
  using codex = openHome();
  const elsewhere = join(codex.root, "elsewhere");
  mkdirSync(elsewhere);
  mkdirSync(codex.home);
  symlinkSync(elsewhere, codex.skills);

  await expect(codex.install()).rejects.toMatch(/link/i);

  expect(readdirSync(elsewhere)).toEqual([]);
});

test("an unfinished installation is left alone, and the error says where it is", async () => {
  using codex = openHome();
  const unfinished = join(codex.work, "previous", "SKILL.md");
  mkdirSync(join(codex.work, "previous"), { recursive: true });
  writeFileSync(unfinished, "unpublished");

  const error = await codex.install().catch(String);

  expect(error).toContain(codex.work);
  expect(error).toMatch(/outside.*skills/i);
  expect(readFileSync(unfinished, "utf8")).toBe("unpublished");
  expect(existsSync(codex.installed)).toBe(false);
});

test("an edit made while an older version is being replaced is restored", async () => {
  using codex = openHome();
  await codex.installOlder();
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    writeFileSync(join(codex.installed, "SKILL.md"), "edited during setup");
    realFs.renameSync(from, to);
  });

  await expect(codex.install()).rejects.toContain("changed during setup");

  expect(codex.read("SKILL.md")).toBe("edited during setup");
  expect(readdirSync(codex.skills)).toEqual([name]);
});

test("if the older version can't be restored, the error says where it is", async () => {
  using codex = openHome();
  await codex.installOlder();
  vi.mocked(renameSync).mockImplementationOnce((from, to) => {
    realFs.renameSync(from, to);
    writeFileSync(codex.installed, "concurrent file");
  });

  const older = join(codex.work, "previous");
  await expect(codex.install()).rejects.toContain(older);

  expect(readFileSync(codex.installed, "utf8")).toBe("concurrent file");
  expect(readFileSync(join(older, "SKILL.md"), "utf8")).toBe("Earlier instructions");
});

test("an update still counts as done if its temporary files can't be removed", async () => {
  using codex = openHome();
  await codex.installOlder();
  vi.mocked(rmSync).mockImplementationOnce(() => {
    throw new Error("Cannot remove");
  });

  const output = await codex.install();

  expect(output).toContain("Updated");
  expect(output).toContain(codex.work);
  expect(codex.read("SKILL.md")).toBe(bundled("SKILL.md"));
});

test("an incomplete bundle can't damage the installed skill", async () => {
  using codex = openHome();
  const incomplete = codex.createOlderBundle();
  await Effect.runPromise(installSkill(codexAgent, incomplete));
  unlinkSync(join(incomplete, "agents/openai.yaml"));

  await expect(Effect.runPromise(installSkill(codexAgent, incomplete))).rejects.toContain(
    "Could not install",
  );

  expect(codex.read("SKILL.md")).toBe("Earlier instructions");
  expect(readdirSync(codex.skills)).toEqual([name]);
});

test.for([
  "setup codex --install-skill --install-skill",
  "setup codex --workspace example --install-skill",
  "setup codex --client !invalid --install-skill",
  "access grant codex --install-skill",
  "mcp headers --install-skill",
])("'%s' shows usage without installing", async (command) => {
  using codex = openHome();

  await expect(codex.run(command.split(" "))).rejects.toContain("Usage");

  expect(existsSync(codex.home)).toBe(false);
});

test("installing needs the server's actual port", async () => {
  using codex = openHome();

  await expect(codex.run(["setup", "codex", "--install-skill"], 0)).rejects.toContain("port");

  expect(existsSync(codex.home)).toBe(false);
});
