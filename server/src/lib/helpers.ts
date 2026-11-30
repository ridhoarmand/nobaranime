import ky from 'ky';

export const PER_PAGE = 25;

export const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const stableId = (value: string): number => {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
};

export const cleanEndpoint = (href: string | undefined): string => {
  if (!href) return '';
  if (href.includes('sharer') || href.includes('facebook.com') || href.includes('twitter.com') || href.includes('whatsapp.com')) {
    const match = href.match(/\/anime\/([^\/\?#]+)/i);
    if (match) return match[1].replace(/\/$/, '').trim();
    return '';
  }

  const match = href.match(/\/(episode|anime|batch|lengkap)\/([^\/\?#]+)/i);
  if (match) return match[2].replace(/\/$/, '').trim();

  return href
    .replace(/^https?:\/\/[^\/]+\/(episode|anime|batch|lengkap)\//i, '')
    .replace(/\/$/, '')
    .trim();
};

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const processBatch = async (tasks: (() => Promise<any>)[], batchSize = 1, delayMs = 800) => {
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize);
    await Promise.all(batch.map((fn) => fn()));
    if (i + batchSize < tasks.length) await delay(delayMs);
  }
};

export const cleanResolution = (rawText: string): string => {
  const t = rawText.toUpperCase();
  if (t.includes('1080')) return '1080p';
  if (t.includes('720')) return '720p';
  if (t.includes('480')) return '480p';
  if (t.includes('360')) return '360p';
  if (t.includes('240')) return '240p';
  return rawText.trim();
};

export const extractSize = (text: string): string | null => {
  if (!text) return null;
  const match = text.match(/(\d+(\.\d+)?\s*(MB|GB|KB))/i);
  return match ? match[0].trim() : null;
};

export const parseNumber = (text: string | null | undefined): number | null => {
  if (!text) return null;
  const match = text.match(/(\d+(\.\d+)?)/);
  return match ? parseFloat(match[1]) : null;
};

export const parseEpisodeNumber = (text: string, endpoint = ''): number | null => {
  const patterns = [
    /Episode\s+(\d+(?:\.\d+)?)/i,
    /Eps\.?\s*(\d+(?:\.\d+)?)/i,
    /(\d+(?:\.\d+)?)\s*Episode/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return parseFloat(match[1]);
  }
  const endpointMatch = endpoint.match(/episode-(\d+(?:\.\d+)?)/i);
  return endpointMatch ? parseFloat(endpointMatch[1]) : null;
};

const MONTHS: Record<string, string> = {
  januari: '01', jan: '01', january: '01',
  februari: '02', feb: '02', february: '02',
  maret: '03', mar: '03', march: '03',
  april: '04', apr: '04',
  mei: '05', may: '05',
  juni: '06', jun: '06', june: '06',
  juli: '07', jul: '07', july: '07',
  agustus: '08', agu: '08', aug: '08', august: '08',
  september: '09', sep: '09', sept: '09',
  oktober: '10', okt: '10', oct: '10', october: '10',
  november: '11', nov: '11',
  desember: '12', des: '12', dec: '12', december: '12',
};

const toIsoDate = (year: number, month: string, day: number): string => {
  const safeMonth = month.padStart(2, '0');
  const safeDay = String(day).padStart(2, '0');
  return `${year}-${safeMonth}-${safeDay}`;
};

export const parseIndonesianDate = (raw: string | null | undefined, fallbackYear = new Date().getFullYear()): string | null => {
  if (!raw) return null;
  const text = raw.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');

  const isoMatch = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) return toIsoDate(parseInt(isoMatch[1]), isoMatch[2], parseInt(isoMatch[3]));

  const parts = text.split(' ');
  if (parts.length >= 2) {
    const dayFirst = parseInt(parts[0]);
    const monthFirst = MONTHS[parts[1]?.toLowerCase()];
    if (!isNaN(dayFirst) && monthFirst) {
      const year = parts[2] && /^\d{2,4}$/.test(parts[2]) ? parseInt(parts[2].length === 2 ? `20${parts[2]}` : parts[2]) : fallbackYear;
      return toIsoDate(year, monthFirst, dayFirst);
    }

    const monthSecond = MONTHS[parts[0]?.toLowerCase()];
    const daySecond = parseInt(parts[1]);
    if (monthSecond && !isNaN(daySecond)) {
      const year = parts[2] && /^\d{2,4}$/.test(parts[2]) ? parseInt(parts[2].length === 2 ? `20${parts[2]}` : parts[2]) : fallbackYear;
      return toIsoDate(year, monthSecond, daySecond);
    }
  }

  const parsed = Date.parse(text);
  if (!isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return null;
};

export const parsePagination = ($: any, page: number, count: number, perPage = PER_PAGE) => {
  let maxPage = page;
  let foundPagination = false;

  $('.pagination .page-numbers, .pagination a, .page-numbers').each((_: number, el: any) => {
    foundPagination = true;
    const label = $(el).text().trim();
    const href = $(el).attr('href') || '';
    const labelNumber = parseInt(label);
    if (!isNaN(labelNumber)) maxPage = Math.max(maxPage, labelNumber);
    const hrefMatch = href.match(/\/page\/(\d+)/);
    if (hrefMatch) maxPage = Math.max(maxPage, parseInt(hrefMatch[1]));
  });

  if (count === 0 && page > 1) {
    maxPage = page - 1;
  } else if (!foundPagination) {
    maxPage = count >= perPage ? page + 1 : page;
  }

  const total = maxPage > page ? (maxPage - 1) * perPage + count : (page - 1) * perPage + count;

  return {
    page,
    per_page: perPage,
    total,
    total_pages: maxPage,
  };
};

export const sendTelegramAlert = async (message: string) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  try {
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    await ky.post(url, {
      json: {
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      },
      timeout: 5000,
    });
  } catch (e: any) {
    console.error('[Telegram] Failed to send alert:', e.message);
  }
};

export const jsonOk = (c: any, data: any, meta?: any) => c.json({ status: true, ...(meta || {}), data });

export const json404 = (c: any, message = 'Not found') => c.json({ status: false, message }, 404);

export const jsonError = (c: any, error: any, fallback = 'Gagal mengambil data dari sumber') => {
  console.error('[API Error]', error?.message || error);
  return c.json({ status: false, message: error?.message || fallback }, 502);
};
