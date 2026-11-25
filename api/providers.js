// GET /api/providers -> { youtube: ['q', ...], ... }. Lets the browser validate configs and the admin list params.
import { providerParams } from './_providers/index.js';

export default function handler(req, res) {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'public, max-age=300');
  res.end(JSON.stringify(providerParams()));
}
