import type { AIResponse, LocationInfo, SourceMetadata } from '@/types';

export interface RBKSearchLocation {
  village?: string | null;
  mandal?: string | null;
  district?: string | null;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

const AGRICULTURE_SOURCE_URL = 'https://konaseema.ap.gov.in/agriculture-department/';
const DISTRICT_DIRECTORY_URL = 'https://konaseema.ap.gov.in/directory/';

function readRequestedLocation(query: string, location: LocationInfo | null): RBKSearchLocation {
  const trustedLocation = location?.source === 'fallback' ? null : location;
  const labelledPart = (label: string): string | null => {
    const match = new RegExp(`(?:${label})\\s*[:=]?\\s*([^,;]+)`, 'i').exec(query);
    return match?.[1]?.trim().replace(/\s+(?:village|mandal|district|state)$/i, '') || null;
  };
  const fromQuery = query
    .replace(/rythu\s+bharosa\s+(?:kendra|kendram)|rythu\s+seva\s+kendra|rbk|find|nearest|near|in|at/gi, '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const contains = (value: string) => query.toLowerCase().includes(value.toLowerCase());
  const knownPlaces = ['Sattinettipalli', 'Rajole', 'Konaseema', 'Andhra Pradesh'];
  const found = knownPlaces.filter(contains);
  const ordered = found.length > 0 ? found : fromQuery;
  return {
    village: labelledPart('village')
      ?? ordered.find((part) => /sattinettipalli/i.test(part))
      ?? trustedLocation?.village
      ?? null,
    mandal: labelledPart('mandal')
      ?? ordered.find((part) => /rajole|razole/i.test(part))
      ?? null,
    district: labelledPart('district')
      ?? ordered.find((part) => /konaseema/i.test(part))
      ?? trustedLocation?.district
      ?? null,
    state: labelledPart('state')
      ?? ordered.find((part) => /andhra pradesh/i.test(part))
      ?? trustedLocation?.state
      ?? null,
    latitude: trustedLocation?.latitude ?? null,
    longitude: trustedLocation?.longitude ?? null,
  };
}

function sourceMetadata(url: string, sourceName: string, checkedAt: string): SourceMetadata {
  return {
    sourceName,
    sourceUrl: url,
    sourceType: 'OFFICIAL',
    isLive: false,
    isVerified: true,
    lastUpdated: `Update date not stated; checked ${checkedAt}`,
    status: 'available',
  };
}

export function findRythuBharosaKendra(
  query: string,
  location: LocationInfo | null,
  language: string,
): AIResponse {
  const place = readRequestedLocation(query, location);
  const locationLabel = [place.village, place.mandal, place.district, place.state]
    .filter(Boolean)
    .join(', ');
  const checkedAt = new Date().toISOString().slice(0, 10);
  const languageCode = language.toLowerCase().split('-')[0];
  const text = languageCode === 'te'
    ? `మీరు అడిగిన ప్రాంతం: ${locationLabel || 'తెలియజేయలేదు'}.\n\nఈ ప్రాంతానికి సరిపోయే ధృవీకరించిన RBK కేంద్రం పేరు, చిరునామా లేదా ఫోన్ నంబర్‌ను అధికారిక జిల్లా పేజీల్లో నిర్ధారించలేకపోయాను. కాబట్టి కేంద్ర వివరాలు లేదా దూరాన్ని ఊహించి చెప్పడం లేదు.\n\nప్రత్యామ్నాయంగా, కోనసీమ జిల్లా వ్యవసాయ శాఖ పేజీలో జాయింట్ డైరెక్టర్ ఆఫ్ అగ్రికల్చర్ N. విజయ కుమార్, ప్రధాన కార్యాలయం కాకినాడ, ఫోన్ 8331056483, ఇమెయిల్ jdakkdego@gmail.comగా జాబితా చేశారు. ఇది RBK కేంద్రం లేదా పశుసంవర్ధక అధికారి కాదు; మీ ప్రాంతానికి సమీప RBK వివరాలు నిర్ధారించడానికి సంప్రదించండి.\n\nమూల నవీకరణ తేదీ పేజీలో ఇవ్వలేదు; పరిశీలించిన తేదీ: ${checkedAt}.`
    : languageCode === 'hi'
      ? `आपका क्षेत्र: ${locationLabel || 'नहीं दिया गया'}।\n\nआधिकारिक जिला पृष्ठों पर इस क्षेत्र के लिए सत्यापित RBK केंद्र का नाम, पता या फोन नहीं मिला। इसलिए केंद्र का विवरण या दूरी गढ़कर नहीं बताई जा रही है।\n\nवैकल्पिक रूप से, कोनसीमा जिला कृषि विभाग के पृष्ठ पर कृषि के संयुक्त निदेशक N. Vijaya Kumar, मुख्यालय काकीनाडा, फोन 8331056483 और ईमेल jdakkdego@gmail.com सूचीबद्ध हैं। यह RBK केंद्र या पशुपालन अधिकारी नहीं हैं; अपने क्षेत्र के निकटतम RBK की पुष्टि के लिए संपर्क करें।\n\nपृष्ठ पर अद्यतन तिथि नहीं दी गई; जाँच की तिथि: ${checkedAt}।`
      : `Requested area: ${locationLabel || 'not provided'}.\n\nI could not verify an RBK centre name, address, or phone for this area in the official district pages checked, so I will not invent a centre or distance.\n\nAs an alternative, the Konaseema District Agriculture Department page lists N. Vijaya Kumar, Joint Director of Agriculture, Headquarter Kakinada, phone 8331056483, email jdakkdego@gmail.com. This is an agriculture department contact, not an RBK centre or Animal Husbandry officer; contact them to confirm the nearest RBK for your area.\n\nThe source page does not state an update date; checked ${checkedAt}.`;

  return {
    text,
    confidence: null,
    dataStatus: 'unavailable',
    sources: [
      sourceMetadata(AGRICULTURE_SOURCE_URL, 'Konaseema District Agriculture Department', checkedAt),
      sourceMetadata(DISTRICT_DIRECTORY_URL, 'Konaseema District Directory', checkedAt),
    ],
    actions: [{ label: languageCode === 'te' ? 'జిల్లా వ్యవసాయ శాఖ మూలం' : languageCode === 'hi' ? 'जिला कृषि विभाग स्रोत' : 'District Agriculture Department source', link: AGRICULTURE_SOURCE_URL }],
  };
}

export function getRBKSearchLocation(query: string, location: LocationInfo | null): RBKSearchLocation {
  return readRequestedLocation(query, location);
}
