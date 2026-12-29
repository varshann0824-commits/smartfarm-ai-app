import type { AIResponse, LocationInfo } from '@/types';
import { detectIntent, isCropDiseaseDiagnosticRequest, type Intent, type IntentResult } from './intentDetector';
import { extractEntities, type ExtractedEntities } from './entityExtractor';
import { validateFreshness, type FreshnessResult } from './freshnessValidator';
import { getResponseTemplate, getYellowingLeavesCopy, formatEntities, type LanguageCode } from './multilingualResponses';
import { detectLanguage } from './languageDetector';
import { OFFICIAL_SOURCES, formatLastUpdated } from './sourceMetadata';
import { fetchMarketPrices, filterPricesByCrop, rankMarketPricesByLocation } from './marketService';
import { fetchWeather } from './weatherService';
import { getKnownSchemes } from './schemeService';
import { getSellCropRoutes } from './sellCropService';
import { analyzeCropHealth } from './cropHealthService';
import { getCropRecommendations } from './cropRecommendationService';
import { getAgricultureKnowledge } from './agricultureKnowledgeService';
import { findRythuBharosaKendra } from './rbkFinderService';

export interface RADEContext {
  location: LocationInfo | null;
  language: string;
  demoMode: boolean;
  marketCommodities?: readonly string[];
}

export interface RADEResult {
  response: AIResponse;
  intent: Intent;
  intentResult: IntentResult;
  entities: ExtractedEntities;
  freshness: FreshnessResult | null;
  detectedLanguage: string;
  processingSteps: string[];
}

type ResponseTpl = ReturnType<typeof getResponseTemplate>;

function formatMarketPriceLine(
  price: {
    commodity: string;
    market: string;
    minPrice: number | null;
    maxPrice: number | null;
    modalPrice: number | null;
    priceUnit?: string;
    date: string;
    validationWarnings?: string[];
  },
  lang: LanguageCode,
): string {
  const warning = price.validationWarnings?.length
    ? lang === 'te'
      ? ' ⚠️ అధికారిక మూలంతో ధృవీకరించండి.'
      : lang === 'hi'
        ? ' ⚠️ आधिकारिक स्रोत से सत्यापित करें।'
        : ' ⚠️ Verify this record against the official source.'
    : '';
  if (lang === 'te') {
    return `${price.commodity} — ${price.market}: కనిష్ఠం ₹${price.minPrice ?? '—'}, గరిష్ఠం ₹${price.maxPrice ?? '—'}, మోడల్ ₹${price.modalPrice ?? '—'}/క్వింటాల్ (${price.date})${warning}`;
  }
  if (lang === 'hi') {
    return `${price.commodity} — ${price.market}: न्यूनतम ₹${price.minPrice ?? '—'}, अधिकतम ₹${price.maxPrice ?? '—'}, मॉडल ₹${price.modalPrice ?? '—'}/क्विंटल (${price.date})${warning}`;
  }
  return `${price.commodity} — ${price.market}: Min Rs.${price.minPrice ?? '—'}, Max Rs.${price.maxPrice ?? '—'}, Modal Rs.${price.modalPrice ?? '—'}/${price.priceUnit ?? 'quintal'} (${price.date})${warning}`;
}

async function routeMarketPrice(
  _q: string, entities: ExtractedEntities, ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  const marketLocation = ctx.location && (ctx.location.district || ctx.location.state)
    ? ctx.location
    : null;
  const askForMarketLocation = (): AIResponse => ({
    text: lang === 'te'
      ? 'మీకు సమీపంలోని మార్కెట్ ధరల కోసం మీ రాష్ట్రం లేదా జిల్లాను చెప్పండి.'
      : lang === 'hi'
        ? 'नज़दीकी मंडी भाव के लिए अपना राज्य या ज़िला बताएं।'
        : 'Please tell me your state or district so I can find nearby market prices.',
    confidence: null,
    dataStatus: 'ai',
    sources: [],
    actions: [],
  });
  const locationOptions = {
    district: marketLocation?.district || undefined,
  };
  if (ctx.marketCommodities?.length) {
    if (!marketLocation) return askForMarketLocation();
    const groups = await Promise.all(ctx.marketCommodities.map(async (commodity) => {
      const result = await fetchMarketPrices(marketLocation.state || undefined, commodity, undefined, locationOptions);
      const prices = result.source.status === 'unavailable'
        ? []
        : rankMarketPricesByLocation(
          filterPricesByCrop(result.prices, commodity),
          marketLocation,
        ).slice(0, ctx.marketCommodities?.length === 1 ? 5 : 1);
      return {
        commodity,
        prices,
        source: result.source,
      };
    }));
    const hasPrices = groups.some((group) => group.prices.length > 0);
    const lines = groups.map(({ commodity, prices }) => {
      const heading = lang === 'te'
        ? `\n${commodity === 'Green Chilli' ? 'పచ్చిమిర్చి' : commodity === 'Dry Chillies' ? 'ఎండుమిర్చి' : 'ఎర్రమిర్చి'}`
        : lang === 'hi'
          ? `\n${commodity === 'Green Chilli' ? 'हरी मिर्च' : commodity === 'Dry Chillies' ? 'सूखी मिर्च' : 'लाल मिर्च'}`
          : `\n${commodity}`;
      const details = prices.length > 0
        ? prices.map((price) => formatMarketPriceLine(price, lang)).join('\n')
        : lang === 'te'
          ? 'ఈ రకానికి సరిపోలే ధృవీకరించిన ధర ప్రస్తుతం అందుబాటులో లేదు.'
          : lang === 'hi'
            ? 'इस प्रकार का कोई मेल खाता सत्यापित भाव अभी उपलब्ध नहीं है।'
            : 'No matching verified price is currently available for this type.';
      return `${heading}\n${details}`;
    }).join('\n');
    return {
      text: `${lines}\n\n${groups[0]?.source.sourceName ?? OFFICIAL_SOURCES.AGMARKNET.name}`,
      confidence: hasPrices ? 'High' : null,
      dataStatus: hasPrices ? 'live' : 'unavailable',
      sources: groups.map((group) => group.source),
      actions: [{ label: tpl.actions.viewDetails, link: '/market' }],
    };
  }

  const cropFilter = entities.crop;
  if (!cropFilter) {
    return {
      text: lang === 'te'
        ? 'ఏ పంట ధర కావాలి? దయచేసి పంట పేరు చెప్పండి.'
        : lang === 'hi'
          ? 'किस फसल का भाव चाहिए? कृपया फसल का नाम बताएं।'
          : 'Which crop would you like today’s market price for?',
      confidence: null,
      dataStatus: 'ai',
      sources: [],
      actions: [],
    };
  }
  if (cropFilter === 'Chilli') {
    const clarification = lang === 'te'
      ? 'మీరు పచ్చిమిర్చి, ఎండుమిర్చి లేదా ఎర్రమిర్చి ధర అడుగుతున్నారా? దయచేసి ఏ రకం చెప్పండి.'
      : lang === 'hi'
        ? 'क्या आप हरी मिर्च, सूखी मिर्च या लाल मिर्च का भाव पूछ रहे हैं? कृपया प्रकार बताएं।'
        : 'Do you mean fresh green chilli, dry chilli, or red chilli? Please specify the commodity.';
    return {
      text: clarification,
      confidence: null,
      dataStatus: 'ai',
      sources: [],
      actions: [],
    };
  }
  if (!marketLocation) return askForMarketLocation();
  const result = await fetchMarketPrices(
    marketLocation.state || undefined,
    cropFilter || undefined,
    undefined,
    locationOptions,
  );
  if (result.source.status === 'unavailable') {
    return {
      text: tpl.status.unavailable + ' — ' + (lang === 'te' ? 'మార్కెట్ ధరలు ప్రస్తుతం అందుబాటులో లేవు.' : lang === 'hi' ? 'बाजार भाव अभी उपलब्ध नहीं हैं।' : 'Live market data is temporarily unavailable.'),
      confidence: null, dataStatus: 'unavailable', sources: [result.source],
      actions: [{ label: tpl.actions.retry, action: 'retry' }, { label: tpl.actions.openSource, link: OFFICIAL_SOURCES.AGMARKNET.url }],
    };
  }
  const matchingPrices = cropFilter
    ? filterPricesByCrop(result.prices, cropFilter)
    : result.prices;
  if (cropFilter && matchingPrices.length === 0) {
    const cropLabel = cropFilter;
    const unavailableMessage = lang === 'te'
      ? `${cropLabel} కోసం ప్రస్తుతం సరిపోలే ధృవీకరించిన మార్కెట్ ధర అందుబాటులో లేదు.`
      : lang === 'hi'
        ? `${cropLabel} के लिए अभी कोई मेल खाता सत्यापित बाजार भाव उपलब्ध नहीं है।`
        : `No matching verified market price is currently available for ${cropLabel}.`;
    return {
      text: unavailableMessage,
      confidence: null,
      dataStatus: 'unavailable',
      sources: [result.source],
      actions: [{ label: tpl.actions.retry, action: 'retry' }, { label: tpl.actions.openSource, link: OFFICIAL_SOURCES.AGMARKNET.url }],
    };
  }
  const prices = rankMarketPricesByLocation(matchingPrices, marketLocation).slice(0, 5);
  const cropLabel = cropFilter || (lang === 'te' ? 'మీ పంట' : lang === 'hi' ? 'आपकी फसल' : 'your crop');
  const priceLines = prices.map((price) => formatMarketPriceLine(price, lang)).join('\n');
  const header = lang === 'te' ? `ధరలు (${cropLabel}):` : lang === 'hi' ? `भाव (${cropLabel}):` : `Prices for ${cropLabel}:`;
  return {
    text: `${header}\n\n${priceLines}\n\nSource: ${result.source.sourceName}`,
    confidence: 'High', dataStatus: 'live', sources: [result.source],
    actions: [{ label: tpl.actions.viewDetails, link: '/market' }],
  };
}

async function routeWeather(
  _q: string, _e: ExtractedEntities, ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  if (!ctx.location?.latitude || !ctx.location?.longitude) {
    return {
      text: lang === 'te' ? 'వాతావరణం కోసం మీ స్థానం అవసరం. సెట్టింగ్‌లలో స్థానాన్ని అనుమతించండి.' : lang === 'hi' ? 'मौसम के लिए स्थान चाहिए। सेटिंग्स में अनुमति दें।' : 'I need your location for weather. Please allow location access in Settings.',
      confidence: null, dataStatus: 'unavailable', sources: [],
      actions: [{ label: tpl.actions.viewDetails, link: '/settings' }],
    };
  }
  const result = await fetchWeather(ctx.location.latitude, ctx.location.longitude);
  if (!result.current) {
    return {
      text: tpl.status.unavailable + ' — ' + (lang === 'te' ? 'వాతావరణ సమాచారం లేదు.' : lang === 'hi' ? 'मौसम जानकारी अनुपलब्ध।' : 'Weather data unavailable.'),
      confidence: null, dataStatus: 'unavailable', sources: [result.source],
      actions: [{ label: tpl.actions.retry, action: 'retry' }, { label: tpl.actions.openSource, link: OFFICIAL_SOURCES.IMD.url }],
    };
  }
  const c = result.current;
  const advisory = (c.rainProbability ?? 0) >= 70
    ? (lang === 'te' ? '\n⚠️ భారీ వర్షం అవకాశం. స్ప్రే ఆలస్యం చేయండి.' : lang === 'hi' ? '\n⚠️ भारी बारिश संभावना। स्प्रे टालें।' : '\n⚠️ Heavy rain likely. Consider delaying spraying.')
    : '';
  const text = lang === 'te'
    ? `వాతావరణం:\nఉష్ణోగ్రత: ${c.temperature}°C\nతేమ: ${c.humidity}%\nపరిస్థితి: ${c.condition}\nగాలి: ${c.windSpeed} km/h${advisory}`
    : lang === 'hi'
    ? `मौसम:\nतापमान: ${c.temperature}°C\nनमी: ${c.humidity}%\nस्थिति: ${c.condition}\nहवा: ${c.windSpeed} km/h${advisory}`
    : `Weather:\nTemperature: ${c.temperature}°C\nHumidity: ${c.humidity}%\nCondition: ${c.condition}\nWind: ${c.windSpeed} km/h${advisory}`;
  return { text, confidence: 'High', dataStatus: 'live', sources: [result.source], actions: [{ label: tpl.actions.viewDetails, link: '/weather' }] };
}

async function routeCropDisease(
  query: string, entities: ExtractedEntities, _ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  if (!isCropDiseaseDiagnosticRequest(query)) {
    return {
      text: lang === 'te'
        ? 'దయచేసి పంట పేరు మరియు కనిపిస్తున్న లక్షణాలను చెప్పండి; అప్పుడు పంట ఆరోగ్య విశ్లేషణకు సహాయం చేయగలను.'
        : lang === 'hi'
          ? 'कृपया फसल का नाम और दिखाई देने वाले लक्षण बताएं, ताकि मैं फसल स्वास्थ्य विश्लेषण में मदद कर सकूँ।'
          : 'Please share the crop name and visible symptoms, or open Crop Health to provide an image for diagnosis.',
      confidence: null,
      dataStatus: 'unavailable',
      sources: [],
      actions: [{ label: tpl.actions.viewDetails, link: '/crop-health' }],
    };
  }

  const analysis = analyzeCropHealth(entities.crop || '', query, '', '', '', '', '');
  const health = analysis.result;
  if (!health) {
    return {
      text: lang === 'te' ? 'పంట ఆరోగ్య విశ్లేషణ కోసం దయచేసి పంట పేరు మరియు లక్షణాలను ఇవ్వండి.' : lang === 'hi' ? 'फसल स्वास्थ्य विश्लेषण के लिए फसल का नाम और लक्षण बताएं।' : 'Please provide crop name and symptoms for health analysis.',
      confidence: null, dataStatus: 'unavailable', sources: [],
      actions: [{ label: tpl.actions.viewDetails, link: '/crop-health' }],
    };
  }
  const isInconclusiveYellowing = entities.symptom === 'Yellowing leaves'
    && health.confidence === 'Low'
    && health.possibleProblem === 'Unable to determine the specific issue from the information provided';
  const yellowingCopy = isInconclusiveYellowing ? getYellowingLeavesCopy(lang) : null;
  const reportedSymptom = (yellowingCopy?.symptom ?? entities.symptom) || health.visibleSymptoms.join(', ') || (lang === 'te'
    ? 'మీరు వివరించిన లక్షణాలు'
    : lang === 'hi'
      ? 'आपके बताए लक्षण'
      : 'Symptoms as described');
  const assessment = yellowingCopy?.assessment ?? health.possibleProblem;
  const possibleCauses = yellowingCopy?.possibleCauses ?? health.possibleCauses.join(', ');
  const inspectionSteps = yellowingCopy?.inspectionSteps ?? health.whatToDoNow;
  const lines = [
    lang === 'te' ? `మీరు తెలిపిన లక్షణం: ${reportedSymptom}` : lang === 'hi' ? `आपके द्वारा बताया गया लक्षण: ${reportedSymptom}` : `Reported symptom: ${reportedSymptom}`,
    lang === 'te'
      ? `AI ప్రాథమిక అంచనా (నిర్ధారణ కాదు): ${assessment}`
      : lang === 'hi'
        ? `AI की प्रारंभिक राय (निदान नहीं): ${assessment}`
        : `AI-assisted preliminary assessment (not a diagnosis): ${assessment}`,
    lang === 'te' ? `సాధ్యమైన కారణాలు: ${possibleCauses}` : lang === 'hi' ? `संभावित कारण: ${possibleCauses}` : `Possible causes: ${possibleCauses}`,
    lang === 'te' ? 'తనిఖీ చేయాల్సినవి / ఇప్పుడే చేయగలిగినవి:' : lang === 'hi' ? 'क्या जांचें / अभी क्या करें:' : 'What to inspect / do first:',
    ...inspectionSteps.map((s, i) => `${i + 1}. ${s}`),
    '',
    tpl.disclaimer.notDiagnosis,
  ];
  if (health.confidence === 'Low') lines.push(tpl.disclaimer.verifyWithOfficer);
  return {
    text: lines.join('\n'),
    confidence: health.confidence,
    dataStatus: health.confidence === 'Low' ? 'low' : 'ai',
    sources: [{
      sourceName: OFFICIAL_SOURCES.ICAR.name, sourceUrl: OFFICIAL_SOURCES.ICAR.url,
      sourceType: 'AI', isLive: false, isVerified: false,
      lastUpdated: formatLastUpdated(new Date()), status: 'available',
    }],
    actions: [{ label: tpl.actions.viewDetails, link: '/crop-health' }, { label: tpl.actions.contactSupport, link: '/support' }],
  };
}

async function routeGovernmentScheme(
  _q: string, _e: ExtractedEntities, _ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  const schemes = getKnownSchemes().slice(0, 3);
  const lines = schemes.map(s => `${s.name}\n  ${s.benefits}\n  ${lang === 'te' ? 'అర్హత: ' : lang === 'hi' ? 'पात्रता: ' : 'Eligibility: '}${s.eligibility}`).join('\n\n');
  return {
    text: (lang === 'te' ? 'ప్రభుత్వ పథకాలు:\n\n' : lang === 'hi' ? 'सरकारी योजनाएं:\n\n' : 'Government schemes:\n\n') + lines,
    confidence: 'High', dataStatus: 'verified',
    sources: [{ sourceName: OFFICIAL_SOURCES.MYSCHEME.name, sourceUrl: OFFICIAL_SOURCES.MYSCHEME.url, sourceType: 'OFFICIAL', isLive: false, isVerified: true, lastUpdated: formatLastUpdated(new Date()), status: 'available' }],
    actions: [{ label: tpl.actions.viewDetails, link: '/schemes' }],
  };
}

async function routeCropBuyer(
  _q: string, _e: ExtractedEntities, _ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  const routes = getSellCropRoutes();
  const lines = routes.map((r, i) => `${i + 1}. ${r.title}: ${r.description}`).join('\n');
  return {
    text: (lang === 'te' ? 'పంటను అమ్మడానికి మార్గాలు:\n\n' : lang === 'hi' ? 'फसल बेचने के तरीके:\n\n' : 'Ways to sell your crop:\n\n') + lines,
    confidence: 'High', dataStatus: 'verified',
    sources: [{ sourceName: OFFICIAL_SOURCES.ENAM.name, sourceUrl: OFFICIAL_SOURCES.ENAM.url, sourceType: 'OFFICIAL', isLive: false, isVerified: true, lastUpdated: formatLastUpdated(new Date()), status: 'available' }],
    actions: [{ label: tpl.actions.viewDetails, link: '/sell-crop' }, { label: tpl.actions.openSource, link: OFFICIAL_SOURCES.ENAM.url }],
  };
}

async function routeCropProfit(
  _q: string, _e: ExtractedEntities, _ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  return {
    text: lang === 'te' ? 'లాభ అంచనా కోసం దయచేసి లాభ కాలిక్యులేటర్ పేజీని ఉపయోగించండి. మీ ఖర్చులు మరియు ఆదాయాన్ని ఇవ్వండి.' : lang === 'hi' ? 'लाभ अनुमान के लिए लाभ कैलकुलेटर पेज का उपयोग करें। अपना खर्च और आय दर्ज करें।' : 'Please use the Profit Calculator page to enter your costs and expected revenue for an estimate.',
    confidence: 'Medium', dataStatus: 'estimate', sources: [],
    actions: [{ label: tpl.actions.viewDetails, link: '/profit' }],
  };
}

async function routeCropRecommendation(
  _q: string, _e: ExtractedEntities, ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  const recs = getCropRecommendations({
    state: ctx.location?.state || '',
    district: ctx.location?.district || '',
    season: 'auto',
    waterAvailability: 'moderate',
    budget: 'medium',
    soilType: null,
    soilPh: null,
    cropPreference: _e.crop,
    previousCrop: null,
    hasSoilData: false,
  });
  const top3 = recs.recommendations.slice(0, 3);
  if (top3.length === 0) {
    return {
      text: lang === 'te' ? 'పంట సిఫారసు కోసం దయచేసి పంట సిఫారసు పేజీని ఉపయోగించండి.' : 'Please use the Crop Recommendation page for personalized suggestions.',
      confidence: 'Medium', dataStatus: 'ai', sources: [],
      actions: [{ label: tpl.actions.viewDetails, link: '/crop-recommendation' }],
    };
  }
  const lines = top3.map(r => `${r.crop} (${r.suitability}% ${lang === 'te' ? 'సరిపోతుంది' : 'suitable'}) — ${r.why}`).join('\n');
  return {
    text: (lang === 'te' ? 'సిఫారసు చేసిన పంటలు:\n\n' : lang === 'hi' ? 'अनुशंसित फसलें:\n\n' : 'Recommended crops:\n\n') + lines,
    confidence: 'Medium', dataStatus: 'ai', sources: [],
    actions: [{ label: tpl.actions.viewDetails, link: '/crop-recommendation' }],
  };
}

async function routeGeneral(
  query: string, entities: ExtractedEntities, _ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl,
): Promise<AIResponse> {
  const knowledge = getAgricultureKnowledge(entities.crop || '', query);
  const greeting = tpl.greeting;
  const capabilities = lang === 'te'
    ? 'నేను ఈ కింది వాటిలో సహాయం చేయగలను:\n- మార్కెట్ ధరలు\n- వాతావరణం\n- పంట వ్యాధులు\n- ప్రభుత్వ పథకాలు\n- పంట అమ్మకం\n- లాభ అంచనా\n- పంట సిఫారసు'
    : lang === 'hi'
    ? 'मैं इनमें मदद कर सकता हूं:\n- बाजार भाव\n- मौसम\n- फसल रोग\n- सरकारी योजनाएं\n- फसल बिक्री\n- लाभ अनुमान\n- फसल सुझाव'
    : 'I can help with:\n- Market prices\n- Weather\n- Crop diseases\n- Government schemes\n- Selling crops\n- Profit estimation\n- Crop recommendations';
  return {
    text: knowledge ? `${knowledge.title}\n${knowledge.description}\n\nSteps:\n${knowledge.managementSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : `${greeting}\n\n${capabilities}`,
    confidence: 'Medium', dataStatus: 'ai', sources: [],
    actions: [{ label: lang === 'te' ? 'ధరలు చూడండి' : 'Check Market Prices', link: '/market' }, { label: tpl.actions.viewDetails, link: '/talk' }],
  };
}

async function routeRBKFinder(
  query: string, _entities: ExtractedEntities, ctx: RADEContext,
): Promise<AIResponse> {
  return findRythuBharosaKendra(query, ctx.location, ctx.language);
}

const ROUTERS: Record<Intent, (q: string, e: ExtractedEntities, ctx: RADEContext, lang: LanguageCode, tpl: ResponseTpl) => Promise<AIResponse>> = {
  MARKET_PRICE: routeMarketPrice,
  WEATHER: routeWeather,
  CROP_DISEASE: routeCropDisease,
  PEST_PROBLEM: routeCropDisease,
  SOIL_ANALYSIS: routeCropRecommendation,
  CROP_RECOMMENDATION: routeCropRecommendation,
  FERTILIZER_INFORMATION: routeGeneral,
  IRRIGATION: routeGeneral,
  GOVERNMENT_SCHEME: routeGovernmentScheme,
  CROP_PROFIT: routeCropProfit,
  CROP_RISK: routeCropProfit,
  CROP_BUYER: routeCropBuyer,
  RBK_FINDER: routeRBKFinder,
  GENERAL_AGRICULTURE: routeGeneral,
};

export async function processWithRADE(query: string, context: RADEContext): Promise<RADEResult> {
  const processingSteps: string[] = [];
  const detectedLanguage = detectLanguage(query);
  const supportedLanguages: LanguageCode[] = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'mr'];
  const lang = supportedLanguages.find((supportedLanguage) => supportedLanguage === context.language)
    ?? detectedLanguage as LanguageCode;
  const tpl = getResponseTemplate(lang);

  processingSteps.push(`Language: ${lang}`);

  const detectedIntent = detectIntent(query);
  const intentResult: IntentResult = context.marketCommodities?.length
    ? { ...detectedIntent, intent: 'MARKET_PRICE' }
    : detectedIntent;
  processingSteps.push(`Intent: ${intentResult.intent}`);

  const entities = extractEntities(query);
  const entityChips = formatEntities(lang, entities);
  processingSteps.push(`Entities: ${entityChips.join(', ') || 'none'}`);

  const router = ROUTERS[intentResult.intent] || routeGeneral;
  let response: AIResponse;
  try {
    response = await router(query, entities, context, lang, tpl);
  } catch (error) {
    console.error('[smartfarm] RADE route failed:', error);
    response = {
      text: tpl.status.unavailable,
      confidence: null, dataStatus: 'unavailable', sources: [],
      actions: [{ label: tpl.actions.retry, action: 'retry' }],
    };
  }

  const freshness = response.sources.length > 0 && response.sources[0].lastUpdated
    ? validateFreshness(response.sources[0].lastUpdated) : null;

  if (freshness?.warning) {
    const localizedWarning = lang === 'te'
      ? freshness.level === 'STALE'
        ? 'ఈ సమాచారం పాతది కావచ్చు. అధికారిక మూలంలో తాజా వివరాలను ధృవీకరించండి.'
        : 'ఈ సమాచారం చివరిసారిగా ఎప్పుడు నవీకరించబడిందో నిర్ధారించలేకపోయాం.'
      : lang === 'hi'
        ? freshness.level === 'STALE'
          ? 'यह जानकारी पुरानी हो सकती है। आधिकारिक स्रोत पर नवीनतम विवरण सत्यापित करें।'
          : 'यह निर्धारित नहीं हो सका कि जानकारी आखिरी बार कब अपडेट हुई थी।'
        : freshness.warning;
    response.text += `\n\n⚠️ ${localizedWarning}`;
  }

  return { response, intent: intentResult.intent, intentResult, entities, freshness, detectedLanguage, processingSteps };
}
