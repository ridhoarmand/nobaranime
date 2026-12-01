import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, Clock3, RefreshCw, Star, Tv } from 'lucide-react';
import { Schedule, ScheduleAnime } from '../../types/anime';
import { ImageWithFallback } from '../ImageWithFallback';

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const ALL_DAYS = [...DAYS, 'Random'];

const getTodayName = () => {
  const day = new Date().getDay();
  return DAYS[day === 0 ? 6 : day - 1];
};

interface SchedulePageProps {
  schedule: Schedule;
  onRetry?: () => void;
  isRefreshing?: boolean;
}

function ScheduleCard({ anime }: { anime: ScheduleAnime }) {
  const totalEpisodes = anime.total_eps ?? anime.total_episodes ?? null;
  const availableEpisodes = anime.available_eps ?? 0;
  const episodeLabel = totalEpisodes
    ? `${availableEpisodes} / ${totalEpisodes} Eps`
    : availableEpisodes > 0
      ? `${availableEpisodes} Eps`
      : 'Jadwal rilis';

  return (
    <Link
      to={`/anime/${anime.endpoint}`}
      className="group flex gap-4 rounded-xl border border-white/5 bg-zinc-900/50 p-4 transition-all hover:border-red-600 hover:bg-zinc-900"
    >
      <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-lg shadow-lg">
        <ImageWithFallback
          src={anime.thumb}
          alt={anime.title}
          containerClassName="w-full h-full"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          fallbackText={anime.title}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-bold text-white transition-colors group-hover:text-red-400">
              {anime.title}
            </h3>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-600 transition group-hover:text-red-400" />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
            {anime.type && <span className="rounded bg-zinc-800 px-1.5 py-0.5">{anime.type}</span>}
            {typeof anime.score === 'number' && anime.score > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                <Star className="h-3 w-3 fill-current" />
                {anime.score}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Tv className="h-3 w-3" />
              {episodeLabel}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-zinc-500">
            <Clock3 className="h-3 w-3" />
            {anime.broadcast_day || 'Jadwal mingguan'}
          </span>
          {anime.last_episode_number ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 font-semibold text-red-300">
              Ep {anime.last_episode_number}
            </span>
          ) : (
            <span className="text-zinc-500">Belum ada episode</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function AnimeSchedule({ schedule, onRetry, isRefreshing = false }: SchedulePageProps) {
  const todayName = getTodayName();

  const dayEntries = ALL_DAYS.map((day) => ({
    day,
    items: [...(schedule[day] ?? [])].sort((a, b) => a.title.localeCompare(b.title)),
  }));

  const visibleDays = dayEntries.filter((entry) => entry.day !== 'Random' || entry.items.length > 0);
  const totalAnime = dayEntries.reduce((total, entry) => total + entry.items.length, 0);
  const [activeDay, setActiveDay] = useState(todayName);
  const activeEntry = visibleDays.find((entry) => entry.day === activeDay) ?? visibleDays[0] ?? dayEntries[0];

  return (
    <div className="mx-auto max-w-[1920px]">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-3xl font-bold text-white">
            <CalendarDays className="h-8 w-8 text-red-600" />
            Weekly Schedule
          </h1>
          <p className="mt-2 text-sm text-gray-400">
            Jadwal rilis anime mingguan{totalAnime > 0 ? ` — ${totalAnime} anime terdaftar` : '.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300">
            <Clock3 className="h-3.5 w-3.5" />
            Hari ini: {todayName}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-red-500/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>
      </div>

      <div className="mb-8 flex gap-2 overflow-x-auto border-b border-white/10 pb-3">
        {visibleDays.map(({ day, items }) => {
          const active = activeEntry.day === day;
          const isToday = day === todayName;

          return (
            <button
              key={day}
              type="button"
              onClick={() => setActiveDay(day)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-bold uppercase tracking-wider transition-all ${
                active
                  ? 'border-red-500 bg-red-500/10 text-red-300'
                  : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>{day}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-red-500/20 text-red-200' : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                {items.length}
              </span>
              {isToday && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                  Hari ini
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeEntry.items.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeEntry.items.map((anime) => (
            <ScheduleCard key={anime.endpoint} anime={anime} />
          ))}
        </div>
      ) : totalAnime === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/5 bg-zinc-900/40 px-6 py-16 text-center">
          <CalendarDays className="mb-4 h-12 w-12 text-zinc-700" />
          <h2 className="text-xl font-bold text-white">Jadwal belum tersedia</h2>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Data jadwal rilis belum bisa diambil dari sumber. Coba muat ulang beberapa saat lagi.
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRefreshing}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Coba Lagi
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-zinc-900/40 px-6 py-16 text-center">
          <p className="text-gray-400">
            Belum ada anime yang dijadwalkan pada hari <span className="font-semibold text-white">{activeEntry.day}</span>.
          </p>
        </div>
      )}
    </div>
  );
}
