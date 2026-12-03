// @ts-check
import { ProviderError, decodeEntities, getJson, intParam, needKey } from '../_lib/provider.js';
import { defineProvider } from '../_lib/kit.js';
import sample from './samples/youtube.json' with { type: 'json' };

const KEY_ENV = 'YT_DATA_KW';

export default defineProvider({
  id: 'youtube',
  label: 'YouTube',
  keyEnv: KEY_ENV,
  quota: 'Each search costs 100 of the 10,000 free YouTube quota units per day. This server reuses an answer for 12 hours and makes at most 80 fresh searches a day.',
  attribution: { text: 'Videos from YouTube', url: 'https://www.youtube.com/' },
  // 80 searches x 100 units = 8,000 of the 10,000 daily units, which leaves room for the author's own tests and the admin's "Run live".
  limits: { cacheMs: 12 * 60 * 60 * 1000, perMinute: 10, perDay: 80 },
  inputs: [
    { name: 'q', label: 'Search text', type: 'text', required: true, help: 'The search text sent to YouTube.' },
    { name: 'maxResults', label: 'How many videos', type: 'number', required: false, min: 1, max: 12, default: 6, help: 'How many videos to return, 1 to 12 (default 6).' },
  ],
  apiRequests: [
    {
      label: 'Search videos', method: 'GET', url: 'https://www.googleapis.com/youtube/v3/search',
      query: { part: 'snippet', type: 'video', safeSearch: 'moderate', q: '{{q}}', maxResults: '{{maxResults}}', key: '{{key}}' },
    },
  ],
  displayFields: [
    { label: 'Video title', kind: 'text', path: 'snippet.title' },
    { label: 'Channel', kind: 'text', path: 'snippet.channelTitle' },
    { label: 'Thumbnail', kind: 'image', path: 'snippet.thumbnails.medium.url' },
    { label: 'Description', kind: 'text', path: 'snippet.description' },
    { label: 'Watch link', kind: 'link', template: 'https://www.youtube.com/watch?v={{id.videoId}}' },
  ],
  sample,
  /** @param {Record<string, string>} params @param {{env: any, fetch: typeof fetch}} ctx */
  async run(params, { env, fetch }) {
    const q = (params.q ?? '').trim();
    if (!q) throw new ProviderError(400, 'q is required');
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      safeSearch: 'moderate',
      q,
      maxResults: String(intParam(params.maxResults, { min: 1, max: 12, fallback: 6 })),
      key: needKey(env, KEY_ENV),
    }).toString();
    const body = await getJson(fetch, 'YouTube', url.href);
    const items = (body.items ?? []).map((/** @type {any} */ item) => ({
      ...item,
      snippet: {
        ...item.snippet,
        title: decodeEntities(item.snippet?.title),
        channelTitle: decodeEntities(item.snippet?.channelTitle),
        description: decodeEntities(item.snippet?.description),
      },
    }));
    return { items, meta: {} };
  },
});
