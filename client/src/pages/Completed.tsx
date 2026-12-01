import { AnimeListingPage } from '../components/anime/AnimeListingPage';
import { AnimeApi } from '../lib/api';

export function Completed() {
  return (
    <main className="bg-black min-h-screen pt-4 pb-20 px-4 sm:px-6 lg:px-8">
      <AnimeListingPage
        title="Completed Anime"
        queryKey={['completed']}
        fetchPage={(page) => AnimeApi.getCompleted(page)}
      />
    </main>
  );
}
