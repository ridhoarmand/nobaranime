import { Hono } from 'hono';
import { getSchedule } from '../services/scraper/index.js';
import { jsonError, jsonOk } from '../lib/helpers.js';

export const scheduleRoute = new Hono();

// ── GET /schedule ──
scheduleRoute.get('/schedule', async (c) => {
  try {
    const refresh = ['1', 'true', 'yes'].includes((c.req.query('refresh') || '').toLowerCase());
    const schedule = await getSchedule(refresh);
    return jsonOk(c, schedule);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil jadwal rilis');
  }
});
