import { useState } from 'react';
import { AnimeListingPage } from '../components/anime/AnimeListingPage';
import { AnimeApi } from '../lib/api';
import { ListFilter } from 'lucide-react';

export function AnimeList() {
  const [initial, setInitial] = useState('A');
  const alphabets = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

  const handleInitialChange = (letter: string) => {
    setInitial(letter);
  };

  return (
    <main className="bg-black min-h-screen pt-4 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto mb-8">
        <h1 className="text-3xl font-bold text-white mb-6 flex items-center gap-3">
          <ListFilter className="w-8 h-8 text-green-600" />
          A-Z Directory
        </h1>
        <div className="flex flex-wrap gap-2 mb-8">
          {alphabets.map((letter) => (
            <button
              key={letter}
              onClick={() => handleInitialChange(letter)}
              className={`w-10 h-10 rounded-lg font-bold flex items-center justify-center transition-all ${
                initial === letter ? 'bg-green-600 text-white shadow-lg shadow-green-900/30' : 'bg-zinc-900 text-gray-400 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              {letter}
            </button>
          ))}
        </div>

        <AnimeListingPage
          key={initial}
          title={`Anime Starting with "${initial}"`}
          queryKey={['anime-list', initial]}
          fetchPage={(page) => AnimeApi.getAnimeList(page, initial)}
          sortByDate={false}
        />
      </div>
    </main>
  );
}
