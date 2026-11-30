import { Hono } from 'hono';
import {
  getAnimeDetail,
  getAnimeDirectory,
  getCompleted,
  getLatest,
  getOngoing,
  syncAnime,
} from '../services/scraper/index.js';
import { jsonError, jsonOk, json404, PER_PAGE } from '../lib/helpers.js';

export const animeRoute = new Hono();

const parsePage = (value: string | undefined) => {
  const page = parseInt(value || '1');
  return Number.isFinite(page) && page > 0 ? page : 1;
};

// ── GET /ongoing ──
animeRoute.get('/ongoing', async (c) => {
  try {
    const { items, meta } = await getOngoing(parsePage(c.req.query('page')));
    return jsonOk(c, items, meta);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil daftar anime ongoing');
  }
});

// ── GET /latest-episodes ──
animeRoute.get('/latest-episodes', async (c) => {
  try {
    const { items, meta } = await getLatest(parsePage(c.req.query('page')));
    return jsonOk(c, items, meta);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil rilis episode terbaru');
  }
});

// ── GET /completed ──
animeRoute.get('/completed', async (c) => {
  try {
    const { items, meta } = await getCompleted(parsePage(c.req.query('page')));
    return jsonOk(c, items, meta);
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil daftar anime completed');
  }
});

// ── GET /anime-list ──
animeRoute.get('/anime-list', async (c) => {
  const initial = (c.req.query('initial') || '').toUpperCase();
  const page = parsePage(c.req.query('page'));

  if (initial && initial !== '#' && !/^[A-Z]$/.test(initial)) {
    return c.json({ status: false, message: 'Invalid initial filter' }, 400);
  }

  try {
    const all = await getAnimeDirectory();
    let filtered = all;

    if (initial === '#') {
      filtered = all.filter((item) => !/^[A-Za-z]/.test(item.title));
    } else if (initial) {
      filtered = all.filter((item) => item.title.toUpperCase().startsWith(initial));
    }

    const start = (page - 1) * PER_PAGE;
    const items = filtered.slice(start, start + PER_PAGE);

    return jsonOk(c, items, {
      page,
      per_page: PER_PAGE,
      total: filtered.length,
      total_pages: Math.ceil(filtered.length / PER_PAGE),
      initial: initial || null,
    });
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil direktori anime');
  }
});

// ── GET /anime/:endpoint ──
animeRoute.get('/anime/:endpoint', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await getAnimeDetail(endpoint);
    if (!data) return json404(c, 'Anime tidak ditemukan');
    return jsonOk(c, { ...data, total_episodes: data.total_eps });
  } catch (error: any) {
    return jsonError(c, error, 'Gagal mengambil detail anime');
  }
});

// ── POST /anime/:endpoint/sync ──
animeRoute.post('/anime/:endpoint/sync', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await syncAnime(endpoint);
    if (!data) return json404(c, 'Gagal menyinkronkan anime dari Otakudesu');
    c.header('X-RateLimit-Limit', '1');
    c.header('X-RateLimit-Remaining', '1');
    return jsonOk(
      c,
      { ...data, total_episodes: data.total_eps },
      { message: 'Data anime berhasil diperbarui dari Otakudesu!' },
    );
  } catch (error: any) {
    return jsonError(c, error, 'Gagal menyinkronkan anime');
  }
});

// ── POST /internal/scrape/:endpoint (kompatibilitas) ──
animeRoute.post('/internal/scrape/:endpoint', async (c) => {
  const endpoint = c.req.param('endpoint');
  try {
    const data = await syncAnime(endpoint);
    if (!data) return json404(c, 'Gagal scrape anime');
    return jsonOk(c, { ...data, total_episodes: data.total_eps }, { message: 'Scrape completed' });
  } catch (error: any) {
    return jsonError(c, error, 'Gagal scrape anime');
  }
});
