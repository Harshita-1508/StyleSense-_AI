/**
 * Rule-based outfit recommender.
 * Step 1: decide which slots the outfit still needs for the base item.
 * Step 2: for each slot, score the user's wardrobe items (color match, style/occasion fit).
 * Step 3: fall back to generic suggestions (from rule tables) when the wardrobe has nothing suitable.
 */

const NEUTRALS = ['white', 'black', 'grey', 'gray', 'beige', 'cream', 'tan', 'brown', 'navy', 'denim'];

// Colors that go well with a given color (besides neutrals)
const COLOR_PAIRS = {
  white: ['blue', 'black', 'navy', 'olive', 'red', 'pink', 'green', 'beige'],
  black: ['white', 'red', 'grey', 'beige', 'pink', 'yellow', 'blue'],
  blue: ['white', 'beige', 'brown', 'grey', 'khaki', 'black'],
  navy: ['white', 'beige', 'grey', 'pink', 'tan', 'khaki'],
  red: ['white', 'black', 'denim', 'beige', 'navy'],
  pink: ['white', 'grey', 'navy', 'denim', 'beige', 'olive'],
  green: ['white', 'beige', 'brown', 'black', 'denim'],
  olive: ['white', 'black', 'beige', 'denim', 'brown'],
  yellow: ['white', 'navy', 'denim', 'grey', 'black'],
  grey: ['black', 'white', 'navy', 'pink', 'blue'],
  beige: ['white', 'brown', 'navy', 'olive', 'black', 'blue'],
  brown: ['beige', 'white', 'cream', 'olive', 'navy', 'blue'],
  purple: ['white', 'grey', 'black', 'beige', 'denim'],
  orange: ['white', 'navy', 'denim', 'black', 'beige'],
};

// Per-occasion generic suggestions by slot and style tag
const OCCASIONS = {
  college: {
    styles: ['casual', 'streetwear', 'minimal', 'sporty'],
    bottom: ['blue straight-fit jeans', 'black cargo pants', 'relaxed denim shorts'],
    footwear: ['white sneakers', 'canvas shoes'],
    accessory: ['minimal backpack', 'simple wristwatch', 'small stud earrings'],
  },
  casual: {
    styles: ['casual', 'minimal', 'streetwear'],
    bottom: ['light-wash jeans', 'chinos', 'joggers'],
    footwear: ['sneakers', 'slides'],
    accessory: ['crossbody bag', 'sunglasses', 'cap'],
  },
  office: {
    styles: ['formal', 'minimal'],
    bottom: ['tailored trousers', 'pencil skirt', 'formal chinos'],
    footwear: ['loafers', 'derby shoes', 'block heels'],
    accessory: ['leather belt', 'structured tote', 'analog watch'],
  },
  party: {
    styles: ['party', 'streetwear', 'formal'],
    bottom: ['black faux-leather pants', 'satin skirt', 'dark slim jeans'],
    footwear: ['chunky boots', 'heels', 'clean white sneakers'],
    accessory: ['statement earrings', 'chain necklace', 'clutch bag'],
  },
  wedding: {
    styles: ['ethnic', 'formal', 'party'],
    bottom: ['churidar or palazzo', 'tailored trousers', 'embroidered skirt'],
    footwear: ['juttis', 'block heels', 'formal loafers'],
    accessory: ['jhumkas', 'potli bag', 'pocket square'],
  },
  date: {
    styles: ['casual', 'party', 'minimal'],
    bottom: ['dark jeans', 'midi skirt', 'tailored chinos'],
    footwear: ['ankle boots', 'clean sneakers', 'flats'],
    accessory: ['delicate necklace', 'small shoulder bag', 'watch'],
  },
  gym: {
    styles: ['sporty'],
    bottom: ['track pants', 'training shorts', 'leggings'],
    footwear: ['running shoes', 'training shoes'],
    accessory: ['sports watch', 'gym duffel', 'sweatband'],
  },
};

const SLOTS_NEEDED = {
  top: ['bottom', 'footwear', 'accessory'],
  bottom: ['top', 'footwear', 'accessory'],
  dress: ['footwear', 'accessory'],
  outerwear: ['top', 'bottom', 'footwear'],
  footwear: ['top', 'bottom', 'accessory'],
  accessory: ['top', 'bottom', 'footwear'],
};

function colorScore(a, b) {
  a = (a || '').toLowerCase();
  b = (b || '').toLowerCase();
  if (!a || !b) return 0.5;
  if (a === b) return NEUTRALS.includes(a) ? 0.7 : 0.4; // matching neutrals fine, matching brights risky
  if (NEUTRALS.includes(b)) return 0.8;
  if ((COLOR_PAIRS[a] || []).includes(b)) return 1;
  if ((COLOR_PAIRS[b] || []).includes(a)) return 1;
  return 0.3;
}

function patternScore(base, candidate) {
  const busy = (p) => p && p !== 'solid';
  return busy(base.pattern) && busy(candidate.pattern) ? 0.2 : 1; // avoid pattern-on-pattern
}

function styleScore(item, occasionCfg) {
  return occasionCfg.styles.includes(item.style) ? 1 : 0.4;
}

function scoreItem(base, item, occasionCfg) {
  return (
    colorScore(base.color, item.color) * 0.5 +
    patternScore(base, item) * 0.2 +
    styleScore(item, occasionCfg) * 0.3
  );
}

function genericSuggestion(base, slot, occasion, occasionCfg) {
  const list = occasionCfg[slot] || [];
  const picks = list.slice(0, 2);
  const neutral = NEUTRALS.includes(base.color) ? '' : ' in a neutral shade';
  return picks.map((p) => `${p}${slot === 'bottom' || slot === 'top' ? neutral : ''}`);
}

function weatherNotes(weather) {
  if (!weather) return [];
  const notes = [];
  if (weather.band === 'hot') notes.push('It is hot - choose breathable cotton or linen and lighter colors.');
  if (weather.band === 'warm') notes.push('Warm weather - keep layers minimal.');
  if (weather.band === 'cold') notes.push('It is cold - add a jacket, sweater or other layer.');
  if (weather.rainy) notes.push('Rain expected - carry an umbrella and avoid suede shoes.');
  return notes;
}

function recommend({
  base,
  occasion,
  wardrobe = [],
  weather = null,
  gender = 'auto'
}) {
  const key = (occasion || 'casual').toLowerCase();
  const cfg = OCCASIONS[key] || OCCASIONS.casual;

  const slots = [...(SLOTS_NEEDED[base.slot] || SLOTS_NEEDED.top)];
  if (weather && weather.band === 'cold' && !slots.includes('outerwear') && base.slot !== 'outerwear') {
    slots.push('outerwear');
  }

  const result = {};
  for (const slot of slots) {
    const owned = wardrobe
      .filter((w) => w.slot === slot)
      .map((w) => ({ item: w, score: scoreItem(base, w, cfg) }))
      .sort((a, b) => b.score - a.score)
      .filter((x) => x.score >= 0.55)
      .slice(0, 3)
      .map(({ item, score }) => ({
        id: item._id,
        imageUrl: item.imageUrl,
        label: [item.color, item.category].filter(Boolean).join(' '),
        match: Math.round(score * 100),
      }));

    result[slot] = {
      fromWardrobe: owned,
      suggestions:
        slot === 'outerwear'
          ? ['lightweight jacket', 'knit cardigan']
          : genericSuggestion(base, slot, key, cfg),
    };
  }

  return {
    occasion: key,
    summary: `${base.color} ${base.category} styled for ${key}`,
    slots: result,
    notes: weatherNotes(weather),
  };
}

module.exports = { recommend, OCCASIONS: Object.keys(OCCASIONS) };

