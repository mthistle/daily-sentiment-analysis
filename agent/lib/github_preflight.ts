// Preflight: prove GITHUB_TOKEN can read the archive repo before the run spends
// search and model tokens on a briefing it cannot commit. On failure it alerts
// Slack directly (not via the model), so the alert does not depend on the model
// following instructions.

export type PreflightResult = { ok: true } | { ok: false; reason: string };

type Env = Record<string, string | undefined>;

export async function checkGithubAuth(
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<PreflightResult> {
  const repo = env.GITHUB_REPO;
  const token = env.GITHUB_TOKEN;
  if (!repo || !token) return { ok: false, reason: "GITHUB_TOKEN or GITHUB_REPO is not set." };

  let res: Response;
  try {
    res = await fetchImpl(`https://api.github.com/repos/${repo}`, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/vnd.github+json",
        "user-agent": "daily-sentiment-analysis-agent",
      },
    });
  } catch {
    // Network blip: don't abort the run over it; the commit step will surface real failures.
    return { ok: true };
  }

  if (res.ok) return { ok: true };
  if (res.status === 401) {
    return { ok: false, reason: "GitHub rejected GITHUB_TOKEN (401 Bad credentials): expired or revoked. Rotate it in Vercel and redeploy." };
  }
  if (res.status === 403 || res.status === 404) {
    return { ok: false, reason: `GITHUB_TOKEN cannot access ${repo} (${res.status}). Check the token's repository access and Contents permission.` };
  }
  // 5xx or rate limit: GitHub's problem, not ours. Let the run proceed.
  return { ok: true };
}

let alerted = false; // one Slack alert per process, even if the model retries the tool

export async function alertSlack(reason: string, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (alerted || !env.SLACK_WEBHOOK_URL) return;
  alerted = true;
  const text = `Daily briefing aborted before research: ${reason}`;
  try {
    await fetchImpl(env.SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
  } catch {
    // Nothing more we can do; the tool result still tells the model to stop.
  }
}
