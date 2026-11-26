// @ts-check
// Regenerate api/_providers/samples/*.json from the saved upstream samples. Usage: npm run samples
import { writeFileSync } from 'node:fs';
import { isMain } from './lib/is-main.js';
import { buildSamples } from './lib/samples.js';

if (isMain(import.meta.url)) {
  const samples = await buildSamples();
  for (const [id, sample] of Object.entries(samples)) {
    writeFileSync(new URL(`../api/_providers/samples/${id}.json`, import.meta.url), JSON.stringify(sample, null, 2) + '\n');
    console.log(`api/_providers/samples/${id}.json: ${sample.items.length} items`);
  }
}
