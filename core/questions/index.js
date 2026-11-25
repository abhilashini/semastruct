// @ts-check
// Built-in question types, registered the same way an app's extend.js registers its own.
import { register } from '../registry.js';
import multi from './multi.js';
import single from './single.js';
import slider from './slider.js';
import text from './text.js';

register('question', 'single', single);
register('question', 'multi', multi);
register('question', 'slider', slider);
register('question', 'text', text);
