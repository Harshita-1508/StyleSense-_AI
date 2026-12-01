
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import OutfitResult from '../components/OutfitResult.jsx';

// Occasion-based style suggestions.
// These are suggestions, not image-detected styles.
const STYLE_BY_OCCASION = {
  casual: 'Casual',
  college: 'Casual',
  office: 'Formal',
  party: 'Party',
  wedding: 'Ethnic',
  date: 'Minimal',
  gym: 'Sporty',
};

export default function Recommend() {
  const { user, setUser } = useAuth();

  const [occasions, setOccasions] = useState([
    'casual', 'college', 'office', 'party', 'wedding', 'date', 'gym'
  ]);

  const [occasion, setOccasion] = useState('college');
  const [gender, setGender] = useState('');
  const [clothingType, setClothingType] = useState('');
  const [city, setCity] = useState(user?.preferences?.city || '');

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.occasions()
      .then((data) => {
        if (Array.isArray(data.occasions) && data.occasions.length) {
          setOccasions(data.occasions);
        }
      })
      .catch(() => {});
  }, []);

  const pick = (e) => {
    const selectedFile = e.target.files?.[0];

    setFile(selectedFile || null);
    setPreview(
      selectedFile ? URL.createObjectURL(selectedFile) : ''
    );

    setResult(null);
    setError('');
  };

  const submit = async (e) => {
    e?.preventDefault();

    if (!file) {
      setError('Please choose a clothing photo first.');
      return;
    }

    if (!gender || !clothingType) {
      setError('Please select gender and clothing type.');
      return;
    }

    setError('');
    setBusy(true);
    setSaved(false);
    setResult(null);

    try {
      const form = new FormData();

      form.append('image', file);
      form.append('occasion', occasion);
      form.append('gender', gender);
      form.append('clothingType', clothingType);
      if (city.trim()) {
        form.append('city', city.trim());
      }

      console.log('Selected gender:', gender);
      console.log('Selected clothing type:', clothingType);
      console.log('FormData clothing type:', form.get('clothingType'));

      const data = await api.recommend(form);

      // Suggest style according to selected occasion.
      const suggestedStyle =
        STYLE_BY_OCCASION[occasion] || 'Casual';

      const updatedResult = {
        ...data,
        base: {
          ...data.base,
          style: suggestedStyle,
          styleSource: 'occasion-based suggestion',
        },
      };

      setResult(updatedResult);

      if (city.trim() && city.trim() !== user?.preferences?.city) {
        api.savePreferences({ city: city.trim() })
          .then((response) => setUser(response.user))
          .catch(() => {});
      }
    } catch (err) {
      setError(err.message || 'Unable to generate outfit recommendations.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    try {
      await api.saveOutfit({
        occasion: result.recommendations.occasion,
        baseItem: result.base,
        baseImageUrl: result.baseImageUrl,
        weather: result.weather,
        recommendations: result.recommendations,
      });

      setSaved(true);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to save outfit.');
    }
  };

  return (
    <>
      <form className="card" onSubmit={submit}>
        <h1>What are you wearing today?</h1>

        <p className="muted">
          Upload a clothing photo, select its gender and clothing type,
          and choose an occasion.
        </p>

        <div className="grid2">
          <label className="drop">
            {preview ? (
              <img src={preview} alt="Clothing preview" />
            ) : (
              <span>Tap to choose a photo</span>
            )}

            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={pick}
              disabled={busy}
              hidden
            />
          </label>

          <div>
            <label>
              Uploaded item's gender
              <select
                value={gender}
                disabled={busy}
                onChange={(e) => {
                  setGender(e.target.value);
                  setResult(null);
                }}
                required
              >
                <option value="">Select gender</option>
                <option value="women">Women / Girls</option>
                <option value="men">Men / Boys</option>
                <option value="unisex">Unisex</option>
              </select>
            </label>

            <label>
              Clothing Type
              <select
                value={clothingType}
                disabled={busy}
                onChange={(e) => {
                  setClothingType(e.target.value);
                  setResult(null);
                }}
                required
              >
                <option value="">Select clothing type</option>
                <option value="top">Top / T-shirt</option>
                <option value="shirt">Shirt</option>
                <option value="bottom">Jeans / Trousers</option>
                <option value="dress">Dress / Frock</option>
                <option value="skirt">Skirt</option>
                <option value="footwear">Shoes / Footwear</option>
                <option value="outerwear">Jacket / Outerwear</option>
                <option value="accessory">Accessory</option>
              </select>
            </label>

            <label>
              Occasion
              <select
                value={occasion}
                onChange={(e) => {
                  setOccasion(e.target.value);
                  setResult(null);
                }}
              >
                {occasions.map((item) => (
                  <option key={item} value={item}>
                    {item.charAt(0).toUpperCase() + item.slice(1)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              City (for weather, optional)
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Ludhiana"
              />
            </label>

            {error && <p className="error">{error}</p>}

            <button className="primary" type="submit" disabled={busy}>
              {busy ? 'Styling...' : 'Get outfit ideas'}
            </button>
          </div>
        </div>
      </form>

      {result && (
        <OutfitResult
          result={result}
          onSave={save}
          saved={saved}
        />
      )}
    </>
  );
}
