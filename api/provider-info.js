// GET /api/provider-info -> what each provider is, its params, its quota note, and whether its key is set.
// Never returns a key value. Not cached, because key status changes when env vars change.
import { providerInfo } from './_providers/index.js';

export default function handler(req, res) {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(providerInfo(process.env)));
}
