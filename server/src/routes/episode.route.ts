import { Hono } from 'hono';
import { getEpisodeDetail, syncEpisode } from '../services/scraper/index.js';
import { jsonError, jsonOk, json404 } from '../lib/helpers.js';

export const episodeRoute = new Hono();

// ── GET /episode/:endpoint ──
episodeRoute.get('/episode/:endpoint', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await getEpisodeDetail(endpoint);
    if (!data) return json404(c, 'Episode tidak ditemukan');
    return jsonOk(c, data);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil detail episode');
  }
});

// ── POST /episode/:endpoint/sync ──
episodeRoute.post('/episode/:endpoint/sync', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await syncEpisode(endpoint);
    if (!data) return json404(c, 'Gagal menyinkronkan episode dari Otakudesu');
    c.header('X-RateLimit-Limit', '1');
    c.header('X-RateLimit-Remaining', '1');
    return jsonOk(c, data, { message: 'Link episode berhasil diperbarui dari Otakudesu!' });
  } catch (error: any) {
    return jsonError(c, error, 'Gagal menyinkronkan episode');
  }
});
