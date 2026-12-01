import { useEffect, useMemo } from 'react';
import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { AnimeCard } from './AnimeCard';
import { Anime, AnimeResponse } from '../../types/anime';
import { useIntersectionObserver } from '../../hooks/useIntersectionObserver';
import { sortAnimeByReleaseDate } from '../../lib/animeDates';

interface AnimeListingPageProps {
  title: string;
  queryKey: QueryKey;
  fetchPage: (page: number) => Promise<AnimeResponse<Anime[]>>;
  showReleaseDayBadge?: boolean;
  directToLatestEpisode?: boolean;
  sortByDate?: boolean;
}

const PER_PAGE = 25;

export function AnimeListingPage({
  title,
  queryKey,
  fetchPage,
  showReleaseDayBadge = false,
  directToLatestEpisode = false,
  sortByDate = true,
}: AnimeListingPageProps) {
  const { ref, inView } = useIntersectionObserver({ rootMargin: '400px' });

  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const page = lastPage.page ?? 1;
      if (typeof lastPage.total_pages === 'number') {
        return page < lastPage.total_pages ? page + 1 : undefined;
      }
      return lastPage.data.length >= PER_PAGE ? page + 1 : undefined;
    },
  });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const animes = useMemo(() => {
    const seen = new Set<string>();
    const items: Anime[] = [];

    for (const page of data?.pages ?? []) {
      for (const anime of page.data) {
        if (seen.has(anime.endpoint)) continue;
        seen.add(anime.endpoint);
        items.push(anime);
      }
    }

    return sortByDate ? sortAnimeByReleaseDate(items) : items;
  }, [data, sortByDate]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-12 h-12 text-red-600 animate-spin" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-900/40 bg-red-950/20 py-16 text-center">
        <AlertCircle className="w-10 h-10 text-red-500" />
        <p className="text-gray-300 font-medium">Gagal memuat daftar anime.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
        >
          <RefreshCw className="w-4 h-4" />
          Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto">
      <h1 className="text-3xl font-bold text-white mb-8 border-l-4 border-red-600 pl-4">{title}</h1>

      {animes.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-4">
          {animes.map((anime) => (
            <AnimeCard
              key={anime.endpoint}
              anime={anime}
              showReleaseDayBadge={showReleaseDayBadge}
              directToLatestEpisode={directToLatestEpisode}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-gray-400 font-medium">Belum ada anime untuk kategori ini.</p>
        </div>
      )}

      {hasNextPage && (
        <div ref={ref} className="flex justify-center py-8">
          {isFetchingNextPage ? (
            <Loader2 className="w-8 h-8 text-red-600 animate-spin" />
          ) : (
            <button
              type="button"
              onClick={() => fetchNextPage()}
              className="rounded-lg border border-white/10 bg-zinc-900 px-4 py-2 text-sm font-semibold text-gray-300 transition hover:border-red-500/40 hover:text-white"
            >
              Muat lebih banyak
            </button>
          )}
        </div>
      )}

      {!hasNextPage && animes.length > 0 && (
        <div className="text-center py-8 text-gray-500 text-sm">Semua anime sudah dimuat.</div>
      )}
    </div>
  );
}
