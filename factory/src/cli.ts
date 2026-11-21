// The `factory` command. See ../README.md.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";
import { createSandbox } from "@ai-hero/sandcastle";
import { defaultImageName } from "@ai-hero/sandcastle/sandboxes/docker";
import { agent } from "./agent.ts";
import {
  FACTORY_DIR,
  REPO,
  SKILLS,
  SKILLS_HOME,
  TEMPLATES,
  enterRoot,
  fail,
  git,
  localPaths,
  readSettings,
  runner,
  tildify,
} from "./project.ts";
import { run } from "./run.ts";
import { implement, review } from "./stages.ts";

const HELP = `factory: run the flow's unattended stages in Docker. Run from a project's root.

  factory init [--local]       write .sandcastle/ (Dockerfile, factory.json, .env.example) from the templates;
                               --local keeps it out of the repo (.git/info/exclude), for a team's repo
  factory build                build the project's image from .sandcastle/Dockerfile
  factory doctor               is everything in place?
  factory smoke                one "Hello" run: image, key, Pi's output, the skills mount
  factory run <feature>        implement, then review, every ticket of .scratch/<feature>/ in order, on agent/<feature>
  factory run <ticket>         implement, then review, one ticket on agent/<feature>-<NN-slug>
                               a rerun skips what is done and starts where it stopped

  One stage alone (debugging, rerunning a stage):
  factory implement <ticket>   implement one ticket on agent/<feature>-<NN-slug>, from the current branch
  factory review <ticket>      review that ticket's branch, fix what needs no person, list what is left
  factory review --branch B --base REF --spec PATH --out FILE
                               the same on any existing branch, without a run record (used by the bench)

The README: ${tildify(path.join(FACTORY_DIR, "README.md"))}`;

const [command, ...rest] = process.argv.slice(2);
if (!command || command === "help" || command === "--help" || command === "-h") {
  console.log(HELP);
  process.exit(0);
}
const root = enterRoot();

switch (command) {
  case "init":
    init(rest.includes("--local"));
    break;
  case "build":
    build();
    break;
  case "doctor":
    doctor();
    break;
  case "smoke":
    await smoke();
    break;
  case "run":
    await run(rest[0]);
    break;
  case "implement":
    await implement(rest[0]);
    break;
  case "review": {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        branch: { type: "string" },
        base: { type: "string" },
        spec: { type: "string" },
        out: { type: "string" },
      },
    });
    await review({ ticket: positionals[0], ...values });
    break;
  }
  default:
    fail(`unknown command '${command}'. Try 'factory --help'.`);
}

function init(local: boolean) {
  const dir = ".sandcastle";
  if (fs.existsSync(path.join(dir, "Dockerfile"))) fail(`${dir}/Dockerfile exists already`);
  fs.mkdirSync(dir, { recursive: true });
  const copies: [string, string][] = [
    ["Dockerfile", "Dockerfile"],
    ["factory.json", "factory.json"],
    ["env.example", ".env.example"],
    ["gitignore", ".gitignore"],
  ];
  for (const [from, to] of copies) {
    const target = path.join(dir, to);
    if (fs.existsSync(target)) {
      console.log(`kept    ${target} (exists)`);
      continue;
    }
    fs.copyFileSync(path.join(TEMPLATES, from), target);
    console.log(`wrote   ${target}`);
  }
  if (local) localPaths([dir]);
  console.log(`
Now:
  1. Edit ${dir}/Dockerfile for the project's toolchain.
  2. Edit ${dir}/factory.json: "setup" installs and prepares the project in a fresh runner;
     "checks" are the commands every stage must leave passing.
  3. Put where code goes and how it is tested in AGENTS.md, not in the prompts.${local ? `
     No AGENTS.md in the repo? Write one anyway: an untracked AGENTS.md stays local and is copied into each runner.` : ""}
  4. Copy ${dir}/.env.example to ${dir}/.env and add a separate, spend-capped key.
  5. ${local ? `Nothing to commit: ${dir}/ is local only.` : `Commit ${dir}/ (the .gitignore there keeps .env, logs, worktrees and runs out).`}
  6. factory build, factory doctor, factory smoke.`);
}

// The Pi on this Mac. The image is built with the same version, so factory
// runs and lab runs use one Pi.
function hostPi(): string | undefined {
  const r = spawnSync("pi", ["--version"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() || r.stderr.trim() : undefined;
}

// What `sandcastle docker build-image` does (image name, .sandcastle/ as the
// build context, the host's UID and GID), plus PI_VERSION, which it cannot pass.
function build() {
  const version = hostPi() ?? fail("pi not found on PATH: the image is built with the host's Pi version");
  const args = ["build", "-t", defaultImageName(root), "--build-arg", `PI_VERSION=${version}`];
  if (process.getuid) args.push("--build-arg", `AGENT_UID=${process.getuid()}`);
  if (process.getgid) args.push("--build-arg", `AGENT_GID=${process.getgid()}`);
  const dockerfile = fs.readFileSync(".sandcastle/Dockerfile", "utf8");
  if (!/^ARG PI_VERSION\b/m.test(dockerfile))
    console.log("factory: note: .sandcastle/Dockerfile has no 'ARG PI_VERSION', so it installs the Pi version it names itself (see the factory's templates/Dockerfile)");
  console.log(`factory: building ${defaultImageName(root)} with Pi ${version}`);
  const { status } = spawnSync("docker", [...args, ".sandcastle"], { stdio: "inherit" });
  process.exit(status ?? 1);
}

// ~/.local/bin/factory must link to this repo's bin/factory: a link left
// pointing at an old clone runs old code.
function commandLink(): { ok: boolean; hint: string } {
  const link = path.join(os.homedir(), ".local", "bin", "factory");
  const want = path.join(REPO, "bin", "factory");
  try {
    const got = fs.realpathSync(link);
    return { ok: got === fs.realpathSync(want), hint: `it runs ${tildify(got)}; run ${tildify(REPO)}/install` };
  } catch {
    return { ok: false, hint: `missing; run ${tildify(REPO)}/install` };
  }
}

function doctor() {
  let bad = 0;
  const line = (ok: boolean, text: string, hint = "") => {
    if (!ok) bad++;
    console.log(`${ok ? "✓" : "✗"} ${text}${!ok && hint ? `: ${hint}` : ""}`);
  };
  const quiet = (cmd: string, args: string[]) => spawnSync(cmd, args, { stdio: "ignore" }).status === 0;

  line(fs.existsSync(path.join(REPO, "node_modules", "@ai-hero", "sandcastle")), "factory installed", `run ${tildify(REPO)}/install`);
  const link = commandLink();
  line(link.ok, `~/.local/bin/factory links to ${tildify(REPO)}`, link.hint);
  const dockerUp = quiet("docker", ["info"]);
  line(dockerUp, "Docker running", "start Docker Desktop");
  const image = defaultImageName(root);
  const built = dockerUp && quiet("docker", ["image", "inspect", image]);
  if (dockerUp) line(built, `image ${image} built`, "factory build");
  if (built) {
    // A warning, not a failure: a run still works on an older Pi.
    const host = hostPi();
    const inImage = spawnSync("docker", ["run", "--rm", "--entrypoint", "pi", image, "--version"], { encoding: "utf8" });
    const got = inImage.status === 0 ? inImage.stdout.trim() || inImage.stderr.trim() : "unknown";
    console.log(host && got === host ? `✓ Pi in the image matches the host: ${host}` : `! Pi in the image is ${got}, on the host ${host ?? "not found"}: factory build`);
  }
  line(fs.existsSync(".sandcastle/factory.json"), ".sandcastle/factory.json present", "factory init");
  if (fs.existsSync(".sandcastle/factory.json")) {
    const s = readSettings();
    console.log(`  setup:  ${s.setup}\n  checks: ${s.checks.join(", ")}`);
  }
  const env = fs.existsSync(".sandcastle/.env") ? fs.readFileSync(".sandcastle/.env", "utf8") : "";
  const keyed = /^ANTHROPIC_API_KEY=\S+/m.test(env) || Boolean(process.env.ANTHROPIC_API_KEY);
  line(keyed, "ANTHROPIC_API_KEY in .sandcastle/.env or the environment", "add a separate, spend-capped key");
  line(Boolean(SKILLS), `skills to mount: ${SKILLS ? tildify(SKILLS) : tildify(SKILLS_HOME)}`, "code-review/SKILL.md missing; cd ~/dotfiles && stow agents");
  line(fs.existsSync("AGENTS.md"), "AGENTS.md present", "the runner reads the project's facts from it");
  // Untracked tickets and AGENTS.md are fine: a factory run keeps them local and copies them in.
  const dirty = git("status", "--porcelain")
    .split("\n")
    .filter((l) => l && !/^\?\? (\.scratch\/|AGENTS\.md$)/.test(l));
  line(dirty.length === 0, "working tree clean", "commit first, or for .sandcastle/ run 'factory init --local': a runner starts from HEAD");
  process.exit(bad === 0 ? 0 : 1);
}

async function smoke() {
  const branch = "agent/factory-smoke";
  try {
    git("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`);
    fail(`${branch} exists from an earlier smoke run: git branch -D ${branch}`);
  } catch {
    // absent, as it should be
  }
  const sandbox = await createSandbox({ branch, sandbox: runner() });
  let ok = true;
  try {
    const result = await sandbox.run({
      agent,
      name: "smoke",
      prompt: "Hello. Reply with one short sentence and do nothing else.",
    });
    console.log(`reply: ${result.stdout.trim().split("\n").at(-1)}`);
    ok &&= result.stdout.trim() !== "";
    const skill = await sandbox.exec("test -r ~/.agents/skills/code-review/SKILL.md");
    console.log(`${skill.exitCode === 0 ? "✓" : "✗"} the runner sees ~/.agents/skills/code-review/SKILL.md`);
    ok &&= skill.exitCode === 0;
  } finally {
    await sandbox.close();
    git("branch", "-D", branch);
  }
  if (!ok) fail("smoke test FAILED");
  console.log("smoke test OK");
}
