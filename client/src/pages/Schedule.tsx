import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { AnimeApi } from '../lib/api';
import { AnimeSchedule } from '../components/anime/AnimeSchedule';

export function Schedule() {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['schedule'],
    queryFn: () => AnimeApi.getSchedule(),
    retry: 1,
  });

  const handleRefresh = async () => {
    if (isRefreshing) return;

    setIsRefreshing(true);
    setRefreshError('');

    try {
      const result = await AnimeApi.getSchedule(true);
      queryClient.setQueryData(['schedule'], result);
    } catch (refreshFailure) {
      setRefreshError(
        refreshFailure instanceof Error ? refreshFailure.message : 'Gagal memuat ulang jadwal.',
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading) {
    return (
      <main className="bg-black min-h-screen pt-24 pb-20 flex justify-center items-center">
        <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (isError) {
    return (
      <main className="bg-black min-h-screen pt-24 pb-20 px-4 sm:px-6 lg:px-8 flex justify-center items-center">
        <div className="w-full max-w-xl rounded-2xl border border-red-900/40 bg-red-950/20 p-8 text-center">
          <AlertCircle className="mx-auto mb-4 h-12 w-12 text-red-500" />
          <h1 className="text-2xl font-bold text-white">Gagal memuat jadwal</h1>
          <p className="mt-2 text-sm text-zinc-400">
            {error instanceof Error ? error.message : 'Jadwal rilis tidak bisa diambil dari sumber.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-red-700"
          >
            <RefreshCw className="h-4 w-4" />
            Coba Lagi
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="bg-black min-h-screen pt-4 pb-20 px-4 sm:px-6 lg:px-8">
      {refreshError && (
        <div className="mx-auto mb-4 flex max-w-[1920px] items-center gap-2 rounded-lg border border-red-900/40 bg-red-950/20 px-4 py-2 text-xs font-semibold text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {refreshError}
        </div>
      )}
      <AnimeSchedule
        schedule={data?.data || {}}
        onRetry={handleRefresh}
        isRefreshing={isRefreshing || isFetching}
      />
    </main>
  );
}
