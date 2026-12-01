
const { getCatalog } = require('./catalog');

// --------------------------------------------------
// 1. COLOUR CONFIGURATION
// --------------------------------------------------

const NEUTRALS = [
  'white', 'black', 'grey', 'gray', 'beige',
  'cream', 'tan', 'brown', 'navy', 'denim',
];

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

const COMPLEMENTARY_COLORS = {
  red: ['green'], green: ['red'],
  blue: ['orange'], orange: ['blue'],
  yellow: ['purple'], purple: ['yellow'],
};

const ANALOGOUS_COLORS = {
  red: ['orange', 'pink'], orange: ['red', 'yellow'],
  yellow: ['orange', 'green'], green: ['yellow', 'blue', 'olive'],
  blue: ['green', 'purple', 'teal', 'navy'],
  purple: ['blue', 'pink', 'red'], pink: ['red', 'purple'],
  olive: ['green', 'yellow'], navy: ['blue', 'purple'],
};

// --------------------------------------------------
// 2. OCCASIONS
// --------------------------------------------------

const OCCASIONS = {
  college: {
    styles: ['casual', 'sports', 'sporty', 'streetwear', 'minimal', 'smart casual'],
  },
  casual: {
    styles: ['casual', 'minimal', 'streetwear', 'smart casual'],
  },
  office: {
    styles: ['formal', 'minimal', 'smart casual'],
  },
  party: {
    styles: ['party', 'streetwear', 'formal'],
  },
  wedding: {
    styles: ['ethnic', 'formal', 'party'],
  },
  date: {
    styles: ['casual', 'party', 'minimal', 'smart casual'],
  },
  gym: {
    styles: ['sports', 'sporty'],
  },
};

// --------------------------------------------------
// 3. OUTFIT SLOTS
// --------------------------------------------------

const SLOTS_NEEDED = {
  top: ['bottom', 'footwear', 'accessory'],
  bottom: ['top', 'footwear', 'accessory'],
  dress: ['footwear', 'accessory'],
  outerwear: ['top', 'bottom', 'footwear', 'accessory'],
  footwear: ['top', 'bottom', 'accessory'],
  accessory: ['top', 'bottom', 'footwear'],
};

// --------------------------------------------------
// 4. NORMALIZATION
// --------------------------------------------------

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeGender(value) {
  const gender = normalize(value);

  if (['women', 'woman', 'female', 'girls', 'girl'].includes(gender)) {
    return 'female';
  }

  if (['men', 'man', 'male', 'boys', 'boy'].includes(gender)) {
    return 'male';
  }

  if (['unisex', 'all'].includes(gender)) {
    return 'unisex';
  }

  return 'unknown';
}

function resolveGender(gender, base) {
  const requested = normalizeGender(gender);

  return requested !== 'unknown'
    ? requested
    : normalizeGender(base?.gender);
}

function genderMatches(productGender, requestedGender) {
  const requested = normalizeGender(requestedGender);
  const product = normalizeGender(productGender);

  if (requested === 'unknown' || product === 'unknown') {
    return false;
  }

  if (requested === 'unisex') {
    return ['female', 'male', 'unisex'].includes(product);
  }

  return product === requested || product === 'unisex';
}

// --------------------------------------------------
// 5. COLOUR MATCHING
// --------------------------------------------------

function colorKey(value) {
  const color = normalize(value).replace(/[_-]/g, ' ');

  if (/\b(white|ivory|off white)\b/.test(color)) return 'white';
  if (/\bblack\b/.test(color)) return 'black';
  if (/\b(navy|dark blue)\b/.test(color)) return 'navy';
  if (/\b(blue|denim)\b/.test(color)) return 'blue';
  if (/\b(grey|gray|silver)\b/.test(color)) return 'grey';
  if (/\b(beige|cream|khaki)\b/.test(color)) return 'beige';
  if (/\b(brown|tan|camel)\b/.test(color)) return 'brown';
  if (/\b(pink|peach|mauve)\b/.test(color)) return 'pink';
  if (/\b(red|maroon|burgundy)\b/.test(color)) return 'red';
  if (/\b(green|olive|mint)\b/.test(color)) return 'green';
  if (/\b(yellow|mustard|gold)\b/.test(color)) return 'yellow';
  if (/\b(purple|violet|lavender)\b/.test(color)) return 'purple';
  if (/\b(orange|rust)\b/.test(color)) return 'orange';

  return color;
}

function colorScore(baseColor, productColor) {
  const base = colorKey(baseColor);
  const product = colorKey(productColor);

  if (!base || !product || base === 'unknown' || product === 'unknown') {
    return 0.45;
  }

  if (base === product) return 0.55;

  if (
    (COLOR_PAIRS[base] || []).includes(product) ||
    (COLOR_PAIRS[product] || []).includes(base)
  ) {
    return 0.98;
  }

  if (NEUTRALS.includes(product)) return 0.90;

  return 0.30;
}

// --------------------------------------------------
// 6. PRODUCT INFORMATION
// --------------------------------------------------

function getProductText(product = {}) {
  return [
    product.masterCategory,
    product.subCategory,
    product.articleType,
    product.productDisplayName,
    product.category,
    product.label,
    product.name,
  ].map(normalize).join(' ');
}

function getProductUsage(product) {
  return normalize(product.usage || product.style);
}

function normalizeUsage(usage) {
  const value = normalize(usage);

  if (value === 'sports') return 'sporty';
  if (value === 'smart casual') return 'casual';
  if (['na', 'n/a', 'unknown', 'not specified'].includes(value)) return '';

  return value;
}

function colorHarmonyScore(firstColor, secondColor) {
  const first = colorKey(firstColor);
  const second = colorKey(secondColor);
  if (!first || !second || first === 'unknown' || second === 'unknown') return 0.65;
  if (first === second) return 0.94;

  const neutralKeys = ['white', 'black', 'grey', 'beige', 'cream', 'tan', 'brown', 'navy'];
  const firstNeutral = neutralKeys.includes(first);
  const secondNeutral = neutralKeys.includes(second);
  if (firstNeutral && secondNeutral) return 0.96;
  if (firstNeutral || secondNeutral) return 0.88;

  if (
    (COMPLEMENTARY_COLORS[first] || []).includes(second) ||
    (COMPLEMENTARY_COLORS[second] || []).includes(first)
  ) return 0.94;

  if (
    (ANALOGOUS_COLORS[first] || []).includes(second) ||
    (ANALOGOUS_COLORS[second] || []).includes(first)
  ) return 0.84;

  if (
    (COLOR_PAIRS[first] || []).includes(second) ||
    (COLOR_PAIRS[second] || []).includes(first)
  ) return 0.88;

  return 0.22;
}

function styleHarmonyScore(firstStyle, secondStyle, occasion) {
  const first = normalizeUsage(firstStyle);
  const second = normalizeUsage(secondStyle);
  if (!first || !second) return 0.70;
  if (first === second) return 1;

  const cfg = OCCASIONS[normalize(occasion)];
  if (cfg?.styles.includes(first) && cfg.styles.includes(second)) return 0.86;

  const compatibleStyles = {
    casual: ['minimal', 'streetwear', 'smart casual', 'sporty'],
    minimal: ['casual', 'smart casual', 'formal'],
    streetwear: ['casual', 'sporty', 'party'],
    'smart casual': ['casual', 'minimal', 'formal'],
    formal: ['smart casual', 'party', 'ethnic'],
    party: ['formal', 'streetwear', 'ethnic'],
    ethnic: ['formal', 'party'],
    sporty: ['casual', 'streetwear'],
  };
  return (compatibleStyles[first] || []).includes(second) ? 0.78 : 0.12;
}

function patternHarmonyScore(firstPattern, secondPattern) {
  const first = normalize(firstPattern);
  const second = normalize(secondPattern);
  const unknown = ['', 'na', 'n/a', 'unknown', 'not specified'];
  if (unknown.includes(first) || unknown.includes(second)) return 0.72;
  if (first === second) return 0.92;
  if (first === 'solid' || second === 'solid' || first === 'plain' || second === 'plain') return 0.88;
  return 0.34;
}

function outfitPairCompatibility(first, second, occasion) {
  const color = colorHarmonyScore(first.color, second.color);
  const style = styleHarmonyScore(first.style || first.usage, second.style || second.usage, occasion);
  const pattern = patternHarmonyScore(first.pattern, second.pattern);
  let score = color * 0.45 + style * 0.35 + pattern * 0.20;

  if (color <= 0.22) score *= 0.55;
  if (style <= 0.12) score *= 0.55;

  const knownPattern = value => {
    const normalized = normalize(value);
    return normalized && !['na', 'n/a', 'unknown', 'not specified', 'solid', 'plain'].includes(normalized);
  };
  if (knownPattern(first.pattern) && knownPattern(second.pattern) && pattern <= 0.34) {
    score *= 0.70;
  }

  return score;
}

// --------------------------------------------------
// 7. KIDS FILTER
// --------------------------------------------------

function isKidsProduct(product) {
  const text = getProductText(product);

  return /\b(kids?|children|childrens|infant|toddler|baby|babies|junior|newborn)\b/i.test(text);
}

// --------------------------------------------------
// 8. UNWANTED PRODUCTS FILTER
// --------------------------------------------------

function isExcludedProduct(product = {}) {
  const text = getProductText(product);

  const categoryText = [
    product.masterCategory,
    product.subCategory,
    product.category,
  ].map(normalize).join(' ');

  if (/\b(innerwear|lingerie|sleepwear|nightwear)\b/i.test(categoryText)) {
    return true;
  }

  const excludedPatterns = [
    // Undergarments
    /\b(underwear|innerwear|lingerie)\b/i,
    /\b(bras?|bralettes?|sports bras?|panties|panty)\b/i,
    /\b(briefs?|boxers?|boxer shorts?|trunks)\b/i,
    /\b(undershirts?|under shirts?|camisoles?|shapewear)\b/i,

    // Completely exclude shorts and bermuda
    /\b(shorts?|bermudas?)\b/i,

    // Sleepwear
    /\b(sleepwear|nightwear|pajamas?|pyjamas?|night suits?)\b/i,

    // Other unwanted categories
    /\b(socks?|stockings?|hosiery)\b/i,
    /\b(swimwear|bikinis?|bathing suits?)\b/i,

    // Bags and travel products
    /\b(laptop|travel|duffel|backpack|rucksack|trolley|suitcase|luggage)\b/i,

    // Small non-outfit products
    /\b(wallet|passport|card.?holder|money.?clip|key.?chain|phone.?case|tablet.?case)\b/i,
    /\b(perfume|deodorant|lipstick|lip.?balm|make.?up|skincare|nail.?polish)\b/i,

    // Shoe care products
    /\b(shoe.?brush|shoe.?care|shoe.?polish|shoe.?cleaner|shoe.?tree|shoe.?horn|shoelace)\b/i,
  ];

  return excludedPatterns.some(pattern => pattern.test(text));
}

// --------------------------------------------------
// 9. PRODUCT CATEGORY DETECTION
// --------------------------------------------------

function productSlot(product) {
  const master = normalize(product.masterCategory);
  const sub = normalize(product.subCategory);
  const article = normalize(product.articleType);
  const name = normalize(product.productDisplayName);

  const text = `${master} ${sub} ${article} ${name}`;

  // Never allow excluded or kids products
  if (isExcludedProduct(product) || isKidsProduct(product)) {
    return null;
  }

  // Shoes, boots, sandals, flats and heels always belong in Footwear.
  if (
    master === 'footwear' ||
    sub === 'footwear' ||
    sub === 'shoes' ||
    /\b(shoes?|sneakers?|sandals?|flats?|ballet flats?|heels?|pumps?|boots?|loafers?|juttis?|moccasins?|clogs?|slippers?|floaters?)\b/i.test(text)
  ) {
    return 'footwear';
  }

  // Dresses
  if (
    sub === 'dress' ||
    sub === 'dresses' ||
    /\b(dress|gown|jumpsuit|romper|saree|sari|lehenga|one piece)\b/i.test(text)
  ) {
    return 'dress';
  }

  // Outerwear
  if (
    /\b(jacket|coat|blazer|sweater|hoodie|sweatshirt|cardigan|shrug|waistcoat)\b/i.test(text)
  ) {
    return 'outerwear';
  }

  // Bottomwear
  if (
    sub === 'bottomwear' ||
    /\b(trouser|jeans?|leggings?|skirts?|chinos|joggers?|track pants?|palazzo|salwar|churidar|cargo|capri|tights)\b/i.test(text)
  ) {
    return 'bottom';
  }

  // Topwear
  if (
    sub === 'topwear' ||
    /\b(shirts?|t shirts?|tees?|tops?|kurtas?|kurtis?|tunics?|polos?|blouses?)\b/i.test(text)
  ) {
    return 'top';
  }

  // Wearable accessories only
  const wearableAccessory =
    /\b(watches?|sunglasses|sunglass|eyewear|earrings?|jewellery|jewelry|necklaces?|bracelets?|rings?|belts?|bags?|handbags?|purses?|clutches|scarves|scarfs|caps|hats|ties|cufflinks|wristbands?)\b/i;

  if (wearableAccessory.test(text)) {
    return 'accessory';
  }

  return null;
}

// --------------------------------------------------
// 10. OCCASION FILTERING
// --------------------------------------------------

function isProductSuitableForOccasion(product, slot, occasion, weather = null) {
  const usage = normalizeUsage(getProductUsage(product));
  const text = getProductText(product);

  // Casual and college outfit matching
  if (
    ['casual', 'college'].includes(occasion) &&
    ['top', 'bottom'].includes(slot)
  ) {
    const allowedCasualStyles = [
      'casual',
      'minimal',
      'streetwear',
    ];

    if (!allowedCasualStyles.includes(usage)) {
      return false;
    }
  }

  // Do not mix formal, ethnic and party clothing into casual outfits
  if (
    ['college', 'casual'].includes(occasion) &&
    ['formal', 'ethnic', 'party'].includes(usage) &&
    ['top', 'bottom', 'outerwear', 'dress'].includes(slot)
  ) {
    return false;
  }

  // Casual footwear
  if (
    ['college', 'casual'].includes(occasion) &&
    slot === 'footwear' &&
    /\b(flip flops?|slippers?|floaters?|formal shoes?)\b/i.test(text)
  ) {
    return false;
  }

  if (
    slot === 'top' &&
    /\b(tuxedo|suit shirt)\b/i.test(text)
  ) {
    return false;
  }

  // Office footwear
  if (occasion === 'office' && slot === 'footwear') {
    if (/\b(flip flops?|slippers?|sports shoes?|running shoes?)\b/i.test(text)) {
      return false;
    }
  }

  // Gym footwear
  if (occasion === 'gym' && slot === 'footwear') {
    if (!/\b(running shoes?|training shoes?|sports shoes?|sneakers?)\b/i.test(text)) {
      return false;
    }
  }

  if (['party', 'date', 'wedding'].includes(occasion) && slot === 'footwear') {
    const profile = weatherProfile(weather);
    const weatherNeedsClosedShoes = profile &&
      (profile.coldestC <= 15 || profile.rainy || profile.windy);
    if (
      !weatherNeedsClosedShoes &&
      /\b(sneakers?|running shoes?|sports shoes?|flip flops?|slippers?)\b/i.test(text)
    ) {
      return false;
    }
  }

  if (occasion === 'wedding' && usage === 'sporty') {
    return false;
  }

  return true;
}

// --------------------------------------------------
// 11. STYLE AND FOOTWEAR SCORING
// --------------------------------------------------

function styleScore(item, cfg) {
  const usage = normalizeUsage(item.usage || item.style);

  if (usage && cfg.styles.includes(usage)) return 1;
  if (!usage) return 0.55;

  return 0.2;
}

function occasionProductScore(product, occasion, cfg) {
  const usage = normalizeUsage(getProductUsage(product));

  if (usage === occasion) return 0.5;
  if (cfg.styles.includes(usage)) return 0.4;
  if (!usage) return 0.2;

  return 0.05;
}

function footwearStyleScore(product, occasion, weather) {
  const text = getProductText(product);
  const profile = weatherProfile(weather);

  if (profile && (profile.coldestC <= 15 || profile.rainy || profile.windy)) {
    if (/\b(waterproof|rain boots?|ankle boots?|boots?|closed shoes?|leather shoes?)\b/i.test(text)) {
      return profile.rainy && /\b(waterproof|rain boots?|rain shoes?)\b/i.test(text) ? 1 : 0.96;
    }
    if (/\b(sandals?|ballet flats?|flip flops?|slippers?)\b/i.test(text)) return 0.12;
    if (/\b(shoes?|sneakers?|flats?|loafers?)\b/i.test(text)) return 0.82;
  }

  if (['party', 'date', 'wedding'].includes(occasion)) {
    if (/\b(block heels?|heels?|pumps?|dressy sandals?|formal shoes?)\b/i.test(text)) return 1;
    if (/\b(ankle boots?|flats?|ballet flats?)\b/i.test(text)) return 0.82;
    if (/\b(casual shoes?|sneakers?|running shoes?|sports shoes?)\b/i.test(text)) return 0.18;
    if (/\b(sandals?)\b/i.test(text)) return 0.72;
  }

  if (occasion === 'office') {
    if (/\b(formal shoes?|heels?|loafers?|flats?)\b/i.test(text)) return 0.96;
    if (/\b(sneakers?|sports shoes?|running shoes?)\b/i.test(text)) return 0.22;
  }

  if (occasion === 'gym') {
    return /\b(running shoes?|training shoes?|sports shoes?|sneakers?)\b/i.test(text) ? 1 : 0.10;
  }

  if (['college', 'casual'].includes(occasion)) {
    if (/\b(sneakers?|casual shoes?|canvas shoes?|lace up shoes?)\b/i.test(text)) return 0.98;
    if (/\b(ballet flats?|flats?)\b/i.test(text)) return 0.94;
    if (/\b(casual sandals?|sandals?)\b/i.test(text)) return 0.88;
    if (/\b(formal shoes?|heels?)\b/i.test(text)) return 0.32;
  }

  return 0.60;
}

// --------------------------------------------------
// 12. WEATHER-BASED SCORING
// --------------------------------------------------

function weatherProfile(weather) {
  if (!weather || weather.tempC == null || !Number.isFinite(Number(weather.tempC))) {
    return null;
  }

  const tempC = Number(weather.tempC);
  const hasFeelsLike =
    weather.feelsLikeC != null && Number.isFinite(Number(weather.feelsLikeC));
  const feelsLikeC = hasFeelsLike ? Number(weather.feelsLikeC) : tempC;
  const windSpeedMps = Number(weather.windSpeedMps);
  const windGustMps = Number(weather.windGustMps);

  return {
    tempC,
    feelsLikeC,
    coldestC: Math.min(tempC, feelsLikeC),
    warmestC: Math.max(tempC, feelsLikeC),
    rainy: weather.rainy === true || Number(weather.rainMm) > 0,
    windy: weather.windy === true ||
      (Number.isFinite(windSpeedMps) && windSpeedMps >= 8) ||
      (Number.isFinite(windGustMps) && windGustMps >= 12),
  };
}

function weatherProductScore(product, slot, weather) {
  const text = getProductText(product);
  const profile = weatherProfile(weather);

  // Legacy weather objects still use the old band-based scoring.
  if (!profile) {
    if (!weather || !weather.band) return 0.70;
    const band = normalize(weather.band);

    if (band === 'cold') {
      if (slot === 'outerwear' && /\b(thermal|woollen|wool|fleece|puffer|winter jacket)\b/i.test(text)) return 1;
      if (slot === 'top' && /\b(sweater|hoodie|fleece|long sleeve)\b/i.test(text)) return 0.90;
    }
    if (band === 'hot' && /\b(cotton|linen|lightweight|sleeveless)\b/i.test(text)) return 0.95;
    if (weather.rainy && slot === 'footwear') {
      if (/\bsuede\b/i.test(text)) return 0.10;
      if (/\b(waterproof|rain shoes?)\b/i.test(text)) return 1;
    }
    return 0.70;
  }

  const { coldestC, warmestC, rainy, windy } = profile;
  const warmLayer = /\b(sweaters?|cardigans?|hood(?:ie|ies)|sweatshirts?|fleece|wool|thermal|puffer|parka|insulated|winter coats?)\b/i.test(text);
  const outerLayer = /\b(jackets?|coats?|blazers?|cardigans?|windbreakers?|raincoats?)\b/i.test(text);
  const heavyLayer = /\b(wool|fleece|thermal|puffer|parka|insulated|down|winter coat)\b/i.test(text);
  const lightLayer = /\b(lightweight|light cardigan|linen|thin jacket)\b/i.test(text);
  const warmBottom = /\b(thermal|wool|flannel|corduroy|fleece lined|lined trousers?)\b/i.test(text);
  const lightFabric = /\b(cotton|linen|breathable|lightweight|summer|short sleeve|sleeveless)\b/i.test(text);
  let score = 0.70;

  if (coldestC <= 8) {
    if (slot === 'outerwear') {
      score = heavyLayer ? 1 : outerLayer || warmLayer ? 0.88 : 0.25;
    } else if (slot === 'top') {
      score = warmLayer ? 0.98 : /\b(long sleeve|full sleeve|shirt)\b/i.test(text) ? 0.78 : 0.40;
    } else if (slot === 'bottom') {
      score = warmBottom ? 1 : /\b(trousers?|jeans?|chinos?)\b/i.test(text) ? 0.82 : 0.35;
      if (lightFabric && !warmBottom) score = Math.min(score, 0.30);
    } else if (slot === 'footwear') {
      score = /\b(boots?|waterproof|leather shoes?)\b/i.test(text) ? 0.98
        : /\b(shoes?|sneakers?|loafers?)\b/i.test(text) ? 0.78
          : /\b(sandals?|flip flops?|slippers?)\b/i.test(text) ? 0.12 : 0.65;
    }
  } else if (coldestC <= 15) {
    if (slot === 'outerwear') score = warmLayer || outerLayer ? 0.94 : 0.42;
    else if (slot === 'top') score = warmLayer ? 0.94 : /\b(long sleeve|full sleeve|shirt)\b/i.test(text) ? 0.78 : 0.58;
    else if (slot === 'bottom') score = warmBottom ? 0.98 : /\b(jeans?|trousers?|chinos?)\b/i.test(text) ? 0.90 : 0.40;
    else if (slot === 'footwear') score = /\b(boots?|shoes?|sneakers?|loafers?)\b/i.test(text) ? 0.94 : 0.20;
  } else if (warmestC <= 22) {
    if (slot === 'outerwear') score = lightLayer ? 0.92 : outerLayer ? 0.68 : 0.25;
    else if (slot === 'top') score = lightFabric || /\b(shirts?|tops?|blouses?)\b/i.test(text) ? 0.90 : 0.70;
    else if (slot === 'bottom') score = /\b(trousers?|jeans?|chinos?)\b/i.test(text) ? 0.90 : 0.70;
    else if (slot === 'footwear') score = /\b(shoes?|sneakers?|loafers?|boots?)\b/i.test(text) ? 0.82 : 0.58;
  } else {
    if (slot === 'outerwear') score = rainy || windy
      ? (/\b(waterproof|water resistant|windproof|windbreaker|raincoat|shell jacket)\b/i.test(text) ? 0.98 : 0.28)
      : 0.12;
    else if (slot === 'top') score = lightFabric ? 0.98 : 0.66;
    else if (slot === 'bottom') {
      score = lightFabric || /\b(trousers?|chinos?)\b/i.test(text) ? 0.92 : 0.70;
      if (warmBottom) score = 0.16;
    } else if (slot === 'footwear') {
      score = /\b(sandals?|canvas shoes?)\b/i.test(text) ? 0.86
        : /\b(shoes?|sneakers?)\b/i.test(text) ? 0.76 : 0.60;
    }
  }

  if (rainy) {
    if (slot === 'outerwear') {
      score = /\b(waterproof|water resistant|raincoat|rain jacket|shell jacket)\b/i.test(text)
        ? Math.max(score, 0.98)
        : Math.min(score, 0.48);
    }
    if (slot === 'footwear') {
      if (/\b(suede)\b/i.test(text)) score = Math.min(score, 0.12);
      else if (/\b(waterproof|rain boots?|rain shoes?)\b/i.test(text)) score = Math.max(score, 0.98);
      else if (/\b(sandals?|flip flops?)\b/i.test(text)) score = Math.min(score, 0.35);
    }
  }

  if (windy) {
    if (slot === 'outerwear') {
      score = /\b(windproof|wind resistant|windbreaker|parka|coat)\b/i.test(text)
        ? Math.max(score, 0.96)
        : Math.min(score, 0.52);
    }
    if (slot === 'footwear' && /\b(sandals?|flip flops?)\b/i.test(text)) {
      score = Math.min(score, 0.30);
    }
  }

  return Math.max(0, Math.min(1, score));
}

// --------------------------------------------------
// 13. CATALOG INDEX
// --------------------------------------------------

let catalogIndex = null;

function getIndexedCatalog() {
  if (catalogIndex) return catalogIndex;

  const catalog = getCatalog();

  const index = {
    top: [],
    bottom: [],
    dress: [],
    footwear: [],
    outerwear: [],
    accessory: [],
  };

  for (const product of catalog) {
    if (!product.imageExists || !product.imageUrl) continue;

    const slot = productSlot(product);

    if (slot && index[slot]) {
      index[slot].push(product);
    }
  }

  catalogIndex = index;

  console.log('[Recommender] Catalog indexed successfully');

  console.log('[Recommender] Slot counts:', {
    top: index.top.length,
    bottom: index.bottom.length,
    dress: index.dress.length,
    footwear: index.footwear.length,
    outerwear: index.outerwear.length,
    accessory: index.accessory.length,
  });

  return catalogIndex;
}

// --------------------------------------------------
// 14. FILTER AND RANK PRODUCTS
// --------------------------------------------------

function getCatalogProducts(base, slot, occasion, cfg, gender, weather) {
  let index;

  try {
    index = getIndexedCatalog();
  } catch (error) {
    console.error('[Recommender] Catalog unavailable:', error.message);
    return [];
  }

  const detectedGender = resolveGender(gender, base);

  if (detectedGender === 'unknown') {
    return [];
  }

  const candidates = index[slot] || [];
  const best = [];
  const hasCurrentTemperatures = Boolean(weatherProfile(weather));

  let genderMatched = 0;
  let occasionMatched = 0;
  let kidsExcluded = 0;
  let unrelatedExcluded = 0;

  for (const product of candidates) {
    if (isKidsProduct(product)) {
      kidsExcluded++;
      continue;
    }

    if (isExcludedProduct(product)) {
      unrelatedExcluded++;
      continue;
    }

    if (!genderMatches(product.gender, detectedGender)) {
      continue;
    }

    genderMatched++;

    if (!isProductSuitableForOccasion(product, slot, occasion, weather)) {
      continue;
    }

    occasionMatched++;

    const colorPoints = colorScore(
      base.color,
      product.baseColour || ''
    );

    const occasionPoints = occasionProductScore(
      product,
      occasion,
      cfg
    );

    const stylePoints = styleScore(
      { usage: getProductUsage(product) },
      cfg
    );

    const footwearPoints =
      slot === 'footwear'
        ? footwearStyleScore(product, occasion, weather)
        : 0.70;

    const weatherPoints = weatherProductScore(
      product,
      slot,
      weather
    );

    const score = hasCurrentTemperatures
      ? Math.min(
        0.99,
        0.08 +
        colorPoints * 0.22 +
        occasionPoints * 0.17 +
        stylePoints * 0.12 +
        footwearPoints * 0.14 +
        weatherPoints * 0.27
      )
      : Math.min(
        0.99,
        0.10 +
        colorPoints * 0.28 +
        occasionPoints * 0.20 +
        stylePoints * 0.15 +
        footwearPoints * 0.12 +
        weatherPoints * 0.15
      );

    const name =
      product.productDisplayName ||
      product.articleType ||
      'Fashion item';

    const result = {
      id: String(product.id),
      imageUrl: product.imageUrl,
      name,
      color: product.baseColour || 'Unknown',
      category: product.articleType || product.subCategory || slot,
      gender: normalizeGender(product.gender),
      style: product.usage || product.style || '',
      pattern: product.pattern || '',
      match: Math.round(score * 100),
      _score: score,
    };

    const nameKey = normalize(name);

    const duplicateIndex = best.findIndex(
      item => normalize(item.name) === nameKey
    );

    if (duplicateIndex !== -1) {
      if (best[duplicateIndex]._score >= score) {
        continue;
      }

      best.splice(duplicateIndex, 1);
    }

    const insertAt = best.findIndex(
      item => item._score < score
    );

    if (insertAt === -1) {
      best.push(result);
    } else {
      best.splice(insertAt, 0, result);
    }

    if (best.length > 16) {
      best.pop();
    }
  }

  console.log(`[Recommender] ${slot}:`, {
    totalCandidates: candidates.length,
    kidsExcluded,
    unrelatedExcluded,
    genderMatched,
    occasionMatched,
    returned: best.length,
  });

  return best.map(({ _score, ...product }) => product);
}

function selectionScore(state, slotCount) {
  const itemFit = state.items.length
    ? state.qualityTotal / state.items.length
    : 0;
  const harmony = state.pairCount
    ? state.pairTotal / state.pairCount
    : 0;
  const coverage = slotCount ? state.items.length / slotCount : 0;
  return harmony * 0.60 + itemFit * 0.25 + coverage * 0.15;
}

function requiredOutfitSlots(baseSlot, slots) {
  const coreSlots = {
    top: ['bottom', 'footwear'],
    bottom: ['top', 'footwear'],
    dress: ['footwear'],
    outerwear: ['top', 'bottom', 'footwear'],
    footwear: ['top', 'bottom'],
    accessory: ['top', 'bottom', 'footwear'],
  };
  return (coreSlots[baseSlot] || slots.filter(slot => !['accessory', 'outerwear'].includes(slot)))
    .filter(slot => slots.includes(slot));
}

function selectCoordinatedOutfits(base, slotResults, slots, occasion, maxOutfits = 3) {
  const baseCandidate = {
    color: base.color,
    style: base.style || base.usage,
    pattern: base.pattern,
  };
  const requiredSlots = requiredOutfitSlots(normalize(base.slot), slots);
  let beam = [{ items: [], pairTotal: 0, pairCount: 0, qualityTotal: 0 }];

  for (const slot of slots) {
    const data = slotResults[slot];
    const candidates = [
      ...(data.fromWardrobe || []).map(item => ({
        ...item,
        slot,
        source: 'wardrobe',
        name: item.label,
        _score: Number(item.match) / 100,
      })),
      ...(data.products || []).map(item => ({
        ...item,
        slot,
        source: 'catalog',
        _score: Number(item.match) / 100,
      })),
    ];
    const next = beam.slice(); // A slot may stay empty when no suitable option exists.

    for (const state of beam) {
      for (const candidate of candidates) {
        const comparisons = [baseCandidate, ...state.items].map(item =>
          outfitPairCompatibility(candidate, item, occasion)
        );
        const candidateHarmony = comparisons.reduce((sum, score) => sum + score, 0) /
          comparisons.length;

        if (candidateHarmony < 0.38 || candidate._score < 0.35) continue;

        next.push({
          items: [...state.items, candidate],
          pairTotal: state.pairTotal + comparisons.reduce((sum, score) => sum + score, 0),
          pairCount: state.pairCount + comparisons.length,
          qualityTotal: state.qualityTotal + candidate._score,
        });
      }
    }

    next.sort((a, b) => selectionScore(b, slots.length) - selectionScore(a, slots.length));
    beam = next.slice(0, 500);
  }

  const bestStates = beam
    .filter(state => requiredSlots.every(slot => state.items.some(item => item.slot === slot)))
    .sort((a, b) => selectionScore(b, slots.length) - selectionScore(a, slots.length));
  const uniqueStates = [];
  const signatures = new Set();

  for (const state of bestStates) {
    const signature = state.items.map(item => `${item.source}:${item.id}`).sort().join('|');
    if (!signatures.has(signature)) {
      signatures.add(signature);
      uniqueStates.push(state);
    }
  }

  const selected = [];
  const usedProductKeys = new Set();

  while (selected.length < maxOutfits && uniqueStates.length) {
    let bestIndex = uniqueStates.findIndex(state =>
      state.items.every(item => !usedProductKeys.has(`${item.source}:${item.id}`))
    );

    if (bestIndex === -1) {
      // If the catalog cannot provide a fully disjoint combination, choose the
      // next best distinct outfit with the fewest product overlaps.
      let fewestOverlaps = Infinity;
      for (let index = 0; index < uniqueStates.length; index++) {
        const overlapCount = uniqueStates[index].items.filter(item =>
          usedProductKeys.has(`${item.source}:${item.id}`)
        ).length;
        if (overlapCount < fewestOverlaps) {
          fewestOverlaps = overlapCount;
          bestIndex = index;
        }
      }
    }

    const [chosen] = uniqueStates.splice(bestIndex, 1);
    selected.push(chosen.items);
    for (const item of chosen.items) usedProductKeys.add(`${item.source}:${item.id}`);
  }

  return selected;
}

function selectCoordinatedOutfit(base, slotResults, slots, occasion) {
  return selectCoordinatedOutfits(base, slotResults, slots, occasion, 1)[0] || [];
}

function outfitExplanation(base, selectedItems, occasion, weather) {
  const items = [{ color: base.color, style: base.style, pattern: base.pattern }, ...selectedItems];
  const colorScores = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      colorScores.push(colorHarmonyScore(items[i].color, items[j].color));
    }
  }
  const averageColorHarmony = colorScores.length
    ? colorScores.reduce((sum, score) => sum + score, 0) / colorScores.length
    : 0.65;
  const colorNames = [...new Set(items.map(item => normalize(item.color)).filter(Boolean))];
  const colorReason = averageColorHarmony >= 0.80
    ? `The ${colorNames.join(', ')} tones work together through neutral, complementary or analogous color harmony.`
    : `The selected ${colorNames.join(', ')} colors are the best-scoring available match for the uploaded item.`;
  const selectedStyles = [...new Set(selectedItems
    .map(item => normalizeUsage(item.style || item.usage))
    .filter(Boolean))];
  const reasons = [
    colorReason,
    `The ${occasion} occasion is matched by ${selectedStyles.length ? selectedStyles.join(' and ') : 'occasion-appropriate'} pieces scored together for style consistency.`,
  ];
  const footwear = selectedItems.find(item => item.slot === 'footwear');
  if (footwear) {
    const footwearName = footwear.name || footwear.label || footwear.category || 'selected footwear';
    const footwearText = getProductText(footwear);
    if (['party', 'date', 'wedding'].includes(occasion)) {
      reasons.push(`${footwearName} adds a dressier finish for ${occasion}.`);
    } else if (occasion === 'college' || occasion === 'casual') {
      reasons.push(`${footwearName} keeps the outfit practical for ${occasion}.`);
    } else {
      reasons.push(`${footwearName} was selected to suit the ${occasion} outfit.`);
    }
    if (/\b(heels?|pumps?|ballet flats?)\b/i.test(footwearText) && ['party', 'date', 'wedding'].includes(occasion)) {
      reasons.push('Its dressy shape complements the occasion.');
    }
  }
  const profile = weatherProfile(weather);

  if (profile) {
    const actual = `${Math.round(profile.tempC)}°C`;
    const feels = Math.abs(profile.tempC - profile.feelsLikeC) >= 2
      ? ` (feels like ${Math.round(profile.feelsLikeC)}°C)`
      : '';
    const condition = weather.condition ? `, ${weather.condition.toLowerCase()}` : '';
    reasons.push(`Weather ranking uses ${actual}${feels}${weather.city ? ` in ${weather.city}` : ''}${condition}.`);
    if (profile.coldestC <= 15) reasons.push('Warm layers and closed footwear receive priority.');
    else if (profile.warmestC >= 23) reasons.push('Lightweight, breathable pieces receive priority.');
    if (profile.rainy) reasons.push('Rain protection is considered for outerwear and footwear.');
    if (profile.windy) reasons.push('Wind speed is considered when choosing layers and closed footwear.');
  } else {
    reasons.push('Live weather was unavailable, so weather did not affect item selection.');
  }

  return reasons.join(' ');
}

function buildOutfitBaseItem(base, slot, gender) {
  return {
    source: 'uploaded',
    slot,
    category: base.category || slot,
    color: base.color || 'Unknown',
    pattern: base.pattern || '',
    style: base.style || base.usage || '',
    gender,
  };
}

// --------------------------------------------------
// 15. WEATHER MESSAGES
// --------------------------------------------------

function weatherNotes(weather) {
  if (!weather) return [];

  const notes = [];
  const profile = weatherProfile(weather);

  if (profile) {
    const location = weather.city ? ` in ${weather.city}` : '';
    const temperature = `${Math.round(profile.tempC)}°C`;
    const feelsLike = Math.abs(profile.tempC - profile.feelsLikeC) >= 2
      ? ` (feels like ${Math.round(profile.feelsLikeC)}°C)`
      : '';
    let clothingAdvice;

    if (profile.coldestC <= 8) {
      clothingAdvice = 'A warm sweater, insulated coat and boots are recommended.';
    } else if (profile.coldestC <= 15) {
      clothingAdvice = 'A sweater or jacket, jeans and closed footwear are recommended.';
    } else if (profile.warmestC <= 22) {
      clothingAdvice = 'Shirts, light cardigans and trousers should be comfortable.';
    } else {
      clothingAdvice = 'Breathable tops and lightweight trousers are recommended.';
    }

    notes.push(`It's ${temperature}${location}${feelsLike}. ${clothingAdvice}`);

    if (profile.rainy) {
      notes.push('Rain is expected; choose water-resistant outerwear and footwear and avoid suede.');
    }
    if (profile.windy) {
      notes.push('Strong wind is expected; add a wind-resistant outer layer and choose closed footwear.');
    }
  } else {
    const band = normalize(weather.band);
    if (band === 'cold') notes.push("It's cold today! Add a warm jacket, sweater or hoodie to your outfit.");
    if (band === 'warm') notes.push('The weather is warm. Keep your outfit light and comfortable.');
    if (band === 'hot') notes.push("It's hot today! Choose breathable cotton or linen and lighter colours.");
    if (weather.rainy) notes.push('Rain is expected. Carry an umbrella and avoid suede footwear.');
  }

  return notes;
}

// --------------------------------------------------
// 16. MAIN RECOMMENDATION FUNCTION
// --------------------------------------------------

function recommend({
  base = {},
  occasion,
  wardrobe = [],
  weather = null,
  gender = 'auto',
}) {
  const key = normalize(occasion) || 'casual';
  const cfg = OCCASIONS[key] || OCCASIONS.casual;

  const detectedGender = resolveGender(gender, base);

  console.log('[Recommender] Selected gender:', detectedGender);
  console.log('[Recommender] Selected occasion:', key);
  console.log('[Recommender] Base colour:', base.color);
  const profile = weatherProfile(weather);
  console.log('[Recommender] Weather:', profile
    ? `${profile.tempC}°C (feels like ${profile.feelsLikeC}°C)`
    : weather?.band || 'not provided');

  const baseSlot = normalize(base.slot);

  if (!SLOTS_NEEDED[baseSlot]) {
    return {
      occasion: key,
      gender: detectedGender,
      summary: 'Unable to identify a compatible clothing category.',
      slots: {},
      notes: weatherNotes(weather),
    };
  }

  if (detectedGender === 'unknown') {
    return {
      occasion: key,
      gender: detectedGender,
      summary: 'Please select a valid gender to get matching recommendations.',
      slots: {},
      notes: weatherNotes(weather),
    };
  }

  const slots = [...SLOTS_NEEDED[baseSlot]];

  // Add outerwear for party and wedding outfits
  if (
    ['party', 'wedding'].includes(key) &&
    baseSlot !== 'outerwear' &&
    !slots.includes('outerwear')
  ) {
    slots.push('outerwear');
  }

  // Add layers in cool weather, and protective outerwear for rain or strong wind.
  if (
    ((profile && (profile.coldestC <= 22 || profile.rainy || profile.windy)) ||
      (!profile && normalize(weather?.band) === 'cold')) &&
    baseSlot !== 'outerwear' &&
    !slots.includes('outerwear')
  ) {
    slots.push('outerwear');
  }

  const result = {};

  // Filter wardrobe items
  const validWardrobe = wardrobe.filter(item => {
    if (!genderMatches(item.gender, detectedGender)) {
      return false;
    }

    if (isKidsProduct(item)) {
      return false;
    }

    if (isExcludedProduct(item)) {
      return false;
    }

    return true;
  });

  for (const slot of slots) {
    const owned = validWardrobe
      .filter(item => normalize(item.slot) === slot)
      .map(item => ({
        item,
        score: profile
          ? colorScore(base.color, item.color) * 0.30 +
            styleScore({ usage: item.style || item.usage }, cfg) * 0.25 +
            weatherProductScore(item, slot, weather) * 0.45
          : colorScore(base.color, item.color) * 0.55 +
            styleScore({ usage: item.style || item.usage }, cfg) * 0.45,
      }))
      .filter(entry => entry.score >= 0.65)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ item, score }) => ({
        id: String(item._id),
        imageUrl: item.imageUrl,
        label: [item.color, item.category].filter(Boolean).join(' '),
        color: item.color || 'Unknown',
        category: item.category || slot,
        gender: normalizeGender(item.gender),
        style: item.style || item.usage || '',
        pattern: item.pattern || '',
        match: Math.round(score * 100),
      }));

    const products = getCatalogProducts(
      base,
      slot,
      key,
      cfg,
      detectedGender,
      weather
    );

    result[slot] = {
      fromWardrobe: owned,
      products,
      suggestions: [],
      message:
        owned.length === 0 && products.length === 0
          ? `No compatible ${slot} products found for this outfit.`
          : '',
    };
  }

  const selectedOutfits = selectCoordinatedOutfits(base, result, slots, key, 3);
  const outfitBase = buildOutfitBaseItem(base, baseSlot, detectedGender);

  const formatOutfit = (selectedItems, index) => {
    const outfitSlots = Object.fromEntries(slots.map(slot => [slot, {
      fromWardrobe: [],
      products: [],
      suggestions: [],
      message: `No compatible ${slot} option found for this outfit.`,
    }]));

    for (const candidate of selectedItems) {
      const { _score, source, slot, name, ...item } = candidate;
      if (!outfitSlots[slot]) continue;
      const selected = {
        ...item,
        match: Math.round(Math.max(0, Math.min(1, _score)) * 100),
      };
      if (source === 'wardrobe') outfitSlots[slot].fromWardrobe.push(selected);
      else outfitSlots[slot].products.push({ ...selected, name: name || selected.name });
      outfitSlots[slot].message = '';
    }

    const state = {
      items: selectedItems,
      pairTotal: selectedItems.reduce((sum, item, itemIndex) => {
        const previous = [
          { color: base.color, style: base.style || base.usage, pattern: base.pattern },
          ...selectedItems.slice(0, itemIndex),
        ];
        return sum + previous.reduce((pairSum, other) =>
          pairSum + outfitPairCompatibility(item, other, key), 0);
      }, 0),
      pairCount: selectedItems.reduce((count, _item, itemIndex) => count + itemIndex + 1, 0),
      qualityTotal: selectedItems.reduce((sum, item) => sum + item._score, 0),
    };

    return {
      id: `outfit-${index + 1}`,
      outfitBase,
      outfitExplanation: outfitExplanation(base, selectedItems, key, weather),
      outfitCompatibility: Math.round(selectionScore(state, slots.length) * 100),
      slots: outfitSlots,
    };
  };

  const outfits = selectedOutfits.map(formatOutfit);
  const firstOutfit = outfits[0] || {
    outfitBase,
    outfitExplanation: 'No complete compatible outfit was found with the available catalog and wardrobe items.',
    outfitCompatibility: 0,
    slots: Object.fromEntries(slots.map(slot => [slot, {
      fromWardrobe: [], products: [], suggestions: [],
      message: `No compatible ${slot} option found for this outfit.`,
    }])),
  };

  return {
    occasion: key,
    gender: detectedGender,
    summary: `${base.color || 'Unknown colour'} ${base.category || 'clothing'} styled for ${key}`,
    outfitBase: firstOutfit.outfitBase,
    outfitExplanation: firstOutfit.outfitExplanation,
    outfitCompatibility: firstOutfit.outfitCompatibility,
    outfits,
    slots: firstOutfit.slots,
    notes: weatherNotes(weather),
  };
}

// --------------------------------------------------
// 17. EXPORTS
// --------------------------------------------------

module.exports = {
  recommend,
  OCCASIONS: Object.keys(OCCASIONS),
  _testing: {
    colorHarmonyScore,
    styleHarmonyScore,
    outfitPairCompatibility,
    genderMatches,
    productSlot,
    isProductSuitableForOccasion,
    weatherProductScore,
    outfitExplanation,
    buildOutfitBaseItem,
    isExcludedProduct,
    SLOTS_NEEDED,
    selectCoordinatedOutfit,
    selectCoordinatedOutfits,
    requiredOutfitSlots,
  },
};
