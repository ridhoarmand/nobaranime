import { useEffect, useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, BellRing, Calendar, Grid, ListFilter, Loader2, PlayCircle, RefreshCw } from 'lucide-react';
import { AnimeApi } from '../lib/api';
import { AnimeHero } from '../components/anime/AnimeHero';
import { AnimeCard } from '../components/anime/AnimeCard';
import { useWatchHistory, type WatchHistoryItem } from '../hooks/useWatchHistory';
import { useAnimePreferences } from '../hooks/useAnimePreferences';
import { useIntersectionObserver } from '../hooks/useIntersectionObserver';
import { groupAnimeByReleaseWeek, sortAnimeByReleaseDate } from '../lib/animeDates';
import type { Anime } from '../types/anime';

const PER_PAGE = 25;

export function Home() {
  const { history, isLoaded: watchHistoryLoaded } = useWatchHistory();
  const { followed, isLoaded: prefLoaded } = useAnimePreferences();
  const { ref: loadMoreRef, inView } = useIntersectionObserver({ rootMargin: '600px' });

  const {
    data: latestPages,
    isLoading: latestLoading,
    isError: latestError,
    refetch: refetchLatest,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['latest-episodes'],
    queryFn: ({ pageParam }) => AnimeApi.getLatestEpisodes(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const page = lastPage.page ?? 1;
      if (typeof lastPage.total_pages === 'number') {
        return page < lastPage.total_pages ? page + 1 : undefined;
      }
      return lastPage.data.length >= PER_PAGE ? page + 1 : undefined;
    },
    refetchInterval: (query) => (query.state.data?.pages[0]?.data?.length ? false : 10000),
  });

  const { data: completed, isLoading: completedLoading } = useQuery({
    queryKey: ['completed', 1],
    queryFn: () => AnimeApi.getCompleted(1),
    refetchInterval: (query) => (query.state.data?.data?.length ? false : 10000),
  });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const latestAnime = useMemo(() => {
    const seen = new Set<string>();
    const items: Anime[] = [];

    for (const page of latestPages?.pages ?? []) {
      for (const anime of page.data) {
        if (seen.has(anime.endpoint)) continue;
        seen.add(anime.endpoint);
        items.push(anime);
      }
    }

    return items;
  }, [latestPages]);

  const latestByEndpoint = useMemo(
    () => new Map(latestAnime.map((anime) => [anime.endpoint, anime])),
    [latestAnime],
  );

  const releaseGroups = useMemo(() => groupAnimeByReleaseWeek(latestAnime), [latestAnime]);

  const continueWatchingList = useMemo(() => {
    const seen = new Set<string>();
    const items: WatchHistoryItem[] = [];

    for (const item of history) {
      if (item.completed || item.progressPercent <= 0 || seen.has(item.animeSlug)) continue;
      seen.add(item.animeSlug);
      items.push(item);
      if (items.length >= 10) break;
    }

    return items;
  }, [history]);

  const getWatchLink = (item: WatchHistoryItem) =>
    item.episodeSlug && item.episodeSlug !== item.animeSlug
      ? `/anime/${item.animeSlug}/${item.episodeSlug}`
      : `/anime/${item.animeSlug}`;

  const followedAnime = useMemo<Anime[]>(
    () =>
      followed.slice(0, 14).map((item) => {
        const latest = latestByEndpoint.get(item.slug);
        if (latest) return latest;

        return {
          id: 0,
          title: item.title,
          endpoint: item.slug,
          thumb: item.thumb,
          status: item.status ?? 'Ongoing',
          broadcast_day: null,
        } satisfies Anime;
      }),
    [followed, latestByEndpoint],
  );

  const heroAnime = useMemo(() => sortAnimeByReleaseDate(latestAnime).slice(0, 5), [latestAnime]);

  if (latestLoading && completedLoading) {
    return (
      <main className="bg-black min-h-screen pb-20 pt-20 flex justify-center items-center">
        <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="bg-black min-h-screen pb-20">
      {heroAnime.length > 0 && <AnimeHero animes={heroAnime} />}

      <div className="mx-auto px-4 sm:px-6 lg:px-8 sm:mt-6 mt-4 grid grid-cols-3 gap-2 sm:gap-4">
        <Link to="/schedule" className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-2.5 sm:py-3 bg-zinc-900/80 hover:bg-red-600 rounded-xl transition-all font-bold whitespace-nowrap text-[11px] sm:text-base text-gray-300 hover:text-white">
          <Calendar className="w-5 h-5 sm:w-5 sm:h-5" /> <span>Schedule</span>
        </Link>
        <Link to="/genres" className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-2.5 sm:py-3 bg-zinc-900/80 hover:bg-blue-600 rounded-xl transition-all font-bold whitespace-nowrap text-[11px] sm:text-base text-gray-300 hover:text-white">
          <Grid className="w-5 h-5 sm:w-5 sm:h-5" /> <span>Genres</span>
        </Link>
        <Link to="/list" className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-6 py-2.5 sm:py-3 bg-zinc-900/80 hover:bg-green-600 rounded-xl transition-all font-bold whitespace-nowrap text-[11px] sm:text-base text-gray-300 hover:text-white">
          <ListFilter className="w-5 h-5 sm:w-5 sm:h-5" /> <span>Directory</span>
        </Link>
      </div>

      <div className="mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-12 sm:pt-6 space-y-12 sm:space-y-16">
        {watchHistoryLoaded && continueWatchingList.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <span className="w-1 h-8 bg-amber-500 rounded-full" />
                Lanjut Nonton
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {continueWatchingList.map((item) => (
                <Link
                  key={`${item.animeSlug}::${item.episodeSlug}`}
                  to={getWatchLink(item)}
                  className="group rounded-xl border border-amber-500/25 bg-zinc-900/70 p-3 hover:bg-zinc-800/80 transition-colors"
                >
                  <div className="flex gap-3">
                    <img src={item.animeThumb} alt={item.animeTitle} referrerPolicy="no-referrer" className="h-20 w-14 rounded-md object-cover shrink-0" loading="lazy" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white line-clamp-2 group-hover:text-amber-200 transition-colors">{item.animeTitle}</p>
                      <p className="mt-1 text-xs text-zinc-400">
                        {item.episodeNumber > 0 ? `Episode ${item.episodeNumber}` : 'Lanjutkan menonton'}
                      </p>
                      <div className="mt-2 h-1.5 rounded-full bg-zinc-700 overflow-hidden">
                        <div className="h-full bg-amber-500" style={{ width: `${Math.min(100, Math.round(item.progressPercent))}%` }} />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-amber-200/90">
                        <span>{Math.round(item.progressPercent)}%</span>
                        <span className="inline-flex items-center gap-1"><PlayCircle className="w-3.5 h-3.5" />Lanjut</span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {prefLoaded && followedAnime.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <span className="w-1 h-8 bg-emerald-500 rounded-full" />
                Update Anime yang Kamu Ikuti
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {followedAnime.map((anime) => (
                <div key={anime.endpoint} className="relative">
                  <AnimeCard anime={anime} showReleaseDayBadge directToLatestEpisode />
                  <div className="pointer-events-none absolute top-2 left-2 rounded-md bg-emerald-600/90 px-2 py-1 text-[10px] font-bold text-white shadow-sm inline-flex items-center gap-1">
                    <BellRing className="w-3 h-3" />
                    Followed
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <span className="w-1 h-8 bg-red-600 rounded-full" />
              Rilisan Terbaru
            </h2>
            {latestAnime.length > 0 && (
              <span className="text-xs font-semibold text-zinc-500">
                {latestAnime.length} rilisan dimuat
              </span>
            )}
          </div>

          {latestError ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-900/40 bg-red-950/20 py-14 text-center">
              <AlertCircle className="w-10 h-10 text-red-500" />
              <p className="text-gray-300 font-medium">Gagal memuat rilisan terbaru.</p>
              <button
                type="button"
                onClick={() => refetchLatest()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
              >
                <RefreshCw className="w-4 h-4" />
                Coba Lagi
              </button>
            </div>
          ) : latestLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
              {Array.from({ length: 14 }).map((_, idx) => (
                <div key={idx} className="aspect-[2/3] md:aspect-[3/4] rounded-lg md:rounded-xl bg-zinc-900 animate-pulse" />
              ))}
            </div>
          ) : releaseGroups.length > 0 ? (
            <div className="space-y-10">
              {releaseGroups.map((group) => (
                <div key={group.label}>
                  <div className="flex items-center gap-3 mb-4 border-b border-white/10 pb-2">
                    <h3 className="text-xl font-bold text-gray-300">{group.label}</h3>
                    <span className="rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-500">
                      {group.animes.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
                    {group.animes.map((anime) => (
                      <AnimeCard key={anime.endpoint} anime={anime} showReleaseDayBadge directToLatestEpisode />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-white/5 bg-zinc-900/40 py-14 text-center text-sm text-gray-400">
              Belum ada rilisan terbaru.
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white flex items-center gap-2">
              <span className="w-1 h-8 bg-blue-600 rounded-full" />
              Completed Anime
            </h2>
            <Link to="/completed" className="text-sm text-gray-400 hover:text-red-500 transition-colors">
              View All
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
            {completed?.data && completed.data.length > 0 ? (
              completed.data.slice(0, 14).map((item) => (
                <AnimeCard key={item.id} anime={item} />
              ))
            ) : (
              Array.from({ length: 7 }).map((_, idx) => (
                <div key={idx} className="aspect-[2/3] md:aspect-[3/4] rounded-lg md:rounded-xl bg-zinc-900 animate-pulse" />
              ))
            )}
          </div>
        </section>

        <div ref={loadMoreRef} className="h-2" aria-hidden="true" />

        {isFetchingNextPage && (
          <div className="flex justify-center py-4">
            <Loader2 className="w-8 h-8 text-red-600 animate-spin" />
          </div>
        )}

        {hasNextPage && !isFetchingNextPage && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              onClick={() => fetchNextPage()}
              className="rounded-lg border border-white/10 bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-gray-300 transition hover:border-red-500/40 hover:text-white"
            >
              Muat lebih banyak rilisan
            </button>
          </div>
        )}

        {!hasNextPage && latestAnime.length > 0 && (
          <p className="text-center text-sm text-zinc-500">Semua rilisan sudah dimuat.</p>
        )}
      </div>
    </main>
  );
}
