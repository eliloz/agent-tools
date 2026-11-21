# lab and bench

The lab tests a skill or a sidecar from outside: an isolated second workspace where a guest agent gets only the thing under test, and a Tester types the test's steps and judges from the screen alone. The bench does the same job for a factory stage, without a screen. `lab` and `bench` in a terminal; `/lab` in Pi runs the same engine.

Words follow the glossary in dotfiles (`~/dotfiles/agents/GLOSSARY.md`): **Main**, **skill**, **sidecar**, **lab**, **expectation**, **baseline**, **Check**, **Tester**.

How the skills are tested day to day (the `test-skill` skill, which picks the lab runs for you), where a project keeps its tests, and how sidecars are made and used: `~/dotfiles/agents/README.md`. This file is about the tools themselves.

## What it needs

- **macOS, the Herdr app and Pi.** The lab opens its own copy of Herdr ("Herdr Lab": separate window, core and socket), so your daily Herdr is never touched. Without Herdr there is no lab.
- **This repo set up** with `./install` ([../README.md](../README.md)).
- **`lab doctor`** checks all of it (Herdr, `hc`, the Herdr Lab copy, the `lab` and `bench` links, Pi, the model logins, `/split`, `/sidecar`). Every line must show ✓. Run it from inside a git project.
- Checked with Herdr 0.1.16, hc 0.1.21, Pi 1.5.2: recheck after upgrading any of them.

## Layout

```
lab/
  cli.mjs                    # the `lab` command (bin/lab runs it)
  bench.mjs                  # the `bench` command (bin/bench runs it)
  index.ts                   # /lab in Pi: the same engine
  core.mjs                   # the engine: the Herdr Lab copy, the project copy, panes, teardown, doctor
  expectations.mjs           # the expectations format, and finding a skill's text and tests
  report.mjs, sidecars.mjs, help.mjs
  judge.ts, judge.md         # the judge the bench uses for a judged line
  new-sidecar.md             # what Main follows for `/lab new`
  tester/                    # the Tester: its tools and prompts
  tracker/                   # the local tracker text a skill test gives guest Main
  selftest/echo-twice/       # the lab's own check: a tiny skill with a known result
  test/                      # unit tests; selfcheck.sh runs known sidecars end to end
```

## What one lab run does

It opens the Herdr Lab window, copies the project's tracked files (no `.git`, no secrets, no `.agents/`, no `AGENTS.md` except in a skill test, no expectations or baselines), starts guest Main in the copy with only the thing under test, and starts a Tester that types each Do line and judges from the screen alone. Then it writes a report and closes everything.

### How a lab run uses Herdr

- **A second Herdr, never yours.** The lab runs "Herdr Lab": a copy of Herdr.app with its own bundle id (`dev.herdr.lab`), its own core (`HC_SESSION`), socket and app home. Everything the lab sends goes to that socket, so your daily Herdr, its windows and its panes are never addressed. The copy is cached in `~/.lab/app` (`lab clean` removes it; the first run makes it, in about a minute).
- **Its own Pi profile.** A scratch profile that links only `auth.json`, your model logins, from `~/.pi/agent`. Lab panes load `/split`, `/sidecar` and whatever `LAB_EXTENSIONS` names, nothing else of yours.
- **Where `/split` and `/sidecar` come from.** The project's `.pi/extensions/<name>` if it has one, else this repo's `extensions/<name>`, else `~/.pi/agent/extensions/<name>`.
- **The panes.** A skill test has two: guest Main, and the Tester to its right. A sidecar test has three: guest Main, the sidecar that Main opens with `/sidecar`, and the Tester below.
- **How the Tester drives them.** The Tester is a headless Pi (`pi -p --no-extensions`, only the `lab_*` tools) started in an empty folder, so it cannot read the project or the text under test. It types with `hc send`, presses keys with `hc keys`, reads a pane's screen with `hc read` and takes a picture of the window with `herdr-app shot`.
- **The quote rule.** Every Expect or Never verdict must quote the screen word for word. A quote that was not on a screen the Tester was shown is rejected. See, Absent and Check lines are checked by the lab itself and override the Tester.
- **Teardown.** After the report the lab removes its window, core, terminals and `~/.lab/<id>`, and lists anything left. A test started with `/lab` in Pi leaves its lab open until `/lab stop`; so does `--keep`. `lab stop all` closes every lab and `lab leftovers` shows anything still running or on disk.

How a skill test finds the skill's text and its tests: `~/dotfiles/agents/README.md`, "How a skill test finds the skill".

## How I normally use it

- **Through `test-skill`.** The commands below are for doing a step by hand.
- **From the project's root**, always. A file must be committed, or at least `git add`ed, before a lab sees it.
- **`--behind`**, so the lab window opens behind my windows.
- **Five runs, never one.** One pass says little. When the bar is 5/5 on one expectation, run one lab at a time and stop at the first failure (the loop is in `test-skill`'s `REFERENCE.md`).
- **Read Main's transcript in the report, not only the tally.** A 5/5 can hide a weakness, and a failure can be a timeout.
- **Never press ctrl+o in a lab's Main pane.** It expands the skill's text on screen, where the Tester can read it.
- Every run spends model tokens. The model is `--model`, else `$LAB_MODEL`, else your Pi default, so a small model is a good `LAB_MODEL`.

| Command | What it does |
|---|---|
| `lab doctor` | Is the lab ready? |
| `lab test skill <name> --runs 5 --behind` | Five runs of one skill against its expectations, with a tally |
| `lab test skill <name> --behind --wait` | One trial run |
| `lab report skill <name>` | The latest report |
| `lab test <Sidecar> --runs 5 --behind` | The same for a sidecar |
| `lab test "<steps>"` or `lab test FILE` | A scenario: free-form steps, no expectations file |
| `lab stop [ID\|all]`, `lab list`, `lab leftovers` | Close labs; see what is running or left on disk |
| `lab selftest --behind` | The lab's own check. A failure means the lab is broken, not a skill |
| `lab --help` | Everything, including the expectations format |

## The bench

The bench tests a factory stage the way the lab tests a skill: saved cases with a planted defect, Checks and a judged line or two, `--runs N`. It runs the stage's command headless (no Herdr, no Tester) and reaches `factory` through PATH.

- Its cases live in the project whose code they use: `.sandcastle/bench/<stage>/<case>/` (`change.patch`, `expectations.md`), reports in the case's `reports/`.
- `bench <stage>` lists a stage's cases. `bench <stage> <case> --runs 5` runs one and tallies each expectation. `--stop` stops at the first failed run, `--keep` keeps each run's branch. `bench --help` for the rest.
- Change a prompt in [`../factory/prompts/`](../factory/README.md), rerun the bench in the project, keep the change only if nothing dropped.

## After changing the lab's code

```sh
npm test                 # from the repo's root: the lab's tests and the sidecar's
lab selftest --behind    # from a project; one short lab, uses tokens
```

After changing the `/sidecar` code or the lab's sidecar-test code, also run the Critic's test in `~/code/sandbox/rentaplace`.

## Rules

- The Tester never sees the text of what it tests.
- Expectations are written before the change and never loosened.
- When this file changes, update the matching part of `../docs/guide.html` and its footer.
