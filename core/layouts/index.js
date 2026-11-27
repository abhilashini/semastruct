// @ts-check
import { register } from '../registry.js';
import grid from './grid.js';
import highlight from './highlight.js';
import list from './list.js';
import response from './response.js';
import timeline from './timeline.js';

register('layout', 'grid', grid);
register('layout', 'list', list);
register('layout', 'highlight', highlight);
register('layout', 'timeline', timeline);
register('layout', 'response', response);
