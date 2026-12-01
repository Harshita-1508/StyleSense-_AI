
const fs = require('fs');
const path = require('path');

// --------------------------------------------------
// 1. CATALOG PATH
// --------------------------------------------------

const CATALOG_PATH = path.resolve(
  process.env.CATALOG_PATH || path.join(__dirname, '..', '..', 'dataset', 'catalog.json')
);

let cachedCatalog = null;
let slotCache = {};

// --------------------------------------------------
// 2. NORMALIZE TEXT
// --------------------------------------------------

function normalize(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_-]/g, ' ');
}

// --------------------------------------------------
// 3. LOAD CATALOG
// --------------------------------------------------

function getCatalog() {
  if (cachedCatalog) {
    return cachedCatalog;
  }

  if (!fs.existsSync(CATALOG_PATH)) {
    throw new Error(
      `Catalog not found at ${CATALOG_PATH}. Run scripts/prepare-catalog.js first.`
    );
  }

  const raw = fs.readFileSync(CATALOG_PATH, 'utf8');
  const products = JSON.parse(raw);

  if (!Array.isArray(products)) {
    throw new Error(
      'Invalid catalog format: expected an array of products.'
    );
  }

  // Keep products having an ID and an available local image.
  cachedCatalog = products.filter((product) => {
    return (
      product &&
      product.id !== undefined &&
      product.id !== null &&
      product.imageExists === true &&
      product.imageUrl
    );
  });

  console.log(
    `[Catalog] Loaded ${cachedCatalog.length} products with local images.`
  );

  return cachedCatalog;
}

// --------------------------------------------------
// 4. GET PRODUCT SEARCH TEXT
// --------------------------------------------------

function getProductText(product) {
  return [
    product.masterCategory,
    product.subCategory,
    product.articleType,
    product.productDisplayName
  ]
    .map(normalize)
    .join(' ');
}

// --------------------------------------------------
// 5. IDENTIFY PRODUCT SLOT
// --------------------------------------------------

function identifyProductSlot(product) {
  const master = normalize(product.masterCategory);
  const sub = normalize(product.subCategory);
  const article = normalize(product.articleType);
  const name = normalize(product.productDisplayName);

  const text = `${master} ${sub} ${article} ${name}`;

  // Exclude unrelated products.
  if (
    /wallet|passport|card holder|key chain|phone case|laptop case|perfume|deodorant|lipstick|make up|skin care|shoe brush|shoe polish|shoe care|shoe tree|shoe horn/.test(text)
  ) {
    return null;
  }

  // ------------------------------------------------
  // FOOTWEAR
  // ------------------------------------------------

  if (
    master === 'footwear' ||
    sub === 'footwear' ||
    sub === 'shoes' ||
    /\b(shoes?|sneakers?|sandals?|flip flops?|heels?|flats?|loafers?|boots?|juttis?|moccasins?|clogs?|slippers?|floaters?)\b/.test(text)
  ) {
    return 'footwear';
  }

  // ------------------------------------------------
  // ACCESSORIES
  // ------------------------------------------------

  if (
    master === 'accessories' ||
    /\b(watches?|wristbands?|sunglasses|sunglass|belts?|bags?|backpacks?|handbags?|clutches|bracelets?|necklaces?|earrings?|rings?|scarves|caps?|hats?|ties|cufflinks)\b/.test(text)
  ) {
    return 'accessory';
  }

  // ------------------------------------------------
  // OUTERWEAR
  // ------------------------------------------------

  if (
    /jacket|coat|blazer|sweater|hoodie|sweatshirt|cardigan|shrug|waistcoat/.test(text)
  ) {
    return 'outerwear';
  }

  // ------------------------------------------------
  // DRESSES
  // ------------------------------------------------

  if (
    sub === 'dresses' ||
    sub === 'dress' ||
    /\b(dress|gown|jumpsuit|romper|saree|sari|lehenga)\b/.test(text)
  ) {
    return 'dress';
  }

  // ------------------------------------------------
  // BOTTOMWEAR
  // ------------------------------------------------

  if (
    sub === 'bottomwear' ||
    /\b(trousers?|pants?|jeans?|leggings?|skirts?|shorts?|chinos?|joggers?|palazzos?|salwar|churidar|cargo|capris?|tights|track pants?)\b/.test(text)
  ) {
    return 'bottom';
  }

  // ------------------------------------------------
  // TOPWEAR
  // ------------------------------------------------

  if (
    sub === 'topwear' ||
    /\b(shirts?|t shirts?|tshirts?|tops?|kurtas?|kurtis?|tunics?|polos?|blouses?)\b/.test(text)
  ) {
    return 'top';
  }

  return null;
}

// --------------------------------------------------
// 6. GET PRODUCTS BY SLOT
// --------------------------------------------------

function getProductsBySlot(slot) {
  const key = normalize(slot);

  const validSlots = [
    'top',
    'bottom',
    'dress',
    'footwear',
    'outerwear',
    'accessory'
  ];

  if (!validSlots.includes(key)) {
    return [];
  }

  // Return cached slot products if already generated.
  if (slotCache[key]) {
    return slotCache[key];
  }

  const products = getCatalog();

  const filteredProducts = products.filter((product) => {
    return identifyProductSlot(product) === key;
  });

  slotCache[key] = filteredProducts;

  console.log(
    `[Catalog] ${key}: ${filteredProducts.length} products found.`
  );

  return filteredProducts;
}

// --------------------------------------------------
// 7. GET PRODUCTS BY GENDER
// --------------------------------------------------

function getProductsByGender(slot, gender) {
  const products = getProductsBySlot(slot);
  const selectedGender = normalize(gender);

  if (!selectedGender || selectedGender === 'auto') {
    return [];
  }

  return products.filter((product) => {
    const productGender = normalize(product.gender);

    if (
      ['unisex', 'all'].includes(productGender)
    ) {
      return true;
    }

    if (
      ['women', 'woman', 'female', 'girls', 'girl'].includes(selectedGender)
    ) {
      return ['women', 'woman', 'female', 'girls', 'girl'].includes(
        productGender
      );
    }

    if (
      ['men', 'man', 'male', 'boys', 'boy'].includes(selectedGender)
    ) {
      return ['men', 'man', 'male', 'boys', 'boy'].includes(
        productGender
      );
    }

    return false;
  });
}

// --------------------------------------------------
// 8. CLEAR CACHE
// --------------------------------------------------

function clearCatalogCache() {
  cachedCatalog = null;
  slotCache = {};

  console.log('[Catalog] Cache cleared.');
}

// --------------------------------------------------
// 9. EXPORTS
// --------------------------------------------------

module.exports = {
  getCatalog,
  getProductsBySlot,
  getProductsByGender,
  identifyProductSlot,
  clearCatalogCache
};
