import type { Anime } from '../types/anime';

const FALLBACK_GROUP_LABEL = 'MUNGKIN KAMU SUKA';

const GROUP_ORDER = [
  'MINGGU INI',
  '1 MINGGU LALU',
  '2 MINGGU LALU',
  '3 MINGGU LALU',
  '4+ MINGGU LALU',
  FALLBACK_GROUP_LABEL,
];

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface AnimeReleaseGroup {
  label: string;
  animes: Anime[];
}

export const getAnimeReleaseDate = (anime: Anime): string | null =>
  anime.last_episode_date || anime.latest_episode?.date || null;

const parseReleaseDate = (value: string | null): Date | null => {
  if (!value) return null;

  const dateOnly = value.split(' ')[0];
  const parts = dateOnly.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (parts) {
    const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getReleaseTimestamp = (anime: Anime): number => parseReleaseDate(getAnimeReleaseDate(anime))?.getTime() ?? 0;

export const sortAnimeByReleaseDate = (animes: Anime[]): Anime[] =>
  [...animes].sort((a, b) => {
    const timeA = getReleaseTimestamp(a);
    const timeB = getReleaseTimestamp(b);
    if (timeA === 0 && timeB === 0) return 0;
    if (timeA === 0) return 1;
    if (timeB === 0) return -1;
    return timeB - timeA;
  });

export const groupAnimeByReleaseWeek = (animes: Anime[]): AnimeReleaseGroup[] => {
  const groups = new Map<string, Anime[]>();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const todayDay = today.getDay() || 7;
  const currentMonday = new Date(today);
  currentMonday.setDate(today.getDate() - (todayDay - 1));

  for (const anime of animes) {
    const date = parseReleaseDate(getAnimeReleaseDate(anime));
    let label = FALLBACK_GROUP_LABEL;

    if (date) {
      date.setHours(0, 0, 0, 0);
      const diffDays = (today.getTime() - date.getTime()) / DAY_MS;

      if (diffDays <= 30) {
        const dateDay = date.getDay() || 7;
        const dateMonday = new Date(date);
        dateMonday.setDate(date.getDate() - (dateDay - 1));

        const diffWeeks = Math.round((currentMonday.getTime() - dateMonday.getTime()) / WEEK_MS);
        if (diffWeeks <= 0) label = 'MINGGU INI';
        else if (diffWeeks === 1) label = '1 MINGGU LALU';
        else if (diffWeeks === 2) label = '2 MINGGU LALU';
        else if (diffWeeks === 3) label = '3 MINGGU LALU';
        else label = '4+ MINGGU LALU';
      }
    }

    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(anime);
  }

  return GROUP_ORDER.filter((label) => groups.has(label)).map((label) => ({
    label,
    animes: sortAnimeByReleaseDate(groups.get(label)!),
  }));
};
