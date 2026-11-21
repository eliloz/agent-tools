# agent-tools

The programs I use to work with coding agents: the factory, the lab and bench, and three Pi commands. One ordinary Node project, cloned to `~/code/agent-tools`.

The skills and their glossary are not here. They are text, and live in `~/dotfiles/agents/` (installed to `~/.agents/skills/` and `~/.claude/skills/`). The tools read them from there; dotfiles needs nothing from this repo.

| Tool | What it is | Read |
|---|---|---|
| `factory` | Runs the unattended stages (implement, then review) on a ticket or a feature, each in its own Docker container | [factory/README.md](factory/README.md) |
| `lab`, and `/lab` in Pi | An isolated second workspace where a skill or sidecar is tested from outside | [lab/README.md](lab/README.md) |
| `bench` | Tests a factory stage against saved cases. Shares the lab's engine | [lab/README.md](lab/README.md) |
| `/sidecar` in Pi | Opens a sidecar: a model in its own pane that watches Main and shows findings | `/sidecar --help` |
| `/split` in Pi | Branches Main into a new pane, for a tangent | `/split --help` |

The browsable guide to all of it, skills included: `docs/guide.html`. Open it in a browser.

## The Pi commands

- **`/split ["name"]`** branches Main into a new Herdr pane to its right, for a tangent: most often a side question during grilling. You pick the message to branch at, or the whole conversation. The branch's agent waits for your next message and is told that Main is still running and may be changing the same files. Main is never changed. If the pane cannot be opened, the branch is still saved and the error shows the `pi --session` command that opens it.
- **`/sidecar <Name>`** opens the project's sidecar `sidecars/<name>/` beside Main. It shows numbered findings in its own pane; `/sidecar send main #N` sends one to Main as a note; `/sidecar stop <Name>` closes it. Making and testing a sidecar: `~/dotfiles/agents/README.md`, "Sidecars".
- **`/lab`** is the `lab` command inside Pi.

All three open Herdr panes, so they need `hc` and `herdr-app` on PATH.

## Layout

```
install                      # setup on this machine; safe to rerun
package.json, package-lock.json, tsconfig.json
                             # one of each for the whole repo. node_modules is gitignored
bin/
  factory, lab, bench        # the commands. Each finds the repo by following its own symlink
factory/
  README.md
  src/                       # the `factory` command (TypeScript, run with tsx)
  prompts/                   # implement.md, review.md
  templates/                 # a project's starting Dockerfile and factory.json
lab/
  README.md
  cli.mjs, core.mjs, …       # the `lab` command and its engine
  bench.mjs                  # the `bench` command
  index.ts                   # /lab in Pi
  tester/, tracker/, selftest/, test/
extensions/
  split/                     # /split in Pi
  sidecar/                   # /sidecar in Pi, and its tests
docs/
  guide.html
```

## Setup on a new machine

Dotfiles first (`~/dotfiles/README.md`, "Setting up a new machine"): it installs Node, Pi, Herdr and the skills. Then:

```sh
git clone https://github.com/eliloz/agent-tools.git ~/code/agent-tools
cd ~/code/agent-tools && ./install
```

`./install` does three things:

1. `npm ci`.
2. Links `bin/factory`, `bin/lab` and `bin/bench` into `~/.local/bin`.
3. `pi install <this folder>`, so Pi loads `/lab`, `/split` and `/sidecar` from here. Pi records that in `~/.pi/agent/settings.json`.

Run it again after moving the repo, or when `package-lock.json` changes. Editing code needs nothing: the commands run the code in place, and `/reload` in Pi picks up an extension edit.

Then check, from inside a git project:

```sh
lab doctor        # every line ✓
factory doctor    # every line ✓ (needs Docker Desktop and a project set up for the factory)
```

Both also check that `~/.local/bin/<command>` links into the repo they run from, which catches a link left pointing at an old clone.

The commands are not installed with `npm link` or `npm i -g`: mise's `node = "lts"` drops global packages when the Node version moves.

## Working on the tools

```sh
npm run check     # typecheck: the factory, the lab, the extensions
npm test          # the lab's tests and the sidecar's tests
```

After changing the lab's code, also run `lab selftest --behind` from a project (it uses tokens).

## Rules

- Commit locally; push when I choose.
- No machine path is written into any file here. The commands and the code find the repo themselves.
- The only thing read from dotfiles is the skills, through `~/.agents/skills/`.
- When a README here changes, update the matching part of `docs/guide.html` and its footer.
