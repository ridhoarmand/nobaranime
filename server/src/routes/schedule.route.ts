import { Hono } from 'hono';
import { getSchedule } from '../services/scraper/index.js';
import { jsonError, jsonOk } from '../lib/helpers.js';

export const scheduleRoute = new Hono();

// ── GET /schedule ──
scheduleRoute.get('/schedule', async (c) => {
  try {
    const schedule = await getSchedule();
    return jsonOk(c, schedule);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil jadwal rilis');
  }
});
