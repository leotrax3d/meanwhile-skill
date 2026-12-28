<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
  <img src="assets/hero-light.svg" alt="meanwhile: your build is running, Claude keeps working. A background lane runs npm run build while Claude writes tests, starts the next feature and reviews the diff." width="100%">
</picture>

<p align="center">
  <a href="https://github.com/leotrax3d/meanwhile-skill/actions/workflows/test.yml"><img src="https://github.com/leotrax3d/meanwhile-skill/actions/workflows/test.yml/badge.svg" alt="Test status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-d97757" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Claude_Code-plugin-6a9bcc" alt="Claude Code plugin">
</p>

Claude Code can't feel time passing. It starts a 20-minute build in the foreground and does nothing until the build ends.

**meanwhile** is a Claude Code plugin that tackles this. It moves long commands to the background, and Claude keeps working on your task while they run.

## Install

In Claude Code:

```
/plugin install meanwhile --marketplace leotrax3d/meanwhile-skill
```

On versions before 2.1.275, use two steps:

```
/plugin marketplace add leotrax3d/meanwhile-skill
/plugin install meanwhile@meanwhile-skill
```

The guard needs [Node.js](https://nodejs.org) on your `PATH`. Without it, the skill still works, but nothing gets blocked.

## What changes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/compare-dark.svg">
  <img src="assets/compare-light.svg" alt="Without meanwhile, Claude waits for the build and then writes tests and reviews the diff. With meanwhile, it does both during the build and finishes earlier." width="100%">
</picture>

The plugin has two parts:

| Part | What it does |
| --- | --- |
| **The skill** | Teaches Claude to measure durations, plan work for the waiting time, spot stuck jobs and check results before reporting success. |
| **The guard** | A hook that stops known long commands from running in the foreground, even when Claude forgets the skill. |

Claude stays on your task. Waiting time is not an excuse for refactoring or cleanup you didn't ask for.

## How the guard works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/guard-dark.svg">
  <img src="assets/guard-light.svg" alt="Claude is about to run a long command in the foreground. The guard denies it and says why. Claude restarts it in the background and keeps working." width="100%">
</picture>

Instead of a blocked session, Claude gets a message like this:

```
meanwhile: `npm run build` can take a while and would block you. Run the same
command again with run_in_background: true, then continue with work on the task
that does not depend on its result.
```

It catches three kinds of foreground commands:

- **Long jobs:** full builds and test suites (npm, Cargo, Go, Gradle, Maven, .NET, Make, CMake, pytest), dependency installs, Docker builds and FFmpeg
- **Servers and watchers:** `npm run dev`, `vite`, `docker compose up`, `--watch`
- **Idle waiting:** `sleep` for 20 seconds or more

Small, targeted commands such as `npm install lodash` or `pytest tests/test_api.py` run as usual. The guard never approves anything, so your permission prompts stay as they are.

## Configure

Add `.claude/meanwhile.json` to a project to change what counts as long. The patterns are regular expressions, and `allow` wins over everything else.

```json
{
  "block": ["^\\./train\\.sh", "^terraform apply"],
  "allow": ["^cargo build"]
}
```

| To do this | Use |
| --- | --- |
| Let one command run in the foreground | Append `# meanwhile:ok` to it |
| Turn the guard off | Set the environment variable `MEANWHILE_DISABLE=1` |
| Track durations per project | Create an empty `.claude/runtimes.md`, and Claude keeps it up to date |

The guard also turns itself off when `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` is set.

## Only want the skill?

Copy it into your personal skills folder. You get the instructions without the guard:

```bash
git clone https://github.com/leotrax3d/meanwhile-skill
mkdir -p ~/.claude/skills
cp -r meanwhile-skill/skills/meanwhile ~/.claude/skills/
```

Claude loads the skill when it fits. To load it yourself, type `/meanwhile`, or `/meanwhile:meanwhile` if you installed the plugin.

## Limits

- The guard matches known commands. It can't tell how long an unknown script takes, so add yours to `block`.
- It doesn't look inside `bash -c "..."` or your own shell scripts.
- A denied command costs one extra round trip.

## Contributing

Is a command missing, or blocked when it shouldn't be? Open an issue with the exact command line. For a pull request, add the command to `tests/guard.test.mjs` and run:

```bash
node --test tests/guard.test.mjs
```

The graphics come from `scripts/build_assets.py`.

## License

[MIT](LICENSE). This is an independent community project, not affiliated with or endorsed by Anthropic.
