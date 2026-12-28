import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../hooks/guard.mjs";

const blocked = {
  long: [
    "npm run build", "npm test", "npm ci", "npm install", "pnpm i --frozen-lockfile", "yarn",
    "cd app && npm run build", "CI=1 npm test 2>&1 | tail -20", "npm run build > out.log 2>&1",
    "cargo build --release", "cargo test", "time cargo clippy", "go test ./...",
    "./gradlew assembleDebug", "mvn -q package", "dotnet publish -c Release", "make -j8",
    "cmake --build build", "pytest", "python -m pytest -q", "pip install -r requirements.txt",
    "docker build -t x .", "docker compose build", "sudo apt-get install -y ffmpeg",
    "npx playwright test", "ffmpeg -i a.mp4 b.webm", "echo hi\ncargo build", "(cd x; cargo build)",
    "cargo \\\n build",
  ],
  server: ["npm run dev", "npm start", "npx vite", "docker compose up", "vitest --watch", "python3 -m http.server 8000"],
  sleep: ["sleep 60", "sleep 2m", "sleep 30 && cat log", "until test -f x; do sleep 30; done", "Start-Sleep -Seconds 45"],
};
const allowed = [
  "ls -la", "git status", "npm install lodash", "npm test -- parser", "pytest tests/test_a.py",
  "cargo --version", "cargo build --help", "cargo fmt", "sleep 2", "docker compose up -d", "docker ps",
  "npm run build &", "npm run build # meanwhile:ok", 'git commit -m "speed up; cargo build"',
  "echo 'npm test'", "cat > a.sh <<'EOF'\ncargo build\nnpm test\nEOF", "grep -r 'npm run build' .",
  "# cargo build", "make clean", "make help", "npm run lint",
];

for (const [kind, list] of Object.entries(blocked))
  for (const c of list) test(`${kind}: ${JSON.stringify(c)}`, () => assert.equal(check(c)?.kind, kind));
for (const c of allowed) test(`allowed: ${JSON.stringify(c)}`, () => assert.equal(check(c), null));

test("config adds and removes commands, and ignores broken patterns", () => {
  assert.equal(check("./train.sh", { block: ["^\\./train\\.sh"] }).kind, "long");
  assert.equal(check("cargo build", { allow: ["^cargo build"] }), null);
  assert.equal(check("cargo build", { allow: ["("], block: "x" }).kind, "long");
});

const script = fileURLToPath(new URL("../hooks/guard.mjs", import.meta.url));
const run = (input, env = {}) => {
  const base = { ...process.env, ...env };
  if (!("CLAUDE_CODE_DISABLE_BACKGROUND_TASKS" in env)) delete base.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS;
  return spawnSync(process.execPath, [script], { input: typeof input === "string" ? input : JSON.stringify(input), env: base, encoding: "utf8" });
};
const bash = (command, extra = {}) => ({ tool_name: "Bash", tool_input: { command, ...extra } });

test("hook process denies in the foreground", () => {
  const out = JSON.parse(run(bash("cargo build")).stdout).hookSpecificOutput;
  assert.equal(out.permissionDecision, "deny");
  assert.match(out.permissionDecisionReason, /run_in_background: true/);
});
test("hook process stays silent when it should", () => {
  for (const r of [
    run(bash("cargo build", { run_in_background: true })),
    run(bash("ls")),
    run(bash("cargo build"), { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1" }),
    run(bash("cargo build"), { MEANWHILE_DISABLE: "1" }),
    run("not json"),
  ]) assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""]);
});
test("hook process reads .claude/meanwhile.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "meanwhile-"));
  mkdirSync(join(dir, ".claude"));
  writeFileSync(join(dir, ".claude", "meanwhile.json"), '{"block":["^./render"]}');
  assert.match(run(bash("./render all"), { CLAUDE_PROJECT_DIR: dir }).stdout, /deny/);
});
