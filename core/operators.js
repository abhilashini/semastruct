// @ts-check
// Built-in transform operators. The set is fixed by design: no code in config.
import { register } from './registry.js';

/** @param {any} v */
const list = (v) => (Array.isArray(v) ? v : String(v).split(',').map((s) => s.trim()));

register('operator', '<', (a, b) => Number(a) < Number(b));
register('operator', '>', (a, b) => Number(a) > Number(b));
register('operator', '==', (a, b) => String(a) === String(b));
register('operator', 'in', (a, b) => list(b).map(String).includes(String(a)));
