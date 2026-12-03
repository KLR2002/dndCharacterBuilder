import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// The warning script runs against a throwaway repository with a real bare `origin`, so the
// remote-tracking ref it reads is the one `git push` would update.
const scriptPath = path.join(process.cwd(), "scripts", "origin-master-warning.sh");
// A git hook exports GIT_DIR and friends, which would point these commands at the repository that
// runs the test. The environment is passed on without them.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))) as NodeJS.ProcessEnv;
// The repository's own hooks (core.hooksPath) would run on the throwaway commits, so they are off.
const gitArgs = [
  "-c",
  "user.name=test",
  "-c",
  "user.email=test@example.invalid",
  "-c",
  "commit.gpgsign=false",
  "-c",
  "core.hooksPath=/dev/null",
];

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", [...gitArgs, ...args], { cwd, env, encoding: "utf-8", stdio: "pipe" }).trim();
}

function commit(cwd: string, name: string) {
  git(cwd, "commit", "--allow-empty", "-m", name);
}

function runWarning(cwd: string, branch: string) {
  return new Promise<{ status: number; output: string }>((resolve) => {
    execFile("bash", [scriptPath, branch], { cwd, env, encoding: "utf-8" }, (error, stdout, stderr) => {
      const status = error === null ? 0 : typeof error.code === "number" ? error.code : 1;
      resolve({ status, output: `${stdout}${stderr}` });
    });
  });
}

// Builds a clone whose `origin/master` is two commits ahead of the integration branch, which was
// cut from the first commit.
function setUpStaleIntegration() {
  const root = mkdtempSync(path.join(tmpdir(), "origin-master-warning-"));
  const origin = path.join(root, "origin.git");
  const work = path.join(root, "work");
  git(root, "init", "--bare", "--initial-branch=master", origin);
  git(root, "init", "--initial-branch=master", work);
  commit(work, "first");
  git(work, "remote", "add", "origin", origin);
  git(work, "push", "-q", "origin", "master");
  git(work, "branch", "integration");
  commit(work, "second");
  commit(work, "third");
  git(work, "push", "-q", "origin", "master");
  git(work, "checkout", "-q", "integration");
  return { root, work };
}

test("warns with the count of origin/master commits the integration branch lacks", async () => {
  const { root, work } = setUpStaleIntegration();
  try {
    const result = await runWarning(work, "integration");
    assert.match(result.output, /integration lacks 2 origin\/master commit\(s\)/);
    assert.equal(result.status, 0, result.output);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("prints nothing when the integration branch contains origin/master", async () => {
  const { root, work } = setUpStaleIntegration();
  try {
    git(work, "merge", "-q", "--ff-only", "origin/master");
    const result = await runWarning(work, "integration");
    assert.equal(result.output, "");
    assert.equal(result.status, 0, result.output);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("prints nothing when there is no origin remote", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "origin-master-warning-"));
  const work = path.join(root, "work");
  try {
    git(root, "init", "--initial-branch=master", work);
    commit(work, "first");
    git(work, "branch", "integration");
    const result = await runWarning(work, "integration");
    assert.equal(result.output, "");
    assert.equal(result.status, 0, result.output);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
