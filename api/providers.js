// GET /api/providers -> { youtube: { params: ['q', ...], required: ['q'], oneOf: [] }, ... }.
// Lets the browser validate configs (including required params) and the admin list params.
import { providerSchema } from './_providers/index.js';

export default function handler(req, res) {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'public, max-age=300');
  res.end(JSON.stringify(providerSchema()));
}
