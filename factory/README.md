# factory

Runs the unattended stages of the flow (implement, then review) on one ticket or on every ticket of a feature, each in its own Docker container, in any project on this Mac. One copy of the factory lives here, in the agent-tools repo. Each project keeps only what is about that project.

Words follow the glossary in dotfiles (`~/dotfiles/agents/GLOSSARY.md`): **stage**, **ticket**, **runner** (the container), **factory run** (one stage on one runner), **Check**.

The two commands you normally type are `factory run <ticket>` and `factory run <feature>`. Both run implement, then review. `factory implement` and `factory review` run a single stage, for debugging, rerunning a stage, or the bench.

**Status (2026-12-01):** `factory implement` and `factory review` are proven end to end on one real ticket of a test project: both ended `OK` and every Check passed after each. Known gap: `factory implement` writes no log file yet. `factory run` ran a real two-ticket feature end to end on 2026-12-01: `OK` in under 12 minutes, every Check green after each stage. Known rough edges from that run: a later ticket's implement line says "from <your branch>" while it starts from the previous ticket's commit, and "[review] Started on branch" prints twice. That run's review also left judgement calls nobody raised for a person; the review prompt was changed for it the same day (bench: `clean` 0 of 1 before, 2 of 3 after with nothing left for a person in any of nine runs; the one failure is the Judge reading that case's Never line two ways). What is not built yet is marked *(later)*.

## Where the factory sits in the flow

```
at the keyboard (Main, skills)             unattended (factory)                 you again
grill → spec → tickets                     implement → review, per ticket       read the branch, merge or not
.scratch/<feature>/spec.md                 run <feature>: one branch, agent/<feature>
.scratch/<feature>/issues/NN-<slug>.md     run <ticket>:  agent/<feature>-NN-<slug>
```

The factory starts where `to-tickets` stops: ticket files under `.scratch/`, committed or kept local (see "In a team's repo"). It ends at a branch with commits and a short list of what it left for you. It never pushes, never opens a pull request and never merges.

## A typical feature, from idea to merged

Start here when you don't know where to begin. The project is already set up (see "Setting up a project" below if not).

**At the keyboard, in one conversation:**

1. `/grill-with-docs <the idea>` (or `/grilling` in a project with no glossary). Answer until it has nothing left to ask.
2. `/to-spec`. Agree the seams it asks about. It writes `.scratch/<feature>/spec.md`.
3. `/to-tickets`. Agree the breakdown and the blocking edges. It writes `.scratch/<feature>/issues/01-….md`, `02-….md`, …
4. Read the tickets, then commit them: `git add .scratch && git commit -m "<feature>: spec and tickets"`. In a team's repo, leave them uncommitted instead: they stay on your Mac (see "In a team's repo").

**Unattended, from your working branch:**

5. `factory run .scratch/<feature>`, in its own pane. For each ticket in number order (`to-tickets` numbers them blockers first) it implements, then reviews, all on one branch, `agent/<feature>`. Each ticket starts from the commits of the one before. It streams what the agent does and ends with `OK`, the branch and what was left for you on each ticket, or `FAILED` at the first ticket that failed. A failure stops the run: later tickets build on earlier ones.
6. Read the branch: `git log --oneline <your branch>..agent/<feature>` and `git diff <your branch>...agent/<feature>`. Each ticket's commits come together, implement first, then the review's fixes. Decide what it left for you.
7. Merge it yourself (`git merge agent/<feature>`), or delete the branch, fix the tickets and run again.

**One ticket instead:** `factory run .scratch/<feature>/issues/NN-<slug>.md` does the same for that ticket alone, on `agent/<feature>-NN-<slug>`, from your branch as it is. Use it for a targeted change, or to redo one ticket. What blocks it must be merged into your branch first. You read and merge that branch the same way.

**After a failure:** read what it printed and use the table below. Rerunning the same `factory run` starts again where it stopped: tickets whose implement and review both ended `OK` are skipped. It does not redo a failed stage over that stage's commits; it refuses and prints the command that resets the branch to where the stage began, so nothing is thrown away without you.

**Where am I?** Until `factory status` exists: the tickets in `.scratch/<feature>/issues/`, the branches in `git branch --list 'agent/*'`, and one record per ticket in `.sandcastle/runs/`. A record names the branch it ran on, `agent/<feature>` or `agent/<feature>-NN-<slug>`. A ticket belongs to one or the other: `factory run <ticket>` refuses a ticket whose record is on the feature branch, and the other way round, until you delete the record.

**When something goes wrong:**

| What went wrong | Do |
|---|---|
| A skill at the keyboard misbehaved (grill, spec, tickets) | `/test-skill <name> <the complaint>` (`~/dotfiles/agents/README.md`) |
| A factory run failed (no commit, a Check failing) | Read what it printed (a review also writes its log to `.sandcastle/logs/`). Reset as it says and rerun once; if it fails again, the ticket is probably too big or unclear: split or rewrite it |
| The implementer or reviewer did the wrong thing, again | Turn it into a bench case in the project, then change the prompt here (see "Testing the factory") |

## Layout

### Here, in agent-tools

```
package.json, package-lock.json
                             # the repo's one of each: @ai-hero/sandcastle (pinned), zod, tsx. node_modules is gitignored
bin/factory                  # the command: runs factory/src/cli.ts. ./install links it into ~/.local/bin
factory/
  README.md                  # this file
  src/
    cli.ts                   # the `factory` command
    agent.ts                 # the one place that picks the model for every stage: pi("anthropic/claude-opus-5-5")
    stages.ts                # the two stages: implement, and review (one run of the code-review skill)
    project.ts               # shared helpers: factory.json, the ticket, the run record, the logs folder, where the skills are
    run.ts                   # `factory run`: implement then review, per ticket
    findings.ts              # the review's structured answer
  prompts/
    implement.md             # the implementer's prompt; no project facts in it
    review.md                # the reviewer's prompt; no project facts in it
  templates/
    Dockerfile               # starting point for a project's image: Node, git, jq, Pi (the host's version, see "The Pi in the image")
    factory.json             # starting point for a project's settings
```

No path to this repo is written anywhere: `bin/factory` follows its own link back here, and the code finds its prompts and templates from where it is.

The prompts hold no project facts. Where code goes, which commands must pass and what words to use come from the project (next section). What is project-specific (such as `app/lib/` or `npm run …`) belongs in the project's `AGENTS.md` and `factory.json`.

### In each project

```
AGENTS.md                    # the project's facts; the runner reads it like any session does
.sandcastle/
  Dockerfile                 # the project's image: its toolchain, plus Pi (`ARG PI_VERSION`)
  factory.json               # setup command, Checks, base branch
  .env                       # the factory's API key (gitignored)
  .env.example
  runs/                      # one record per ticket: branch, base, commits, result (gitignored)  (later: read by `factory status`)
  logs/, worktrees/          # written by the factory (gitignored)
.scratch/<feature>/          # the spec and its tickets, from to-spec and to-tickets
```

`factory.json`, for example:

```json
{
  "setup": "npm ci && npm run db:migrate && npm run db:seed",
  "checks": ["npm run typecheck", "npm run test", "npm run build"]
}
```

- `setup` runs once in each runner before the agent starts. One command: Sandcastle runs separate setup hooks at the same time, not in order.
- `checks` are what the prompts tell the agent must pass, and what the factory runs itself afterwards. A factory run that leaves a Check failing has failed, whatever the agent said.

The project does not need Sandcastle in its own `package.json`. The factory brings it.

### What the runner sees

- **The ticket's branch**, as a git worktree mounted into the container. The rest of your checkout is not mounted.
- **Local files, copied in:** an uncommitted `.scratch/<feature>/` and an uncommitted `AGENTS.md` (see "In a team's repo").
- **The global skills**, read-only: the real folder behind `~/.agents/skills/` is mounted at `~/.agents/skills/` in the container, so Pi there loads the same skills as Pi on the Mac. The factory finds that folder by following `~/.agents/skills/code-review/SKILL.md` (stow's links would dangle in a container; today it is `~/dotfiles/agents/.agents/skills/`). It is the one thing the factory reads from dotfiles. That is how the review stage uses `code-review` with no copy in the project.
- **The key in `.sandcastle/.env`.** The agent can read it and the network is open, so use a separate, spend-capped key. Isolation beyond that is M5b in the plan (sbx).

## Commands

Run from the project's root.

| Command | What it does |
|---|---|
| `factory init [--local]` | Writes `.sandcastle/Dockerfile`, `factory.json` and `.env.example` from the templates, adds the gitignore lines, and lists what to edit. `--local` keeps `.sandcastle/` out of the repo instead, for a team's repo. Refuses if `.sandcastle/Dockerfile` exists |
| `factory build` | Builds the project's image from `.sandcastle/Dockerfile`, with the Pi version of this Mac. Again after changing the Dockerfile or upgrading Pi |
| `factory doctor` | The factory installed and `~/.local/bin/factory` linked to this repo, Docker running, image built, the image's Pi against the host's (a `!` line when they differ), key present, `factory.json` valid, skills found, the working tree clean |
| `factory smoke` | One "Hello" run: proves the image, the key and that Sandcastle reads Pi's output |
| `factory run <feature>` | Implement, then review, every ticket of `.scratch/<feature>/issues/` in number order, on one branch `agent/<feature>` from the current branch. Skips tickets already done on it; stops at the first failure |
| `factory run <ticket>` | Implement, then review, one ticket on `agent/<feature>-<NN-slug>`, from the current branch. Skips a stage already done |
| `factory implement <ticket>` | One stage: implement one ticket on `agent/<feature>-<NN-slug>`, from the current branch. Then the Checks, and the record in `.sandcastle/runs/` |
| `factory review <ticket>` | One stage: review the branch the ticket's record names against the ticket, from the base the record names. Fixes what needs no person's decision, commits each fix, then the Checks. Prints what it left for you |
| `factory status <feature>` *(later)* | One line per ticket: waiting, blocked, implemented, reviewed, failed, with branch, commits, what was left for you, time |

Output streams to the terminal; open it in its own pane to watch. `factory review` also writes its full log to `.sandcastle/logs/` and prints the path; `factory implement` writes no log file yet, so run it in a terminal to see the agent's output.

What a stage must show before it counts as done, checked by the factory, not taken from the agent's summary: at least one commit (implement), a clean working tree, every Check passing.

## In a team's repo: nothing of the factory committed

The factory can wrap a repo without adding anything to it. Three things live only on your Mac:

- **`.sandcastle/`:** `factory init --local` lists it in `.git/info/exclude`, git's ignore file that is never committed.
- **The spec and tickets:** leave `.scratch/<feature>/` uncommitted. A factory run lists it in `.git/info/exclude` and copies it into each runner.
- **`AGENTS.md`**, when the repo has none: write one and leave it uncommitted. It is handled the same way.

Each path is either committed or wholly untracked. A partly committed one (a new ticket beside committed ones) is refused: commit the rest, or untrack it all. Branches then hold only the agent's code, so merging one adds nothing else.

Use `.git/info/exclude`, not your global git ignore file: git in the runner reads the repo's `.git`, but cannot see files on your Mac outside it. The factory writes the lines itself, under `# factory: local only`, and prints each one it adds.

## The Pi in the image

No Pi version is written down anywhere. `factory build` asks the Pi on this Mac for its version (`pi --version`) and passes it to the build as `PI_VERSION`; the template's Dockerfile installs that version. So factory runs and lab runs use the same Pi, and upgrading Pi on the Mac (mise has `pi = "latest"`) means one `factory build` per project afterwards. `factory doctor` prints a `!` line when the image's Pi and the host's differ.

A Dockerfile from before this (one that names a version in its `npm install -g @earendil-works/pi-coding-agent@…` line) still builds, with the version it names; `factory build` says so. To follow the host, replace that line with the two from `templates/Dockerfile`:

```dockerfile
ARG PI_VERSION=latest
RUN npm install -g @earendil-works/pi-coding-agent@${PI_VERSION}
```

`factory build` runs `docker build` itself (Sandcastle's `docker build-image` cannot pass a build argument), with the same image name, build folder (`.sandcastle/`) and UID/GID arguments Sandcastle would use.

## Setting up a project

1. The project has `AGENTS.md` and a local tracker (`~/dotfiles/agents/README.md`, "Onboarding a new project"). Its tickets come from `to-tickets`.
2. `factory init`, or `factory init --local` in a team's repo. Edit `.sandcastle/Dockerfile` for the project's toolchain and `.sandcastle/factory.json` for its setup and Checks.
3. Put the facts the runner needs in `AGENTS.md`, not in the prompts: where behaviour goes, how tests are written, and where the coding standards are. The reviewer finds standards with step 3 of `code-review` (it searches for them, and always takes `CODING_STANDARDS.md` or `CONTRIBUTING.md` when present); a line in `AGENTS.md` naming the file makes it certain.
4. Create `.sandcastle/.env` with a separate, spend-capped key.
5. Docker Desktop running. `factory build`, `factory doctor`, `factory smoke`.
6. The first real ticket: `factory run <ticket>`, then read the branch. Running the two stages by hand (`factory implement`, read, `factory review`, read again) shows what each one did.

## One-time setup on a Mac

1. Docker Desktop.
2. The skills, from dotfiles (`cd ~/dotfiles && stow agents`).
3. This repo's `./install` ([../README.md](../README.md), "Setup on a new machine"): dependencies, and the `factory` command linked into `~/.local/bin`.

## Testing the factory: the bench

The bench tests a stage the way the lab tests a skill: saved cases with a planted defect, Checks and a judged line or two, `--runs N`. The bench tool is the lab's (`bench`, in [`../lab/`](../lab/README.md)); its cases live in the project whose code they use (`.sandcastle/bench/<stage>/<case>/`). Change a prompt here, rerun the bench there, keep the change only if nothing dropped.

## Rules

- A ticket is committed before a factory run, or wholly local: the runner starts from a worktree of HEAD, and local tickets and `AGENTS.md` are copied in. `factory run <feature>` checks the feature before it starts.
- One branch per feature run, one per single-ticket run. Each review sees only its own ticket's commits: its base is where that ticket's implement began.
- The factory never pushes, opens a pull request or merges.
- What a factory run claims is checked: commits, clean tree, Checks.
- One model choice, in `src/agent.ts`, for every stage.
- When this file changes, update the matching part of `../docs/guide.html` and its footer.
