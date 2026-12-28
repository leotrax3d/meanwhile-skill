// PreToolUse hook: denies known long-running commands in the foreground and
// tells Claude to restart them in the background. Any internal error lets the
// command through: a broken guard must never stop someone's work.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const MARKER = /#\s*meanwhile:ok\b/;
const SLEEP_LIMIT_SECONDS = 20;
const HARMLESS = /\s(--help|--version|--dry-run|-h)(\s|$)/;

const SERVERS = [
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(dev|start|serve|watch|preview)(\s|:|$)/,
  /^next\s+dev\b/,
  /^vite(\s+(dev|serve|preview)\b|\s+-|$)/,
  /^(uvicorn|gunicorn|nodemon)\s/,
  /^flask\s.*\brun\b/,
  /^python3?\s+manage\.py\s+runserver\b/,
  /^python3?\s+-m\s+http\.server\b/,
  /^docker(\s+|-)compose\s+(?!.*\s(-d|--detach)(\s|$)).*\bup\b/,
  /\s--watch(\s|$)/,
];

const LONG = [
  // JavaScript
  /^(npm|pnpm|yarn|bun)\s+(run\s+)?(build|test|e2e)(:\S+)?\s*$/,
  /^(npm\s+(ci|install|i)|pnpm\s+(install|i)|yarn(\s+install)?|bun\s+install)(\s+-\S+)*\s*$/,
  /^(next|vite|astro|nuxt)\s+build\b/,
  /^(playwright\s+(test|install)|cypress\s+run)\b/,
  // Rust, Go, JVM, .NET, C/C++
  /^cargo\s+(\+\S+\s+)?(build|test|install|clippy|bench|nextest)\b/,
  /^go\s+test\s.*\.\/\.\.\./,
  /^(\.\/)?gradlew?(\.bat)?\s.*\b(build|test|check|assemble\w*|bundle\w*)\b/,
  /^(\.\/)?mvnw?\s.*\b(package|install|verify|test)\b/,
  /^dotnet\s+(build|test|publish)\b/,
  /^(make|ninja)(\s+(-\S+|all|test|build))*\s*$/,
  /^cmake\s+--build\b/,
  // Python
  /^(python3?\s+-m\s+)?pytest(\s+-\S+)*\s*$/,
  /^(python3?\s+-m\s+)?pip3?\s+install\s.*(-r|--requirement)\b/,
  // Containers, system packages, media
  /^docker\s+(buildx\s+)?(build|pull)\b/,
  /^docker(\s+|-)compose\s.*\b(build|pull)\b/,
  /^(apt|apt-get)\s.*\b(install|upgrade|dist-upgrade)\b/,
  /^ffmpeg\s.*-i\s/,
];

/** Split a shell line into simple commands. Quotes and heredocs are respected. */
export function segments(command) {
  const text = command
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\n|$)/g, "$3")
    .replace(/\\\r?\n/g, " ");
  const out = [];
  let current = "";
  let quote = null;
  const push = (detached = false) => {
    if (current.trim()) out.push({ text: current.trim(), detached });
    current = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === "\\" && quote === '"') current += c + (text[++i] ?? "");
      else {
        if (c === quote) quote = null;
        current += c;
      }
    } else if (c === "\\") {
      current += c + (text[++i] ?? "");
    } else if (c === "'" || c === '"') {
      quote = c;
      current += c;
    } else if (c === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i++;
    } else if (c === "&") {
      if (text[i - 1] === ">" || text[i + 1] === ">") current += c; // 2>&1, &>
      else if (text[i + 1] === "&") { push(); i++; }
      else push(true);
    } else if (c === ";" || c === "|" || c === "\n" || c === "(" || c === ")") {
      push();
    } else current += c;
  }
  push();
  return out;
}

/** Drop redirections and prefixes such as `sudo`, `time`, `npx` and `CI=1`. */
export function normalize(segment) {
  let s = segment.replace(/\s*(\d|&)?>{1,2}\s*(&\d|\S+)/g, "").trim();
  const prefix =
    /^(\w+=("[^"]*"|'[^']*'|\S*)|sudo|time|nice|command|exec|env|then|do|else|\{|npx(\s+(-y|--yes))?|pnpm\s+exec|bunx|uv\s+run|poetry\s+run|timeout\s+(-\S+\s+)*\d+[smh]?)\s+/;
  while (prefix.test(s)) s = s.replace(prefix, "");
  return s;
}

function sleepSeconds(s) {
  const m = s.match(/^(?:sleep|Start-Sleep(?:\s+-(?:Seconds|s))?)\s+(\d+(?:\.\d+)?)([smhd]?)\s*$/i);
  return m ? Number(m[1]) * { "": 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2].toLowerCase()] : 0;
}

function toRegExps(list) {
  if (!Array.isArray(list)) return [];
  return list.flatMap((p) => {
    try { return [new RegExp(p)]; } catch { return []; }
  });
}

/** Returns null (let it run) or { kind, command }. */
export function check(command, config = {}) {
  if (typeof command !== "string" || MARKER.test(command)) return null;
  const allow = toRegExps(config.allow);
  const block = toRegExps(config.block);
  for (const { text, detached } of segments(command)) {
    if (detached) continue;
    const s = normalize(text);
    if (HARMLESS.test(s) || allow.some((r) => r.test(s))) continue;
    if (sleepSeconds(s) >= SLEEP_LIMIT_SECONDS) return { kind: "sleep", command: s };
    if (SERVERS.some((r) => r.test(s))) return { kind: "server", command: s };
    if (block.some((r) => r.test(s)) || LONG.some((r) => r.test(s))) return { kind: "long", command: s };
  }
  return null;
}

export function reason({ kind, command }) {
  const name = command.length > 80 ? command.slice(0, 77) + "..." : command;
  if (kind === "sleep")
    return `meanwhile: \`${name}\` would leave you idle. Do not sleep to wait. Continue with independent work on the task; you are notified when a background command finishes. If nothing independent is left, tell the user what you are waiting for and end your turn.`;
  const why = kind === "server" ? "does not exit on its own" : "can take a while and would block you";
  return `meanwhile: \`${name}\` ${why}. Run the same command again with run_in_background: true, then continue with work on the task that does not depend on its result. If you have measured that it finishes in under 30 seconds here, append \`# meanwhile:ok\` to run it in the foreground.`;
}

function loadConfig(dir) {
  try { return JSON.parse(readFileSync(join(dir, ".claude", "meanwhile.json"), "utf8")) ?? {}; }
  catch { return {}; }
}

function main() {
  // With background tasks switched off, a denied command could never run.
  if (process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS || process.env.MEANWHILE_DISABLE) return;
  const input = JSON.parse(readFileSync(0, "utf8"));
  if (input.tool_input?.run_in_background) return;
  const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const hit = check(input.tool_input?.command, loadConfig(dir));
  if (!hit) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason(hit),
    },
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch { /* let the command through */ }
}
