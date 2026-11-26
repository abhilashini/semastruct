// Works both as a Vercel Node function and under the local dev server (server.js).
// Reports which provider keys are configured (names and true/false), never their values.
// The key names come from the provider registry, so a new provider shows up here by itself.
import { keyStatus } from './_providers/index.js';

export default function handler(req, res) {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ ok: true, keys: keyStatus(process.env) }));
}
