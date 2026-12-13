import { eveChannel } from "eve/channels/eve";
import { httpBasic, localDev, vercelOidc } from "eve/channels/auth";

// Only enable Basic auth when a password is configured. eve's httpBasic hashes the
// expected password, and an undefined one throws (500 "Channel handler failed")
// instead of rejecting. Leaving it out lets the auth walk fall through to eve's
// fail-closed 401.
const basicPassword = process.env.ROUTE_AUTH_BASIC_PASSWORD;
if (!basicPassword) {
  console.warn("[eve channel] ROUTE_AUTH_BASIC_PASSWORD is not set: HTTP Basic triggers are disabled (401).");
}

export default eveChannel({
  auth: [
    // Open on localhost for `eve dev` and the REPL; ignored in production.
    localDev(),
    // Lets the eve TUI and your Vercel deployments reach the deployed agent.
    vercelOidc(),
    // Shared-secret access for manually triggering the deployed agent
    // (e.g. `curl -u test:$ROUTE_AUTH_BASIC_PASSWORD .../eve/v1/session`).
    ...(basicPassword
      ? [httpBasic({ username: process.env.ROUTE_AUTH_BASIC_USER ?? "test", password: basicPassword })]
      : []),
  ],
});
