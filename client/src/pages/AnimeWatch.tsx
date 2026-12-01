import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { useCallback, useState } from 'react';
import { AnimeApi } from '../lib/api';
import { AnimePlayer } from '../components/anime/AnimePlayer';
import { ResolutionDownloadDropdown } from '../components/anime/ResolutionDownloadDropdown';
import { QuickEpisodeDrawer } from '../components/anime/QuickEpisodeDrawer';
import { ChevronLeft, ChevronRight, Home, List, RefreshCw } from 'lucide-react';
import { useWatchHistory } from '../hooks/useWatchHistory';
import { ImageWithFallback } from '../components/ImageWithFallback';

export function AnimeWatch() {
  const { slug, episode } = useParams<{ slug: string; episode: string }>();
  const queryClient = useQueryClient();
  const { updateWatchProgress, getWatchedEpisodesForAnime } = useWatchHistory();
  const [showEpisodeSelector, setShowEpisodeSelector] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);

  const {
    data: response,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['episode', episode],
    queryFn: () => AnimeApi.getEpisode(episode!),
    enabled: !!episode,
    gcTime: 0,
  });

  // Fetch full anime detail for Quick Episode Selector
  const { data: animeDetailRes } = useQuery({
    queryKey: ['anime', slug],
    queryFn: () => AnimeApi.getDetail(slug!),
    enabled: !!slug && showEpisodeSelector,
  });

  const handleSyncEpisode = async () => {
    if (!episode || isSyncing) return;
    setIsSyncing(true);
    setSyncFeedback({ type: 'info', text: 'Refreshed link Otakudesu...' });

    try {
      const result = await AnimeApi.syncEpisode(episode);
      if (result.data) {
        queryClient.setQueryData(['episode', episode], result);
      }
      await queryClient.invalidateQueries({ queryKey: ['anime', slug] });
      setSyncFeedback({ type: 'success', text: result.message || 'Link episode diperbarui!' });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gagal sinkronisasi link.';
      setSyncFeedback({ type: 'error', text: message });
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncFeedback(null), 6000);
    }
  };

  const handlePlaybackConfirmed = useCallback(() => {
    if (!response?.data || !slug) return;

    const data = response.data;
    const estimatedMinutes = extractDurationMinutes(data.anime?.duration);

    updateWatchProgress({
      animeSlug: slug,
      animeTitle: data.anime?.title || data.title || 'Unknown',
      animeThumb: data.anime?.thumb || '',
      episodeNumber: data.episode_number,
      episodeSlug: episode || data.endpoint,
      progressPercent: 99,
      watchedDurationSec: 0,
      estimatedDurationSec: Math.round(estimatedMinutes * 60),
    });
  }, [response, slug, episode, updateWatchProgress]);

  const handleWatchProgress = useCallback((payload: { elapsedSeconds: number; inferredPercent: number; completed: boolean }) => {
    if (!response?.data || !slug) return;

    const data = response.data;
    const estimatedMinutes = extractDurationMinutes(data.anime?.duration);

    updateWatchProgress({
      animeSlug: slug,
      animeTitle: data.anime?.title || data.title || 'Unknown',
      animeThumb: data.anime?.thumb || '',
      episodeNumber: data.episode_number,
      episodeSlug: episode || data.endpoint,
      progressPercent: payload.inferredPercent,
      watchedDurationSec: payload.elapsedSeconds,
      estimatedDurationSec: Math.round(estimatedMinutes * 60),
    });
  }, [response, slug, episode, updateWatchProgress]);

  if (isLoading) {
    return (
      <main className="bg-black min-h-screen pt-24 pb-20 flex justify-center items-center">
        <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (isError || !response?.data) {
    return (
      <main className="bg-black min-h-screen pt-24 pb-20 flex justify-center items-center text-white">
        <h2>Episode not found</h2>
      </main>
    );
  }

  const data = response.data;
  const animeInfo = data.anime;
  const downloads = data.downloads || {};
  const estimatedDurationMinutes = extractDurationMinutes(animeInfo?.duration);
  const watchedEpisodes = slug ? getWatchedEpisodesForAnime(slug) : [];

  return (
    <main className="bg-black min-h-screen text-white pt-4 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-4 sm:mb-6">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-400">
            <Link to="/" className="hover:text-red-500 transition-colors flex items-center gap-1 shrink-0">
              <Home className="w-4 h-4 sm:w-4 sm:h-4" /> <span className="hidden sm:inline">Home</span>
            </Link>
            <span className="shrink-0">/</span>
            <Link to={`/anime/${slug}`} className="hover:text-red-500 transition-colors truncate max-w-[150px] sm:max-w-[300px]">
              {animeInfo?.title || 'Anime Details'}
            </Link>
            <span className="shrink-0">/</span>
            <span className="text-white font-medium shrink-0 text-red-500">Episode {data.episode_number}</span>
          </div>

          <button
            onClick={handleSyncEpisode}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/40 rounded-lg text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Link'}</span>
          </button>
        </div>

        {syncFeedback && (
          <div
            className={`mb-4 text-xs font-semibold border px-3 py-1.5 rounded-lg inline-block ${
              syncFeedback.type === 'success'
                ? 'text-emerald-300 bg-emerald-950/40 border-emerald-900/40'
                : syncFeedback.type === 'error'
                  ? 'text-red-300 bg-red-950/40 border-red-900/40'
                  : 'text-amber-200 bg-amber-950/40 border-amber-900/40'
            }`}
          >
            {syncFeedback.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <h1 className="text-xl md:text-2xl font-bold leading-tight">{data.title}</h1>

            <AnimePlayer
              key={episode}
              streams={data.streams || []}
              title={data.title}
              estimatedDurationMinutes={estimatedDurationMinutes}
              onPlaybackConfirmed={handlePlaybackConfirmed}
              onWatchProgress={handleWatchProgress}
            />

            <div className="flex items-center justify-between gap-2 sm:gap-4">
              {data.prev_episode ? (
                <Link
                  to={`/anime/${slug}/${data.prev_episode}`}
                  className="flex-1 flex items-center justify-center gap-1.5 py-3 px-3 sm:px-4 bg-zinc-900 hover:bg-zinc-800 rounded-lg border border-white/5 hover:border-red-500/30 transition-all text-xs sm:text-sm font-medium"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" /> Prev
                </Link>
              ) : (
                <div className="flex-1" />
              )}

              {/* Quick Episode Picker Button */}
              <button
                type="button"
                onClick={() => setShowEpisodeSelector(true)}
                className="flex items-center justify-center gap-1.5 py-3 px-4 bg-zinc-900 hover:bg-zinc-800 rounded-lg border border-white/5 hover:border-red-500/30 transition-all text-xs sm:text-sm font-bold text-gray-200 hover:text-white"
              >
                <List className="w-4 h-4 sm:w-5 sm:h-5 text-red-500" />
                <span>Pilih Ep</span>
              </button>

              {data.next_episode ? (
                <Link
                  to={`/anime/${slug}/${data.next_episode}`}
                  className="flex-1 flex items-center justify-center gap-1.5 py-3 px-3 sm:px-4 bg-red-600 hover:bg-red-700 rounded-lg text-white text-xs sm:text-sm font-bold transition-all shadow-lg shadow-red-900/20"
                >
                  Next <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </Link>
              ) : (
                <div className="flex-1" />
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-zinc-900/50 p-6 rounded-xl border border-white/5">
              <div className="flex gap-4">
                <div className="relative w-20 h-28 shrink-0 rounded-md overflow-hidden shadow-lg">
                  <ImageWithFallback
                    src={animeInfo?.thumb || ''}
                    alt={animeInfo?.title || ''}
                    containerClassName="w-full h-full"
                    className="w-full h-full object-cover"
                    fallbackText={animeInfo?.title}
                  />
                </div>
                <div>
                  <h3 className="font-bold line-clamp-2 mb-1">
                    <Link to={`/anime/${slug}`} className="hover:text-red-500 transition-colors">
                      {animeInfo?.title}
                    </Link>
                  </h3>
                  <p className="text-xs text-gray-400">Released: {data.date}</p>
                  {(data.credit || data.encoder) && (
                    <div className="mt-2 text-[11px] space-y-0.5 text-zinc-300 bg-zinc-800/60 p-2 rounded-lg border border-white/5">
                      {data.credit && (
                        <p className="truncate"><span className="text-zinc-400 font-semibold">Fansub:</span> {data.credit}</p>
                      )}
                      {data.encoder && (
                        <p className="truncate"><span className="text-zinc-400 font-semibold">Encoder:</span> {data.encoder}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-zinc-900/50 p-6 rounded-xl border border-white/5">
              <h3 className="font-bold mb-4 text-white">Downloads</h3>
              <ResolutionDownloadDropdown downloads={downloads} />
            </div>
          </div>
        </div>
      </div>

      <QuickEpisodeDrawer
        isOpen={showEpisodeSelector}
        onClose={() => setShowEpisodeSelector(false)}
        slug={slug}
        currentEpisodeEndpoint={episode}
        episodes={animeDetailRes?.data?.episodes}
        watchedEpisodes={watchedEpisodes}
      />
    </main>
  );
}

function extractDurationMinutes(rawDuration?: string | null): number {
  if (!rawDuration) return 24;

  const match = rawDuration.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 24;

  const value = Number(match[1]);
  if (Number.isNaN(value) || value <= 0) return 24;
  return value;
}
