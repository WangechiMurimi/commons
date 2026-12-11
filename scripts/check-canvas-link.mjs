#!/usr/bin/env node
// The design canvas link carries a share key, so it must never reach git.
// Modes: `staged` (pre-commit), `msg <file>` (commit-msg), `push` (pre-push:
// every commit not yet on a remote, messages included).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const LINK = /claude\.ai\/artifact\/[A-Za-z0-9-]{8,}/;

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function sources(mode, arg) {
  if (mode === "staged") return git("diff", "--cached", "-U0", "--no-color");
  if (mode === "msg" && arg) return readFileSync(arg, "utf8");
  if (mode === "push")
    return git("log", "-p", "--no-color", "HEAD", "--not", "--remotes");
  throw new Error("usage: check-canvas-link.mjs staged | msg <file> | push");
}

const [mode, arg] = process.argv.slice(2);
const hits = sources(mode, arg)
  .split("\n")
  .filter((line) => !line.startsWith("-") && LINK.test(line));

if (hits.length > 0) {
  console.error(
    `Refused: found ${hits.length} design canvas link(s). Keep the link in .design-sync.local only.`,
  );
  process.exit(1);
}
