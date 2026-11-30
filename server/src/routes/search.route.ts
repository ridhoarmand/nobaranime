import { Hono } from 'hono';
import { getSearch } from '../services/scraper/index.js';
import { jsonError, jsonOk } from '../lib/helpers.js';

export const searchRoute = new Hono();

// ── GET /search ──
searchRoute.get('/search', async (c) => {
  const query = c.req.query('q');
  if (!query || !query.trim()) {
    return c.json({ status: false, message: 'Query parameter "q" is required' }, 400);
  }

  const limit = Math.min(Math.max(parseInt(c.req.query('limit') || '50') || 50, 1), 100);

  try {
    const data = await getSearch(query.trim(), limit);
    return jsonOk(c, data);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mencari anime');
  }
});
