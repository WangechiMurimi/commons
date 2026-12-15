#!/usr/bin/env node
// PreToolUse guard for gh commands that publish text. Lefthook keeps the design
// canvas link out of git, but a PR body, comment or review goes straight to
// GitHub, where it is emailed and indexed before anyone can take it back. This
// also refuses unfilled placeholders such as "#ISSUE", which once reached a PR.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

const CANVAS_LINK = /claude\.ai\/artifact\/[A-Za-z0-9-]{8,}/;
const PLACEHOLDER = /(?<![\w&/])#(?:ISSUE|NNN|N|PR|XXX|TODO|TBD)\b/;
const PUBLISHES =
  /\bgh\s+(?:(?:pr|issue)\s+(?:create|edit|comment|review|close)|release\s+(?:create|edit)|api)\b/;

function readStdin() {
  return new Promise((done) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => (data += chunk));
    process.stdin.on("end", () => done(data));
  });
}

// Body files are often named through a shell variable set earlier in the same
// command (S="..."; gh pr create --body-file "$S/pr.md"), so expand those.
function expandVariables(command) {
  const vars = new Map();
  for (const [, name, quoted, bare] of command.matchAll(
    /(?:^|[\s;&(])([A-Za-z_]\w*)=(?:"([^"]*)"|'([^']*)'|([^\s;&]+))/g,
  )) {
    vars.set(name, quoted ?? bare ?? "");
  }
  return (text) =>
    text.replace(/\$\{?([A-Za-z_]\w*)\}?/g, (whole, name) =>
      vars.has(name) ? vars.get(name) : whole,
    );
}

// Returns the body files named in the command (--body-file, -F body=@, or a
// `cat` substitution), readable or not. A path the hook
// can't resolve (such as "$TMPDIR/pr.md", whose value the hook doesn't know) is
// returned too, so the caller refuses it rather than posting it unchecked.
function bodyFiles(command, cwd) {
  const expand = expandVariables(command);
  const files = [];
  const patterns = [
    /--body-file[=\s]+(?:"([^"]+)"|'([^']+)'|(\S+))/g,
    /-F\s+body=@(?:"([^"]+)"|'([^']+)'|(\S+))/g,
    // --body "$(cat file)" or "$(< file)": the shell inlines the file, so the
    // command string only holds the substitution, not the text.
    /\$\(\s*(?:cat\s+|<\s*)(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/g,
    /`\s*cat\s+(?:"([^"]+)"|'([^']+)'|([^\s`]+))\s*`/g,
  ];
  for (const pattern of patterns) {
    for (const [, a, b, c] of command.matchAll(pattern)) {
      const raw = expand(a ?? b ?? c ?? "");
      if (!raw || raw === "-") continue;
      files.push(isAbsolute(raw) ? raw : resolve(cwd, raw));
    }
  }
  return files;
}

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
}

const input = JSON.parse((await readStdin()) || "{}");
const command = input.tool_input?.command;
if (typeof command !== "string" || !PUBLISHES.test(command)) process.exit(0);

const texts = [command];
for (const file of bodyFiles(command, input.cwd ?? process.cwd())) {
  if (!existsSync(file)) {
    deny(
      `Refused: couldn't read the body file "${file}" to check it. Pass an absolute path, without shell variables the hook can't expand.`,
    );
    process.exit(0);
  }
  texts.push(readFileSync(file, "utf8"));
}
const text = texts.join("\n");

if (CANVAS_LINK.test(text)) {
  deny(
    "Refused: the text contains a design canvas link, which carries a share key. Remove it before posting to GitHub.",
  );
} else {
  const placeholder = text.match(PLACEHOLDER);
  if (placeholder) {
    deny(
      `Refused: the text still has the placeholder "${placeholder[0]}". Fill in the real number before posting to GitHub.`,
    );
  }
}
