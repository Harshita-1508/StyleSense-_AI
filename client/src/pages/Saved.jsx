import { useEffect, useState } from 'react';
import { api } from '../api.js';
import OutfitResult from '../components/OutfitResult.jsx';

export default function Saved() {
  const [outfits, setOutfits] = useState(null);

  useEffect(() => {
    api.savedOutfits().then((d) => setOutfits(d.outfits)).catch(() => setOutfits([]));
  }, []);

  if (!outfits) return <p className="center muted">Loading...</p>;
  if (!outfits.length) return <p className="center muted">No saved outfits yet.</p>;

  return (
    <>
      {outfits.map((o) => (
        <OutfitResult
          key={o._id}
          result={{ base: o.baseItem, baseImageUrl: o.baseImageUrl, weather: o.weather, recommendations: o.recommendations }}
        />
      ))}
    </>
  );
}
