import { Hono } from 'hono';
import { getGenreAnime, getGenres } from '../services/scraper/index.js';
import { jsonError, jsonOk } from '../lib/helpers.js';

export const genreRoute = new Hono();

// ── GET /genres ──
genreRoute.get('/genres', async (c) => {
  try {
    const data = await getGenres();
    return jsonOk(c, data);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil daftar genre');
  }
});

// ── GET /genres/:genre ──
genreRoute.get('/genres/:genre', async (c) => {
  const genre = decodeURIComponent(c.req.param('genre'));
  const page = Math.max(1, parseInt(c.req.query('page') || '1') || 1);

  try {
    const { items, meta } = await getGenreAnime(genre, page);
    return jsonOk(c, items, meta);
  } catch (error: any) {
    return jsonError(c, error, `Gagal mengambil genre "${genre}"`);
  }
});
