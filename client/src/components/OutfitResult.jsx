import { assetUrl } from '../api.js';

const SLOT_LABELS = {
  top: 'Top',
  bottom: 'Bottoms',
  dress: 'Dress',
  footwear: 'Footwear',
  outerwear: 'Layer',
  accessory: 'Accessories',
};

function displayValue(value, fallback = 'Not identified') {
  if (
    value == null ||
    String(value).trim() === '' ||
    ['unknown', 'undefined', 'null', 'n/a', 'not specified'].includes(
      String(value).trim().toLowerCase()
    )
  ) {
    return fallback;
  }

  return String(value);
}

function formatLabel(value) {
  return displayValue(value)
    .replace(/[_-]/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getGenderLabel(gender) {
  const normalized = String(gender || '').trim().toLowerCase();

  if (normalized === 'men' || normalized === 'male') return 'Men';
  if (normalized === 'women' || normalized === 'female') return 'Women';
  if (normalized === 'unisex') return 'Unisex';

  return 'Not identified';
}

function MatchScore({ match }) {
  const score = Number(match);

  if (!Number.isFinite(score)) return null;

  return (
    <span className="match-score">
      Match score: {Math.round(Math.max(0, Math.min(100, score)))}%
    </span>
  );
}

export default function OutfitResult({ result, onSave, saved }) {
  const {
    base = {},
    baseImageUrl,
    weather,
    recommendations = {},
  } = result;

  const isSuggestedStyle =
    base.styleSource === 'occasion-based suggestion';
  const outfitBase = recommendations.outfitBase || {
    slot: base.slot,
    category: base.category,
    color: base.color,
    style: base.style,
    pattern: base.pattern,
    gender: base.gender,
  };
  const outfitOptions = recommendations.outfits?.length
    ? recommendations.outfits
    : [{
        id: 'outfit-1',
        outfitBase,
        outfitExplanation: recommendations.outfitExplanation,
        slots: recommendations.slots || {},
      }];

  return (
    <section className="card result">
      <div className="result-head">
        {baseImageUrl && (
          <img src={assetUrl(baseImageUrl)} alt="Uploaded clothing" />
        )}

        <div>
          <h2>{recommendations.summary}</h2>

          <div className="chips">
            <span className="chip">
              {formatLabel(base.category)}
            </span>

            <span className="chip">
              {formatLabel(base.color)}
            </span>

          
            <span className="chip">
              {isSuggestedStyle ? 'Suggested Style: ' : 'Style: '}
              {formatLabel(base.style)}
            </span>
          </div>

          {isSuggestedStyle && (
            <p className="muted small">
              Style is suggested according to your selected occasion,
              not detected directly from the uploaded image.
            </p>
          )}

          {weather && (
            <p className="muted">
              {weather.city ? `${weather.city}: ` : ''}
              {Number(weather.tempC).toFixed(1).replace(/\.0$/, '')}°C
              {weather.feelsLikeC != null &&
                ` · feels like ${Number(weather.feelsLikeC).toFixed(1).replace(/\.0$/, '')}°C`}
              {weather.condition && ` · ${weather.condition}`}
              {weather.humidityPct != null && ` · ${Math.round(Number(weather.humidityPct))}% humidity`}
              {weather.rainy && ' · Rain'}
              {weather.windSpeedMps != null && ` · Wind ${Number(weather.windSpeedMps).toFixed(1)} m/s`}
            </p>
          )}

          {!weather && (
            <p className="muted">
              Live weather is unavailable. Outfit selection uses color, style and occasion matching.
            </p>
          )}

          {result.demo && (
            <p className="notice">
              Demo mode: garment details may be placeholders because
              no AI key is configured.
            </p>
          )}
        </div>
      </div>

      {recommendations.compatibilityError && (
        <p className="error">
          {recommendations.compatibilityError}
        </p>
      )}

      {result.genderAdvisory &&
        (result.genderAdvisory.mismatch || result.genderAdvisory.lowConfidence) && (
          <p className="notice" role="status">
            AI gender estimate: {getGenderLabel(result.genderAdvisory.detectedGender)}
            {' '}({Math.round(Number(result.genderAdvisory.confidence) * 100)}% confidence).
            {' '}Your selected gender, {getGenderLabel(result.genderAdvisory.selectedGender)},
            {' '}was used for recommendations.
          </p>
        )}

      {recommendations.notes?.map((note, index) => (
        <p className="notice" key={`${note}-${index}`}>
          {note}
        </p>
      ))}

      {outfitOptions.map((outfit, outfitIndex) => {
        const outfitBaseItem = outfit.outfitBase || outfitBase;
        return (
          <section className="coordinated-outfit" key={outfit.id || `outfit-${outfitIndex + 1}`}>
            <h3>Coordinated outfit {outfitOptions.length > 1 ? outfitIndex + 1 : ''}</h3>
            {outfit.outfitExplanation && (
              <div className="notice">
                <strong>Why this outfit works</strong>
                <p>{outfit.outfitExplanation}</p>
              </div>
            )}
            <div className="slots">
              <div className="slot uploaded-outfit-base">
                <h3>Your uploaded {SLOT_LABELS[outfitBaseItem.slot] || formatLabel(outfitBaseItem.category)}</h3>
                <p className="muted small">Included as the base item</p>
                <div className="thumbs">
                  <figure>
                    {baseImageUrl && (
                      <img src={assetUrl(baseImageUrl)} alt="Uploaded outfit base item" />
                    )}
                    <figcaption>
                      <strong>
                        {formatLabel(`${outfitBaseItem.color || ''} ${outfitBaseItem.category || outfitBaseItem.slot || ''}`)}
                      </strong>
                      <br />
                      <span>Gender: {getGenderLabel(outfitBaseItem.gender)}</span>
                      {outfitBaseItem.style && (
                        <>
                          <br />
                          <span>Style: {formatLabel(outfitBaseItem.style)}</span>
                        </>
                      )}
                    </figcaption>
                  </figure>
                </div>
              </div>

              {Object.entries(outfit.slots || {}).map(
          ([slot, data]) => (
            <div className="slot" key={slot}>
              <h3>{SLOT_LABELS[slot] || slot}</h3>

              {data.fromWardrobe?.length > 0 && (
                <>
                  <p className="muted small">From your wardrobe</p>

                  <div className="thumbs">
                    {data.fromWardrobe.map((item) => (
                      <figure key={item.id}>
                        <img
                          src={assetUrl(item.imageUrl)}
                          alt={item.label || 'Wardrobe item'}
                          loading="lazy"
                        />

                        <figcaption>
                          <strong>
                            {displayValue(item.label, 'Wardrobe item')}
                          </strong>
                          <br />
                          <span>
                            {getGenderLabel(item.gender)}
                          </span>
                          <br />
                          <MatchScore match={item.match} />
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </>
              )}

              {data.products?.length > 0 && (
                <>
                  <p className="muted small">
                    Recommended products from the fashion dataset
                  </p>

                  <div className="thumbs catalog-products">
                    {data.products.map((product) => (
                      <figure key={product.id}>
                        <img
                          src={assetUrl(product.imageUrl)}
                          alt={product.name || 'Recommended product'}
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none';
                          }}
                        />

                        <figcaption>
                          <strong>
                            {displayValue(product.name, 'Unnamed product')}
                          </strong>

                          <br />
                          <span>
                            Color: {displayValue(product.color)}
                          </span>

                          <br />
                          <span>
                            Category: {displayValue(product.category)}
                          </span>

                          <br />
                          <span>
                            Gender: {getGenderLabel(product.gender)}
                          </span>

                          <br />
                          <MatchScore match={product.match} />
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </>
              )}

              {(!data.products || data.products.length === 0) &&
                (!data.fromWardrobe || data.fromWardrobe.length === 0) && (
                <p className="muted small">
                  {data.message || `No compatible ${slot} option found for this outfit.`}
                </p>
              )}

              {data.suggestions?.length > 0 && (
                <>
                  <p className="muted small">More outfit ideas</p>

                  <ul>
                    {data.suggestions.map((suggestion, index) => (
                      <li key={`${suggestion}-${index}`}>
                        {suggestion}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )
              )}
            </div>
          </section>
        );
      })}

      {onSave && (
        <button
          className="primary"
          onClick={onSave}
          disabled={saved}
        >
          {saved ? 'Saved' : 'Save this outfit'}
        </button>
      )}
    </section>
  );
}
