import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

async function loadTypeScriptModule(path, dependencies = {}, globals = {}) {
  const source = (await readFile(new URL(`../${path}`, import.meta.url), 'utf8'))
    .replace(/import\.meta\.env/g, '({})');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (specifier) => {
    if (Object.hasOwn(dependencies, specifier)) return dependencies[specifier];
    throw new Error(`Unexpected dependency in regression test: ${specifier}`);
  };
  vm.runInNewContext(output, {
    exports: module.exports,
    module,
    require: localRequire,
    console,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    Blob,
    File,
    FormData,
    ...globals,
  }, { filename: path });
  return module.exports;
}

const languageDetector = await loadTypeScriptModule('src/services/languageDetector.ts');
const entityExtractor = await loadTypeScriptModule('src/services/entityExtractor.ts');
const intentDetector = await loadTypeScriptModule('src/services/intentDetector.ts');
const multilingualResponses = await loadTypeScriptModule('src/services/multilingualResponses.ts');
const cropHealthService = await loadTypeScriptModule('src/services/cropHealthService.ts', {
  './sourceMetadata': {
    OFFICIAL_SOURCES: {
      ICAR: { name: 'ICAR', url: 'https://icar.org.in' },
      KISAN_SARATHI: { name: 'Kisan Sarathi', url: 'https://mkisan.gov.in' },
    },
    formatLastUpdated: () => 'now',
  },
});
const rbkFinderService = await loadTypeScriptModule('src/services/rbkFinderService.ts');
const marketService = await loadTypeScriptModule('src/services/marketService.ts', {
  './sourceMetadata': {
    OFFICIAL_SOURCES: {},
    formatLastUpdated: () => '',
  },
});

async function loadTestRadeEngine() {
  return loadTypeScriptModule('src/services/radeEngine.ts', {
    './intentDetector': intentDetector,
    './entityExtractor': entityExtractor,
    './freshnessValidator': { validateFreshness: () => ({ warning: null, level: 'FRESH' }) },
    './multilingualResponses': multilingualResponses,
    './languageDetector': languageDetector,
    './sourceMetadata': {
      OFFICIAL_SOURCES: {
        ICAR: { name: 'ICAR', url: 'https://icar.org.in' },
        KISAN_SARATHI: { name: 'Kisan Sarathi', url: 'https://mkisan.gov.in' },
        AGMARKNET: { name: 'AGMARKNET', url: 'https://data.gov.in' },
      },
      formatLastUpdated: () => 'now',
    },
    './marketService': {},
    './weatherService': {},
    './schemeService': {},
    './sellCropService': {},
    './cropHealthService': cropHealthService,
    './cropRecommendationService': {},
    './agricultureKnowledgeService': { getAgricultureKnowledge: () => null },
    './rbkFinderService': {},
  });
}

test('manual response language overrides the question language', () => {
  assert.equal(languageDetector.resolveResponseLanguage('te', 'selected', 'Explain this in English.'), 'te');
  assert.equal(languageDetector.resolveResponseLanguage('hi', 'selected', 'వాతావరణం ఎలా ఉంది?'), 'hi');
  assert.equal(
    languageDetector.resolveResponseLanguage('en', 'selected', 'నా టమాటా మొక్కల ఆకులు పసుపు రంగులోకి మారుతున్నాయి.'),
    'en',
  );
});

test('Auto uses the latest question language or Saaras detected voice language', () => {
  assert.equal(languageDetector.resolveResponseLanguage('en', 'auto', 'Naaku weather gurinchi cheppu.'), 'te');
  assert.equal(languageDetector.resolveResponseLanguage('en', 'auto', 'మిరప ధర ఎంత?'), 'te');
  assert.equal(languageDetector.resolveResponseLanguage('en', 'auto', 'नमस्ते, मौसम कैसा है?'), 'hi');
  assert.equal(languageDetector.resolveResponseLanguage('te', 'auto', 'How is the weather?', 'en-IN'), 'en');
  assert.equal(languageDetector.resolveResponseLanguage('en', 'auto', 'Pachimirchi rate entha?'), 'te');
  assert.equal(
    languageDetector.resolveResponseLanguage('en', 'auto', 'నా టమాటా మొక్కల ఆకులు పసుపు రంగులోకి మారుతున్నాయి.'),
    'te',
  );
  assert.equal(
    languageDetector.resolveResponseLanguage('en', 'auto', 'टमाटर के पत्ते पीले हो रहे हैं।'),
    'hi',
  );
});

test('multilingual tomato yellow-leaf reports route safely with crop and symptom metadata', async () => {
  const radeEngine = await loadTestRadeEngine();
  const cases = [
    {
      language: 'en',
      query: 'Tomato leaves turning yellow.',
      detectedLanguage: 'en',
    },
    {
      language: 'en',
      query: 'My tomato plants have yellow leaves. What should I check first?',
      detectedLanguage: 'en',
    },
    {
      language: 'hi',
      query: 'टमाटर के पत्ते पीले हो रहे हैं।',
      detectedLanguage: 'hi',
      localizedSymptom: 'पत्तियों का पीला पड़ना',
      localizedAssessment: 'केवल इन लक्षणों के आधार पर कारण निर्धारित नहीं किया जा सकता।',
      localizedCauseTerms: ['पोषक तत्वों का असंतुलन', 'पानी का तनाव', 'जल निकासी की समस्या', 'कीट', 'संभावित रोग'],
      localizedChecks: ['पुरानी पत्तियां', 'पत्तियों की निचली सतह', 'मिट्टी की नमी', 'रासायनिक उपचार न करें'],
    },
    {
      language: 'te',
      query: 'నా టమాటా మొక్కల ఆకులు పసుపు రంగులోకి మారుతున్నాయి. ముందుగా ఏమి తనిఖీ చేయాలి?',
      detectedLanguage: 'te',
      localizedSymptom: 'ఆకులు పసుపు రంగులోకి మారడం',
      localizedAssessment: 'ఈ లక్షణాల ఆధారంగా మాత్రమే కారణాన్ని నిర్ధారించలేము.',
      localizedCauseTerms: ['పోషకాల అసమతుల్యత', 'నీటి ఒత్తిడి', 'నీరు సరిగా బయటకు పోకపోవడం', 'పురుగులు', 'సాధ్యమైన వ్యాధి'],
      localizedChecks: ['పాత ఆకులా లేదా కొత్త ఆకులా', 'ఆకుల అడుగు భాగాన్ని', 'నేల తేమను', 'రసాయన చికిత్స చేయవద్దు'],
    },
  ];

  for (const { language, query, detectedLanguage, localizedSymptom, localizedAssessment, localizedCauseTerms, localizedChecks } of cases) {
    const entities = entityExtractor.extractEntities(query);
    const intent = intentDetector.detectIntent(query);
    const autoLanguage = languageDetector.resolveResponseLanguage('en', 'auto', query);
    const result = await radeEngine.processWithRADE(query, {
      location: null,
      language: autoLanguage,
      demoMode: false,
    });

    assert.equal(autoLanguage, detectedLanguage, query);
    assert.equal(intent.intent, 'CROP_DISEASE', query);
    assert.equal(intentDetector.isCropDiseaseDiagnosticRequest(query), true, query);
    assert.equal(result.intent, 'CROP_DISEASE', query);
    assert.equal(entities.crop, 'Tomato', query);
    assert.equal(entities.symptom, 'Yellowing leaves', query);
    assert.equal(entities.disease, null, query);
    assert.equal(result.response.confidence, 'Low', query);
    assert.equal(result.response.dataStatus, 'low', query);
    assert.ok(result.response.text.includes(localizedSymptom ?? 'Yellowing leaves'), query);
    assert.ok(result.response.text.includes(localizedAssessment ?? 'cause cannot be determined'), query);
    assert.match(result.response.text, /not a diagnosis|నిర్ధారణ కాదు|निदान नहीं/i, query);
    if (localizedCauseTerms) {
      for (const cause of localizedCauseTerms) assert.ok(result.response.text.includes(cause), `${query}: ${cause}`);
    }
    if (localizedChecks) {
      for (const instruction of localizedChecks) assert.ok(result.response.text.includes(instruction), `${query}: ${instruction}`);
      assert.doesNotMatch(result.response.text, /Check whether older or younger leaves|Inspect the undersides of leaves|Check soil moisture and drainage|Avoid chemical treatment/i, query);
    } else {
      assert.match(result.response.text, /Check whether older or younger leaves|Inspect the undersides of leaves/, query);
    }
    assert.ok(
      result.response.text.includes(multilingualResponses.getResponseTemplate(language).disclaimer.verifyWithOfficer),
      query,
    );

    const chips = multilingualResponses.formatEntities(language, entities, { hideDisease: true });
    assert.ok(chips.some((chip) => chip.endsWith(`: ${localizedSymptom ?? 'Yellowing leaves'}`)), query);
    assert.ok(chips.every((chip) => !/Disease|వ్యాధి|बीमारी|रोग/.test(chip)), query);
  }
});

test('Telugu turmeric remains distinct from yellowing leaves in another crop', () => {
  assert.equal(entityExtractor.extractEntities('పసుపు పంట గురించి చెప్పండి').crop, 'Turmeric');
  assert.equal(entityExtractor.extractEntities('నేను పసుపు సాగు చేస్తున్నాను').crop, 'Turmeric');

  const tomato = entityExtractor.extractEntities(
    'నా టమాటా మొక్కల ఆకులు పసుపు రంగులోకి మారుతున్నాయి.',
  );
  assert.equal(tomato.crop, 'Tomato');
  assert.equal(tomato.symptom, 'Yellowing leaves');
  assert.notEqual(tomato.crop, 'Turmeric');
});

test('yellow-leaf symptoms are reported as symptoms, never confirmed disease metadata', async () => {
  const query = 'My tomato plants have yellow leaves. What should I check first?';
  const entities = entityExtractor.extractEntities(query);
  const formatted = multilingualResponses.formatEntities('en', entities, { hideDisease: true });
  const radeEngine = await loadTestRadeEngine();
  const result = await radeEngine.processWithRADE(query, {
    location: null,
    language: 'en',
    demoMode: false,
  });

  assert.equal(entities.symptom, 'Yellowing leaves');
  assert.equal(entities.disease, null);
  assert.ok(formatted.includes('Reported symptom: Yellowing leaves'));
  assert.ok(formatted.every((chip) => !chip.startsWith('Reported disease:')));
  assert.doesNotMatch(result.response.text, /Yellow Leaf Disease/);
  assert.match(result.response.text, /cause cannot be determined from these symptoms alone/i);
  assert.match(result.response.text, /AI-assisted preliminary assessment \(not a diagnosis\)/);
});

test('crop extraction distinguishes green, dry, red, and unspecified chilli', () => {
  const cases = [
    ['Pachimirchi rate entha?', 'Green Chilli'],
    ['Green Chilli price?', 'Green Chilli'],
    ['Endu mirchi rate?', 'Dry Chillies'],
    ['Dry Chilli price?', 'Dry Chillies'],
    ['Red Chilli price?', 'Red Chilli'],
    ['Erra mirchi price?', 'Red Chilli'],
    ['ఎర్రమిర్చి ధర?', 'Red Chilli'],
    ['Market-lo mirchi rate entha undi?', 'Chilli'],
  ];
  for (const [question, expectedCrop] of cases) {
    assert.equal(entityExtractor.extractEntities(question).crop, expectedCrop, question);
  }
  assert.equal(intentDetector.detectIntent('Market-lo mirchi rate entha undi?').intent, 'MARKET_PRICE');
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Market-lo mirchi rate entha?', []), false);
});

test('all-three chilli follow-up uses only the current conversation clarification', () => {
  const priorClarification = [
    { role: 'user', text: 'Market-lo mirchi rate entha?' },
    { role: 'assistant', text: 'Do you mean fresh green chilli, dry chilli, or red chilli?' },
  ];
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Ippudu aa 3 rakalaki prices entha?', priorClarification), true);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Moodu rakala rates cheppu', [], true), true);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('three varieties prices', [], true), true);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('all three', [], true), true);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('all three rice varieties', [], true), false);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Ippudu aa 3 rakalaki prices entha?', []), false);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Moodu rakala rates cheppu', []), false);
  assert.equal(intentDetector.isAllChilliPriceFollowUp('Ippudu aa 3 rakalaki prices entha?', [
    { role: 'assistant', text: 'How can I help with weather today?' },
  ]), false);
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('Green chilli', 'Chilli'), 'Green Chilli');
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('Endu mirchi', 'Chilli'), 'Dry Chillies');
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('Erra mirchi', 'Chilli'), 'Red Chilli');
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('What is the weather?', 'Chilli'), null);
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('Green chilli', null), null);
  assert.equal(entityExtractor.resolveChilliMarketFollowUp('dry chilli leaves have brown spots', 'Chilli'), null);
  assert.equal(intentDetector.detectIntent('My chilli leaves have brown spots').intent, 'CROP_DISEASE');
});

test('RADE searches each requested chilli commodity separately and reports misses independently', async () => {
  const requestedCrops = [];
  const source = { sourceName: 'AGMARKNET', status: 'available', lastUpdated: null };
  const unrelatedRecords = [
    { commodity: 'Maize', market: 'M1', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 10, maxPrice: 20, modalPrice: 15, date: '2026-12-26' },
    { commodity: 'Paddy', market: 'M2', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 11, maxPrice: 21, modalPrice: 16, date: '2026-12-26' },
    { commodity: 'Brinjal', market: 'M3', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 12, maxPrice: 22, modalPrice: 17, date: '2026-12-26' },
    { commodity: 'Pumpkin', market: 'M4', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 13, maxPrice: 23, modalPrice: 18, date: '2026-12-26' },
    { commodity: 'Onion', market: 'M5', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 14, maxPrice: 24, modalPrice: 19, date: '2026-12-26' },
  ];
  const marketPrices = {
    fetchMarketPrices: async (_state, crop) => {
      requestedCrops.push(crop);
      const cropPrices = crop === 'Green Chilli'
        ? [{ commodity: 'Green Chilli', market: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', minPrice: 100, maxPrice: 120, modalPrice: 110, date: '2026-12-26', validationWarnings: [] }]
        : crop === 'Red Chilli'
          ? [{ commodity: 'Red Chilli', market: 'Warangal', district: 'Warangal', state: 'Telangana', minPrice: 200, maxPrice: 240, modalPrice: 220, date: '2026-12-25', validationWarnings: [] }]
          : [];
      return {
        prices: [...cropPrices, ...unrelatedRecords],
        source,
      };
    },
    filterPricesByCrop: marketService.filterPricesByCrop,
    rankMarketPricesByLocation: marketService.rankMarketPricesByLocation,
  };
  const radeEngine = await loadTypeScriptModule('src/services/radeEngine.ts', {
    './intentDetector': intentDetector,
    './entityExtractor': entityExtractor,
    './freshnessValidator': { validateFreshness: () => ({ warning: null }) },
    './multilingualResponses': {
      getResponseTemplate: () => ({
        status: { unavailable: 'Unavailable' },
        actions: { retry: 'Retry', openSource: 'Source', viewDetails: 'View prices' },
      }),
      formatEntities: () => [],
    },
    './languageDetector': languageDetector,
    './sourceMetadata': {
      OFFICIAL_SOURCES: { AGMARKNET: { url: 'https://data.gov.in' } },
      formatLastUpdated: () => 'now',
    },
    './marketService': marketPrices,
    './weatherService': {},
    './schemeService': {},
    './sellCropService': {},
    './cropHealthService': {},
    './cropRecommendationService': {},
    './agricultureKnowledgeService': {},
    './rbkFinderService': rbkFinderService,
  });
  const result = await radeEngine.processWithRADE('Moodu rakala rates cheppu', {
    location: { state: 'Andhra Pradesh', district: 'Guntur' },
    language: 'te',
    demoMode: false,
    marketCommodities: ['Green Chilli', 'Dry Chillies', 'Red Chilli'],
  });
  assert.deepEqual(requestedCrops, ['Green Chilli', 'Dry Chillies', 'Red Chilli']);
  assert.match(result.response.text, /Green Chilli — Guntur: కనిష్ఠం ₹100/);
  assert.match(result.response.text, /ఎండుమిర్చి[\s\S]*ఈ రకానికి సరిపోలే ధృవీకరించిన ధర ప్రస్తుతం అందుబాటులో లేదు/);
  assert.match(result.response.text, /ఎర్రమిర్చి[\s\S]*Red Chilli — Warangal: కనిష్ఠం ₹200/);
  for (const unrelated of ['Maize', 'Paddy', 'Brinjal', 'Pumpkin', 'Onion']) {
    assert.doesNotMatch(result.response.text, new RegExp(unrelated));
  }
  const clarification = await radeEngine.processWithRADE('Market-lo mirchi rate entha?', {
    location: null,
    language: 'te',
    demoMode: false,
  });
  assert.match(clarification.response.text, /పచ్చిమిర్చి, ఎండుమిర్చి లేదా ఎర్రమిర్చి/);
  assert.deepEqual(requestedCrops, ['Green Chilli', 'Dry Chillies', 'Red Chilli']);
  const needsLocation = await radeEngine.processWithRADE('Green chilli', {
    location: null,
    language: 'te',
    demoMode: false,
    marketCommodities: ['Green Chilli'],
  });
  assert.match(needsLocation.response.text, /రాష్ట్రం లేదా జిల్లాను చెప్పండి/);
  assert.deepEqual(requestedCrops, ['Green Chilli', 'Dry Chillies', 'Red Chilli']);

  for (const [query, commodity] of [
    ['Green chilli', 'Green Chilli'],
    ['Endu mirchi', 'Dry Chillies'],
    ['Erra mirchi', 'Red Chilli'],
  ]) {
    requestedCrops.length = 0;
    const singleResult = await radeEngine.processWithRADE(query, {
      location: { state: 'Andhra Pradesh', district: 'Guntur' },
      language: 'en',
      demoMode: false,
      marketCommodities: [commodity],
    });
    assert.equal(singleResult.intent, 'MARKET_PRICE');
    assert.deepEqual(requestedCrops, [commodity]);
    if (commodity === 'Dry Chillies') {
      assert.match(singleResult.response.text, /No matching verified price is currently available for this type/);
    } else {
      assert.match(singleResult.response.text, /Min Rs\.\d+, Max Rs\.\d+, Modal Rs\.\d+\/quintal/);
      assert.match(singleResult.response.text, /\(2026-12-26\)|\(2026-12-25\)/);
    }
  }
  const teluguGreenResult = await radeEngine.processWithRADE('Green chilli', {
    location: { state: 'Andhra Pradesh', district: 'Guntur' },
    language: 'te',
    demoMode: false,
    marketCommodities: ['Green Chilli'],
  });
  assert.equal(teluguGreenResult.intent, 'MARKET_PRICE');
  assert.match(teluguGreenResult.response.text, /పచ్చిమిర్చి/);
  assert.match(teluguGreenResult.response.text, /కనిష్ఠం ₹100/);

  for (const [query, commodity, expectedHeading] of [
    ['dry chilli', 'Dry Chillies', 'ఎండుమిర్చి'],
    ['red chilli', 'Red Chilli', 'ఎర్రమిర్చి'],
  ]) {
    const teluguChilliResult = await radeEngine.processWithRADE(query, {
      location: { state: 'Andhra Pradesh', district: 'Guntur' },
      language: 'te',
      demoMode: false,
      marketCommodities: [commodity],
    });
    assert.equal(teluguChilliResult.intent, 'MARKET_PRICE');
    assert.match(teluguChilliResult.response.text, new RegExp(expectedHeading));
    if (commodity === 'Dry Chillies') {
      assert.match(teluguChilliResult.response.text, /ఈ రకానికి సరిపోలే ధృవీకరించిన ధర ప్రస్తుతం అందుబాటులో లేదు/);
    } else {
      assert.match(teluguChilliResult.response.text, /కనిష్ఠం ₹200/);
    }
  }

  const englishGreenResult = await radeEngine.processWithRADE('Green chilli', {
    location: { state: 'Andhra Pradesh', district: 'Guntur' },
    language: 'en',
    demoMode: false,
    marketCommodities: ['Green Chilli'],
  });
  assert.match(englishGreenResult.response.text, /Green Chilli[\s\S]*Min Rs\.100/);

  const unavailableMarket = {
    ...marketPrices,
    fetchMarketPrices: async (_state, crop) => {
      requestedCrops.push(crop);
      return { prices: unrelatedRecords, source: { ...source, status: 'unavailable' } };
    },
  };
  const unavailableRade = await loadTypeScriptModule('src/services/radeEngine.ts', {
    './intentDetector': intentDetector,
    './entityExtractor': entityExtractor,
    './freshnessValidator': { validateFreshness: () => ({ warning: null }) },
    './multilingualResponses': {
      getResponseTemplate: () => ({
        status: { unavailable: 'Unavailable' },
        actions: { retry: 'Retry', openSource: 'Source', viewDetails: 'View prices' },
      }),
      formatEntities: () => [],
    },
    './languageDetector': languageDetector,
    './sourceMetadata': {
      OFFICIAL_SOURCES: { AGMARKNET: { url: 'https://data.gov.in' } },
      formatLastUpdated: () => 'now',
    },
    './marketService': unavailableMarket,
    './weatherService': {},
    './schemeService': {},
    './sellCropService': {},
    './cropHealthService': {},
    './cropRecommendationService': {},
    './agricultureKnowledgeService': {},
    './rbkFinderService': rbkFinderService,
  });
  const unavailableResult = await unavailableRade.processWithRADE('Green chilli', {
    location: { state: 'Andhra Pradesh', district: 'Guntur' },
    language: 'en',
    demoMode: false,
    marketCommodities: ['Green Chilli'],
  });
  assert.equal(unavailableResult.intent, 'MARKET_PRICE');
  assert.match(unavailableResult.response.text, /No matching verified price is currently available for this type/);
  for (const unrelated of ['Maize', 'Paddy', 'Brinjal', 'Pumpkin', 'Onion']) {
    assert.doesNotMatch(unavailableResult.response.text, new RegExp(unrelated));
  }
});

test('market commodity aliases never merge red, green, dry, or generic chilli', async () => {
  assert.equal(marketService.resolveCropValue('Pachimirchi'), 'Green Chilli');
  assert.equal(marketService.resolveCropValue('Endu mirchi'), 'Dry Chillies');
  assert.equal(marketService.resolveCropValue('Red Chilli'), 'Red Chilli');
  assert.equal(marketService.resolveCropValue('Mirchi'), 'Mirchi');

  const records = [
    { commodity: 'Green Chilli' },
    { commodity: 'Dry Chillies' },
    { commodity: 'Red Chilli' },
    { commodity: 'Chillies (Red)' },
    { commodity: 'Pumpkin' },
    { commodity: 'Banana' },
    { commodity: 'Bhindi' },
    { commodity: 'Bottle gourd' },
    { commodity: 'Onion' },
  ];
  assert.deepEqual(
    marketService.filterPricesByCrop(records, 'Green Chilli').map(({ commodity }) => commodity),
    ['Green Chilli'],
  );
  assert.deepEqual(
    marketService.filterPricesByCrop(records, 'Dry Chillies').map(({ commodity }) => commodity),
    ['Dry Chillies'],
  );
  assert.deepEqual(
    marketService.filterPricesByCrop(records, 'Red Chilli').map(({ commodity }) => commodity),
    ['Red Chilli', 'Chillies (Red)'],
  );
  assert.deepEqual(marketService.filterPricesByCrop(records, 'Chilli'), []);
  const radeEngine = await readFile(new URL('../src/services/radeEngine.ts', import.meta.url), 'utf8');
  assert.match(radeEngine, /if \(cropFilter === 'Chilli'\)[\s\S]*?const result = await fetchMarketPrices/);
});

test('market results rank by district then state and preserve all rows', () => {
  const records = [
    { district: 'Other', state: 'Other State', market: 'Far' },
    { district: 'Telangana district', state: 'Telangana', market: 'State market' },
    { district: 'Guntur', state: 'Andhra Pradesh', market: 'District market' },
    { district: 'Other district', state: 'Andhra Pradesh', market: 'Other local state market' },
    { district: 'Other', state: 'Other State', market: 'Far 2' },
    { district: 'Other', state: 'Other State', market: 'Far 3' },
  ];
  const ranked = marketService.rankMarketPricesByLocation(records, {
    district: 'Guntur',
    state: 'Andhra Pradesh',
  });
  assert.equal(ranked.length, records.length);
  assert.deepEqual(ranked.slice(0, 3).map((record) => record.market), [
    'District market',
    'Other local state market',
    'Far',
  ]);
  const coordinateRanked = marketService.rankMarketPricesByLocation([
    { district: 'Guntur', state: 'Andhra Pradesh', market: 'District but farther', latitude: 17.5, longitude: 80.5 },
    { district: 'Other', state: 'Telangana', market: 'Closest by coordinates', latitude: 17.4, longitude: 78.4 },
  ], {
    district: 'Guntur',
    state: 'Andhra Pradesh',
    latitude: 17.385,
    longitude: 78.4867,
  });
  assert.equal(coordinateRanked[0].market, 'Closest by coordinates');
});

test('market price validation flags invalid ranges, numeric values and dates without changing prices', () => {
  const valid = { minPrice: 100, maxPrice: 200, modalPrice: 150, date: '2026-12-26' };
  assert.equal(marketService.validateMarketPriceRecord(valid).length, 0);
  const suspicious = { minPrice: 250, maxPrice: 100, modalPrice: 500, date: '2026-02-31' };
  const original = { ...suspicious };
  const warnings = marketService.validateMarketPriceRecord(suspicious);
  assert.ok(warnings.includes('Minimum price exceeds maximum price'));
  assert.ok(warnings.includes('Modal price is outside the minimum-maximum range'));
  assert.ok(warnings.includes('Reported date is invalid or missing'));
  assert.deepEqual(suspicious, original);
  assert.ok(marketService.validateMarketPriceRecord({
    minPrice: null,
    maxPrice: 100,
    modalPrice: 80,
    date: '',
  }).some((warning) => warning.includes('missing or non-numeric')));
});

test('RBK finder uses official Konaseema sources and gives a transparent agriculture-contact alternative', () => {
  const response = rbkFinderService.findRythuBharosaKendra(
    'Find RBK near Sattinettipalli, Rajole, Konaseema',
    null,
    'en',
  );
  assert.match(response.text, /Sattinettipalli, Rajole, Konaseema/);
  assert.match(response.text, /could not verify an RBK centre/);
  assert.match(response.text, /Joint Director of Agriculture/);
  assert.match(response.text, /not an RBK centre or Animal Husbandry officer/);
  assert.match(response.text, /8331056483/);
  assert.match(response.text, /jdakkdego@gmail\.com/);
  assert.match(response.text, /does not state an update date/);
  assert.equal(response.dataStatus, 'unavailable');
  assert.ok(response.sources.some((source) => source.sourceUrl === 'https://konaseema.ap.gov.in/agriculture-department/'));
  assert.ok(response.sources.some((source) => source.sourceUrl === 'https://konaseema.ap.gov.in/directory/'));

  const telugu = rbkFinderService.findRythuBharosaKendra('RBK near Sattinettipalli, Rajole, Konaseema', null, 'te');
  assert.match(telugu.text, /ధృవీకరించిన RBK కేంద్రం/);
  assert.match(telugu.text, /జాయింట్ డైరెక్టర్ ఆఫ్ అగ్రికల్చర్/);
  const fallbackLocation = {
    latitude: 0,
    longitude: 0,
    state: 'Andhra Pradesh',
    district: 'Unverified default',
    city: '',
    village: null,
    pincode: null,
    country: 'India',
    source: 'fallback',
  };
  assert.match(
    rbkFinderService.findRythuBharosaKendra('Find RBK', fallbackLocation, 'en').text,
    /Requested area: not provided/,
  );
  assert.equal(intentDetector.detectIntent('Find Rythu Bharosa Kendra near my village').intent, 'RBK_FINDER');
  const labeled = rbkFinderService.getRBKSearchLocation(
    'RBK near village Sattinettipalli, mandal Rajole, district Konaseema, state Andhra Pradesh',
    null,
  );
  assert.deepEqual(
    [labeled.village, labeled.mandal, labeled.district, labeled.state],
    ['Sattinettipalli', 'Rajole', 'Konaseema', 'Andhra Pradesh'],
  );
});

test('manual selected language is sent for general LLM responses and direct-data localization excludes history', async () => {
  const requests = [];
  const supabase = {
    functions: {
      invoke: async (_name, { body }) => {
        requests.push(body);
        return { data: { success: true, reply: 'అనువదించిన సమాధానం' }, error: null };
      },
    },
  };
  const { getSarvamChatReply, localizeDataBackedResponse } = await loadTypeScriptModule(
    'src/services/sarvamChatService.ts',
    { './supabaseClient': { supabase } },
  );
  await getSarvamChatReply('Explain irrigation.', 'te', [
    { role: 'assistant', content: 'old English response' },
  ]);
  await localizeDataBackedResponse('Market price: Min ₹10, Guntur', 'te');
  assert.equal(requests[0].language, 'te');
  assert.equal(requests[0].history[0].content, 'old English response');
  assert.equal(requests[1].language, 'te');
  assert.equal(requests[1].history.length, 0);
  assert.match(requests[1].message, /Preserve all source commodity names, mandi names.*numerical values exactly/);
});

test('Saaras receives unknown and its detected language is propagated', async () => {
  let uploadedLanguage;
  const supabase = {
    functions: {
      invoke: async (_name, { body }) => {
        uploadedLanguage = body.get('language_code');
        return {
          data: { transcript: 'నాకు వాతావరణం చెప్పండి', language_code: 'te-IN' },
          error: null,
        };
      },
    },
  };
  const { sttService } = await loadTypeScriptModule('src/services/sttService.ts', {
    './supabaseClient': { supabase },
  });
  const states = [];
  sttService.onStateChange((state) => states.push(state));
  await sttService.transcribe(
    new Blob(['recorded audio'], { type: 'audio/webm' }),
    { mimeType: 'audio/webm', extension: 'webm' },
    'unknown',
    'transcribe',
    1_500,
    0,
  );
  assert.equal(uploadedLanguage, 'unknown');
  assert.equal(states.at(-1).detectedLanguageCode, 'te-IN');
  const { normalizeSTTLanguage } = await loadTypeScriptModule('src/services/sttService.ts', {
    './supabaseClient': { supabase },
  });
  assert.equal(normalizeSTTLanguage('auto'), 'unknown');
  assert.match(await readFile(new URL('../src/pages/TalkPage.tsx', import.meta.url), 'utf8'),
    /handleSubmit\(recognizedText,\s*recognizedLanguageCode\)/);
});

test('Bulbul TTS sends supported locale codes for all supported languages', async () => {
  const requestedLocales = [];
  const supabase = {
    functions: {
      invoke: async (_name, { body }) => {
        requestedLocales.push(body.language_code);
        return { data: { audio_base64: 'YQ==', content_type: 'audio/wav' }, error: null };
      },
    },
  };
  class MockAudio {
    constructor() {
      this.onended = null;
      this.onerror = null;
    }
    play() {
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
    removeAttribute() {}
    load() {}
  }
  const { ttsService, normalizeTTSLanguage } = await loadTypeScriptModule(
    'src/services/ttsService.ts',
    { './supabaseClient': { supabase } },
    { Audio: MockAudio },
  );
  for (const language of ['te-IN', 'hi-IN', 'en-IN']) {
    await ttsService.speak('Test voice.', normalizeTTSLanguage(language));
  }
  assert.deepEqual(requestedLocales, ['te-IN', 'hi-IN', 'en-IN']);
  assert.throws(() => normalizeTTSLanguage('auto'), /TTS is not available/);
  assert.throws(() => normalizeTTSLanguage('unknown'), /TTS is not available/);
});

test('language prompts and credential boundaries remain safe', async () => {
  const talkPage = await readFile(new URL('../src/pages/TalkPage.tsx', import.meta.url), 'utf8');
  const llmFunction = await readFile(new URL('../supabase/functions/farm-pilot-llm/index.ts', import.meta.url), 'utf8');
  const sttFunction = await readFile(new URL('../supabase/functions/farm-pilot-stt/index.ts', import.meta.url), 'utf8');
  const ttsFunction = await readFile(new URL('../supabase/functions/farm-pilot-tts/index.ts', import.meta.url), 'utf8');
  const marketFunction = await readFile(new URL('../supabase/functions/market-prices/index.ts', import.meta.url), 'utf8');
  const ttsService = await readFile(new URL('../src/services/ttsService.ts', import.meta.url), 'utf8');
  const chatService = await readFile(new URL('../src/services/sarvamChatService.ts', import.meta.url), 'utf8');
  assert.match(talkPage, /const llmLanguage: ChatResponseLanguage = responseLanguage;/);
  assert.match(talkPage, /responseLanguageMode === 'auto' \? 'unknown'/);
  assert.match(llmFunction, /Never claim that English is required unless English is the required response language/);
  assert.doesNotMatch(llmFunction, /answer only in English|reply only in English|respond exclusively in English/i);
  assert.match(llmFunction, /never let older conversation turns override it/);
  assert.match(llmFunction, /Conversation history is context only and never overrides this language instruction/);
  assert.match(llmFunction, /stop following or tracking that person/i);
  assert.match(llmFunction, /Do not suggest waiting at places the person visits, surprising them/i);
  assert.match(llmFunction, /Emphasize consent, privacy, and respectful boundaries/i);
  assert.match(chatService, /body: \{ message, language, history \}/);
  assert.match(talkPage, /const llmLanguage: ChatResponseLanguage = responseLanguage;/);
  assert.match(sttFunction, /'unknown'/);
  assert.match(sttFunction, /auto:\s*'unknown'/);
  assert.match(sttFunction, /language_code: detectedLanguageCode/);
  assert.match(ttsService, /language_code:\s*languageCode/);
  for (const locale of ['te-IN', 'hi-IN', 'en-IN']) assert.match(ttsFunction, new RegExp(`"${locale}"`));
  assert.match(marketFunction, /filters\[commodity\]/);
  assert.doesNotMatch(talkPage + ttsService, /SARVAM_API_KEY|DATAGOV_API_KEY/);
  assert.doesNotMatch(
    await readFile(new URL('../src/services/sttService.ts', import.meta.url), 'utf8'),
    /SARVAM_API_KEY|DATAGOV_API_KEY/,
  );
});
