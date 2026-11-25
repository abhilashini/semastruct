// @ts-check
import { ProviderError, decodeEntities, getJson, intParam, needKey } from '../_lib/provider.js';

export default {
  id: 'youtube',
  allowedParams: ['q', 'maxResults'],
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
      key: needKey(env, 'YT_DATA_KW'),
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
};
