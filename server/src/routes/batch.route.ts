import { Hono } from 'hono';
import { getBatchDetail } from '../services/scraper/index.js';
import { jsonError, jsonOk, json404 } from '../lib/helpers.js';

export const batchRoute = new Hono();

// ── GET /batch/:endpoint ──
batchRoute.get('/batch/:endpoint', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await getBatchDetail(endpoint);
    if (!data) return json404(c, 'Batch tidak ditemukan');
    return jsonOk(c, data);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil batch');
  }
});
