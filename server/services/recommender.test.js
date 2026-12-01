const test = require('node:test');
const assert = require('node:assert/strict');

const { recommend, _testing: scoring } = require('./recommender');
const { buildGenderAdvisory } = require('./genderAdvisory');

test('color harmony favors complementary, analogous and neutral combinations', () => {
  assert.ok(scoring.colorHarmonyScore('red', 'green') >= 0.9);
  assert.ok(scoring.colorHarmonyScore('blue', 'purple') > scoring.colorHarmonyScore('blue', 'yellow'));
  assert.ok(scoring.colorHarmonyScore('navy', 'white') >= 0.9);
  assert.ok(scoring.colorHarmonyScore('red', 'green') > scoring.colorHarmonyScore('red', 'blue'));
});

test('style compatibility favors occasion-consistent combinations', () => {
  assert.ok(scoring.styleHarmonyScore('casual', 'minimal', 'college') > 0.8);
  assert.ok(scoring.styleHarmonyScore('formal', 'casual', 'office') < 0.2);
  assert.ok(scoring.styleHarmonyScore('party', 'formal', 'party') > 0.75);
});

test('gender filtering accepts unisex and rejects opposite-gender catalog items', () => {
  assert.equal(scoring.genderMatches('Unisex', 'male'), true);
  assert.equal(scoring.genderMatches('Women', 'male'), false);
  assert.equal(scoring.genderMatches('Men', 'female'), false);
});

test('clothing categories map to compatible outfit slots', () => {
  assert.equal(scoring.productSlot({subCategory:'Dresses', articleType:'Dress'}), 'dress');
  assert.equal(scoring.productSlot({subCategory:'Bottomwear', articleType:'Jeans'}), 'bottom');
  assert.deepEqual(scoring.SLOTS_NEEDED.dress, ['footwear', 'accessory']);
  assert.deepEqual(scoring.SLOTS_NEEDED.bottom, ['top', 'footwear', 'accessory']);
  assert.equal(scoring.productSlot({masterCategory:'Accessories', articleType:'Belts'}), 'accessory');
  assert.equal(scoring.productSlot({masterCategory:'Accessories', articleType:'Watches'}), 'accessory');
  assert.equal(scoring.productSlot({masterCategory:'Footwear', articleType:'Flats'}), 'footwear');
  assert.equal(scoring.productSlot({masterCategory:'Footwear', articleType:'Heels'}), 'footwear');
  assert.equal(scoring.productSlot({subCategory:'Topwear', articleType:'Shirts'}), 'top');
  assert.equal(scoring.productSlot({subCategory:'Bottomwear', articleType:'Trousers'}), 'bottom');
});

test('party footwear accepts dress shoes and rejects casual sneakers without weather pressure', () => {
  assert.equal(scoring.isProductSuitableForOccasion(
    {productDisplayName:'Evening Block Heels'}, 'footwear', 'party'), true);
  assert.equal(scoring.isProductSuitableForOccasion(
    {productDisplayName:'Everyday Sneakers'}, 'footwear', 'party'), false);
});

function buildFixtureOutfit(base, slots, options, occasion = 'college') {
  const results = Object.fromEntries(slots.map(slot => [slot, {
    fromWardrobe: [],
    products: [{
      id: `${slot}-match`,
      name: `${options[slot].color} ${options[slot].style} ${slot}`,
      color: options[slot].color,
      style: options[slot].style,
      pattern: 'solid',
      gender: 'male',
      match: 88,
      imageUrl: `/catalog-images/${slot}-match.jpg`,
    }],
  }]));
  return {
    baseItem: scoring.buildOutfitBaseItem(base, base.slot, 'male'),
    selected: scoring.selectCoordinatedOutfit(base, results, slots, occasion),
  };
}

test('uploaded Bottom is included with a compatible Top, Footwear and suitable Accessory', () => {
  const base = {slot:'bottom',category:'bottom',color:'cream',style:'casual',pattern:'solid'};
  const outfit = buildFixtureOutfit(base, scoring.SLOTS_NEEDED.bottom, {
    top:{color:'navy',style:'casual'},
    footwear:{color:'black',style:'casual'},
    accessory:{color:'off white',style:'casual'},
  });
  assert.equal(outfit.baseItem.color, 'cream');
  assert.equal(outfit.baseItem.slot, 'bottom');
  assert.deepEqual(outfit.selected.map(item => item.slot), ['top','footwear','accessory']);
});

test('uploaded Top is included with a compatible Bottom, Footwear and suitable Accessory', () => {
  const base = {slot:'top',category:'top',color:'navy',style:'casual',pattern:'solid'};
  const outfit = buildFixtureOutfit(base, scoring.SLOTS_NEEDED.top, {
    bottom:{color:'cream',style:'casual'},
    footwear:{color:'black',style:'casual'},
    accessory:{color:'off white',style:'casual'},
  });
  assert.equal(outfit.baseItem.color, 'navy');
  assert.deepEqual(outfit.selected.map(item => item.slot), ['bottom','footwear','accessory']);
});

test('uploaded Dress is included with suitable Footwear and no forced Bottom', () => {
  const base = {slot:'dress',category:'dress',color:'black',style:'party',pattern:'solid'};
  const results = {
    footwear:{fromWardrobe:[],products:[{id:'heels',name:'Black Heels',color:'black',style:'party',pattern:'solid',match:90}]},
    accessory:{fromWardrobe:[],products:[{id:'clutch',name:'Black Clutch',color:'black',style:'party',pattern:'solid',match:82}]},
  };
  const selected = scoring.selectCoordinatedOutfit(base, results, scoring.SLOTS_NEEDED.dress, 'party');
  const outfitBase = scoring.buildOutfitBaseItem(base, 'dress', 'female');
  assert.equal(outfitBase.slot, 'dress');
  assert.deepEqual(selected.map(item => item.slot), ['footwear','accessory']);
  assert.ok(!selected.some(item => ['top','bottom'].includes(item.slot)));
});

test('weather favors warm layers and rain-appropriate footwear', () => {
  const cold = {tempC:5, feelsLikeC:2, band:'cold'};
  assert.ok(scoring.weatherProductScore({productDisplayName:'Wool Puffer Coat'}, 'outerwear', cold) >
    scoring.weatherProductScore({productDisplayName:'Light Linen Jacket'}, 'outerwear', cold));
  assert.ok(scoring.weatherProductScore({productDisplayName:'Thermal Wool Trousers'}, 'bottom', cold) >
    scoring.weatherProductScore({productDisplayName:'Light Linen Trousers'}, 'bottom', cold));

  const rain = {tempC:18, feelsLikeC:18, rainy:true, rainMm:1};
  assert.ok(scoring.weatherProductScore({productDisplayName:'Waterproof Rain Boots'}, 'footwear', rain) >
    scoring.weatherProductScore({productDisplayName:'Suede Casual Shoes'}, 'footwear', rain));

  const wind = {tempC:12, feelsLikeC:7, windy:true, windSpeedMps:10};
  assert.ok(scoring.weatherProductScore({productDisplayName:'Windproof Jacket'}, 'outerwear', wind) >
    scoring.weatherProductScore({productDisplayName:'Light Cardigan'}, 'outerwear', wind));
  assert.ok(scoring.weatherProductScore({productDisplayName:'Closed Walking Shoes'}, 'footwear', wind) >
    scoring.weatherProductScore({productDisplayName:'Open Sandals'}, 'footwear', wind));

  const hot = {tempC:31, feelsLikeC:34};
  assert.ok(scoring.weatherProductScore({productDisplayName:'Cotton Breathable Shirt'}, 'top', hot) >
    scoring.weatherProductScore({productDisplayName:'Wool Sweater'}, 'top', hot));
  assert.ok(scoring.weatherProductScore({productDisplayName:'Lightweight Cotton Trousers'}, 'bottom', hot) >
    scoring.weatherProductScore({productDisplayName:'Fleece Lined Trousers'}, 'bottom', hot));
});

test('weather unavailable uses the neutral legacy score and says it was unavailable', () => {
  assert.equal(scoring.weatherProductScore({productDisplayName:'Everyday Shirt'}, 'top', null), 0.70);
  assert.match(scoring.outfitExplanation({color:'cream'}, [], 'college', null), /weather was unavailable/i);
});

test('excluded products cannot enter catalog or outfit selection', () => {
  for (const name of ['Lingerie Bra', 'Women Panties', 'Men Boxers', 'Undershirt', 'Bermuda Shorts']) {
    assert.equal(scoring.isExcludedProduct({articleType:name}), true, name);
    assert.equal(scoring.productSlot({articleType:name, subCategory:'Apparel'}), null, name);
  }
});

test('outfit-level selection chooses a coordinated set over higher-scoring clashes', () => {
  const slots = ['top', 'bottom'];
  const results = {
    top: {fromWardrobe:[], products:[
      {id:'clashing-top', name:'Formal Green Floral Top', color:'green', style:'formal', pattern:'floral', match:99},
      {id:'coordinated-top', name:'Casual Green Top', color:'green', style:'casual', pattern:'solid', match:82},
    ]},
    bottom: {fromWardrobe:[], products:[
      {id:'coordinated-bottom', name:'Casual White Trousers', color:'white', style:'casual', pattern:'solid', match:80},
      {id:'clashing-bottom', name:'Formal Blue Trousers', color:'blue', style:'formal', pattern:'striped', match:98},
    ]},
  };

  const selected = scoring.selectCoordinatedOutfit(
    {color:'red', style:'casual', pattern:'solid'},
    results,
    slots,
    'casual'
  );
  assert.deepEqual(selected.map(item => item.id), ['coordinated-top', 'coordinated-bottom']);
});

test('real catalog produces up to three distinct complete outfits with the uploaded base repeated', () => {
  const base = {slot:'bottom', category:'trousers', color:'cream', style:'casual', pattern:'solid'};
  const result = recommend({
    base,
    gender:'men',
    occasion:'college',
    wardrobe:[],
    weather:{city:'Test City', tempC:18, feelsLikeC:18, condition:'Clear', rainMm:0, windSpeedMps:1},
  });

  assert.equal(result.outfits.length, 3, 'the available catalog supports three complete outfits');
  for (const outfit of result.outfits) {
    assert.equal(outfit.outfitBase.slot, 'bottom');
    assert.equal(outfit.outfitBase.color, 'cream');
    assert.ok(outfit.slots.top?.products.length);
    assert.ok(outfit.slots.footwear?.products.length);
    for (const [slot, data] of Object.entries(outfit.slots)) {
      const selectedItems = [...data.products, ...data.fromWardrobe];
      assert.ok(selectedItems.every(item => item.imageUrl), `${slot} must use an existing product image`);
      assert.ok(selectedItems.every(item => scoring.productSlot({
        masterCategory: slot === 'footwear' ? 'Footwear' : undefined,
        subCategory: slot === 'top' ? 'Topwear' : slot === 'bottom' ? 'Bottomwear' : undefined,
        articleType: item.category || item.name,
        productDisplayName: item.name,
      }) === slot), `${slot} results must match their product category`);
      assert.ok(selectedItems.every(item => !scoring.isExcludedProduct({
        articleType: item.category,
        productDisplayName: item.name,
      })));
    }
  }

  const ids = result.outfits.flatMap(outfit => Object.values(outfit.slots)
    .flatMap(data => [...data.products, ...data.fromWardrobe].map(item => item.id)));
  assert.equal(new Set(ids).size, ids.length, 'catalog product IDs should not repeat across outfits when enough exist');
});

test('actual catalog recommendations retain selected gender and keep dress outfits free of tops and bottoms', () => {
  const result = recommend({
    base:{slot:'dress', category:'dress', color:'black', style:'party', pattern:'solid'},
    gender:'women',
    occasion:'party',
    wardrobe:[],
    weather:{city:'Test City', tempC:20, feelsLikeC:20, condition:'Clear', rainMm:0, windSpeedMps:1},
  });
  assert.ok(result.outfits.length >= 1);
  for (const outfit of result.outfits) {
    assert.equal(outfit.outfitBase.slot, 'dress');
    assert.ok(outfit.slots.footwear?.products.length);
    assert.equal(outfit.slots.top, undefined);
    assert.equal(outfit.slots.bottom, undefined);
    assert.ok(Object.values(outfit.slots).flatMap(data => data.products)
      .every(product => scoring.genderMatches(product.gender, 'women')));
  }
});

test('gender mismatch and low confidence remain advisory while selected gender controls filtering', () => {
  const advisory = buildGenderAdvisory('men', {gender:'women', confidence:0.61});
  assert.equal(advisory.selectedGender, 'men');
  assert.equal(advisory.detectedGender, 'women');
  assert.equal(advisory.mismatch, true);
  assert.equal(advisory.lowConfidence, true);

  const result = recommend({
    base:{slot:'bottom', category:'trousers', color:'navy', style:'casual', pattern:'solid'},
    gender:advisory.selectedGender,
    occasion:'college',
    wardrobe:[],
    weather:null,
  });
  assert.equal(result.gender, 'male');
  assert.ok(Object.values(result.slots).flatMap(data => data.products)
    .every(product => scoring.genderMatches(product.gender, 'male')));
});
