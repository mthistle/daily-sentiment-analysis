import { test } from "node:test";
import assert from "node:assert/strict";
import { alertSlack, checkGithubAuth } from "../agent/lib/github_preflight.ts";

const env = { GITHUB_REPO: "o/r", GITHUB_TOKEN: "t", SLACK_WEBHOOK_URL: "https://hooks.example/x" };
const respond = (status: number) => (async () => new Response("{}", { status })) as unknown as typeof fetch;

test("passes on 200", async () => {
  assert.deepEqual(await checkGithubAuth(env, respond(200)), { ok: true });
});

test("fails on 401 with a rotate hint", async () => {
  const r = await checkGithubAuth(env, respond(401));
  assert.equal(r.ok, false);
  assert.match((r as { reason: string }).reason, /401/);
});

test("fails on 403 and 404 (no repo access)", async () => {
  assert.equal((await checkGithubAuth(env, respond(403))).ok, false);
  assert.equal((await checkGithubAuth(env, respond(404))).ok, false);
});

test("does not abort on GitHub 5xx or network errors", async () => {
  assert.equal((await checkGithubAuth(env, respond(503))).ok, true);
  const boom = (async () => { throw new Error("net"); }) as unknown as typeof fetch;
  assert.equal((await checkGithubAuth(env, boom)).ok, true);
});

test("fails when token or repo is missing", async () => {
  assert.equal((await checkGithubAuth({}, respond(200))).ok, false);
});

test("alertSlack posts once per process", async () => {
  let calls = 0;
  const f = (async () => { calls++; return new Response("ok"); }) as unknown as typeof fetch;
  await alertSlack("x", env, f);
  await alertSlack("x", env, f);
  assert.equal(calls, 1);
});
