---
name: meanwhile
description: Keep working while long commands run. Use before starting any command that may take longer than 30 seconds, such as builds, full test suites, dependency installs, Docker builds, downloads, training, rendering or deployments, and before starting a dev server or waiting for a background job.
---

# Meanwhile

You cannot feel time passing. A command that blocks for ten minutes looks the same to you as one that takes a second. So measure time, and never sit idle while independent work on the task is left.

## 1. Before you start

- Look for a measured duration: earlier runs in this session, CI logs, or `.claude/runtimes.md` if it exists. Without one, the duration is unknown. Do not invent an estimate.
- Shrink the job: affected tests only, an incremental build, a debug build, a subset of the data.
- If a job scales with its input and may take over 5 minutes, first time a small slice (1% of the data, one epoch) and extrapolate.
- If that points to more than 30 minutes, tell the user the figure and a faster alternative before you start.
- Decide what you will do meanwhile. Pick it now, not after launch.

## 2. Start it

| Expected duration | How to run it |
| --- | --- |
| Under 30 seconds, measured | Foreground |
| Longer, or unknown | `run_in_background: true` |
| Dev server or watcher | `run_in_background: true`, always |

- Print the start time with the command, so you can compare against the clock later: `date; npm run build`
- Turn off prompts (`--yes`, `CI=1`). A job waiting for input looks just like a slow one.
- Do not pipe the output through `tail` or `head`. It hides progress and can hide the exit code.

## 3. Meanwhile

Continue at once with work that belongs to the task and does not depend on the result:

- implement the next part
- write tests the task needs
- review your own diff
- read the code for the step that comes after

Stay inside the task. Waiting time is not permission for refactoring, cleanup or documentation nobody asked for.

Stay out of the job's way:

- Do not edit files that the running job reads. A build or test run over half-changed files proves nothing. If all remaining work touches them, read and plan, or use a separate git worktree.
- Do not start a second job that needs the same lock file, port, build directory or GPU.

Do not wait actively. No `sleep`, no polling loop. You are notified when a background command finishes. After finishing a piece of work, glance at the output once and stop the job early if it has already failed.

If nothing independent is left, say so in one sentence with the start time and what you are waiting for, then end your turn. Do not make up work.

## 4. Is it stuck?

Run `date` and compare it with the start time. Investigate when a job has run twice its measured duration, or when its output has been silent for unusually long. Check the output, CPU use and whether it waits for input. Stop only processes you started, and find the cause before you restart one.

## 5. When it finishes

- Read the exit code and the output before you report success.
- If you edited relevant files while it ran, the result is stale. Run it again.
- Never report the task as done while a job it depends on is still running.
- If `.claude/runtimes.md` exists, update the command's line with the measured duration and date. Do not create the file unless the user asks.

## Talking about time

Give only measured or extrapolated durations, and say which one it is. Do not quote how long a human would need as if it were your own time.

## If the guard stops a command

The plugin's hook may deny a long command in the foreground. Run the same command with `run_in_background: true`. Append `# meanwhile:ok` only if you have measured that it finishes in under 30 seconds. Do not rewrite the command to slip past the guard.
