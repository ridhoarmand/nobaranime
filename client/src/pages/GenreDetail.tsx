import { useParams } from 'react-router-dom';
import { AnimeListingPage } from '../components/anime/AnimeListingPage';
import { AnimeApi } from '../lib/api';

export function GenreDetail() {
  const { name } = useParams<{ name: string }>();

  return (
    <main className="bg-black min-h-screen pt-4 pb-20 px-4 sm:px-6 lg:px-8">
      <AnimeListingPage
        title={`Genre: ${name}`}
        queryKey={['genre', name]}
        fetchPage={(page) => AnimeApi.getByGenre(name!, page)}
      />
    </main>
  );
}
