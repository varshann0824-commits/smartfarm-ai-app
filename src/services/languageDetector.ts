const LANGUAGE_RANGES: Array<{ lang: 'te' | 'hi' | 'ta' | 'kn' | 'ml' | 'mr' | 'en'; pattern: RegExp }> = [
  { lang: 'te', pattern: /[\u0C00-\u0C7F]/ },
  { lang: 'hi', pattern: /[\u0900-\u097F]/ },
  { lang: 'ta', pattern: /[\u0B80-\u0BFF]/ },
  { lang: 'kn', pattern: /[\u0C80-\u0CFF]/ },
  { lang: 'ml', pattern: /[\u0D00-\u0D7F]/ },
  { lang: 'mr', pattern: /[\u0900-\u097F]/ },
  { lang: 'en', pattern: /[a-zA-Z]/ },
];

const DEVANAGARI_HI_WORDS = ['मौसम', 'बाजार', 'फसल', 'मिट्टी', 'योजना', 'बारिश', 'कीमत', 'मंडी', 'सरकार', 'खाद'];
const DEVANAGARI_MR_WORDS = ['हवामान', 'बाजारभाव', 'पीक', 'माती', 'योजना', 'पाऊस', 'भाव', 'शेती', 'खत', 'सरकार'];
const ROMANIZED_TELUGU_WORDS = new Set([
  'aite', 'cheppu', 'cheppandi', 'endu', 'endumirchi', 'entha', 'eppudu',
  'gurinchi', 'ippudu',
  'ivvali', 'kavali', 'ki', 'lo', 'mirchi', 'naaku', 'naku', 'pantaki',
  'pachi', 'pachimirchi', 'pettali', 'rate', 'undhi', 'undi', 'ela', 'emiti',
  'enduku', 'chesa', 'chesi', 'panta', 'ruthu',
]);
const ROMANIZED_HINDI_WORDS = new Set([
  'aaj', 'accha', 'batao', 'chahiye', 'hai', 'ka', 'kaise', 'kya',
  'mein', 'mujhe', 'nahin', 'paani', 'samjhao', 'kitna', 'kaun',
]);

function detectRomanizedLanguage(text: string): 'te' | 'hi' | null {
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  let teluguScore = 0;
  let hindiScore = 0;

  for (const word of words) {
    if (ROMANIZED_TELUGU_WORDS.has(word)) teluguScore += 1;
    if (ROMANIZED_HINDI_WORDS.has(word)) hindiScore += 1;
  }

  if (teluguScore >= 2 && teluguScore > hindiScore) return 'te';
  if (hindiScore >= 2 && hindiScore > teluguScore) return 'hi';
  return null;
}

export function detectSarvamLanguage(text: string): 'te' | 'hi' | 'en' {
  const teluguCharacters = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
  const hindiCharacters = (text.match(/[\u0900-\u097F]/g) || []).length;
  const latinCharacters = (text.match(/[a-z]/gi) || []).length;
  const indicCharacters = teluguCharacters + hindiCharacters;

  if (indicCharacters >= 3 && indicCharacters >= latinCharacters * 0.15) {
    return teluguCharacters > hindiCharacters ? 'te' : 'hi';
  }
  return detectRomanizedLanguage(text) || 'en';
}

export function resolveResponseLanguage<T extends string>(
  selectedLanguage: T,
  mode: 'selected' | 'auto',
  latestQuestion: string,
  detectedSpeechLanguage?: string | null,
): T | 'te' | 'hi' | 'en' {
  if (mode === 'selected') return selectedLanguage;
  if (detectedSpeechLanguage === 'te-IN') return 'te';
  if (detectedSpeechLanguage === 'hi-IN') return 'hi';
  if (detectedSpeechLanguage === 'en-IN') return 'en';
  return detectSarvamLanguage(latestQuestion);
}

export function detectLanguage(text: string): 'te' | 'hi' | 'ta' | 'kn' | 'ml' | 'mr' | 'en' {
  if (!text || !text.trim()) return 'en';

  for (const { lang, pattern } of LANGUAGE_RANGES) {
    if (lang === 'en') continue;
    if (pattern.test(text)) {
      if (lang === 'hi' || lang === 'mr') {
        const isMarathi = DEVANAGARI_MR_WORDS.some(w => text.includes(w));
        const isHindi = DEVANAGARI_HI_WORDS.some(w => text.includes(w));
        if (isMarathi && !isHindi) return 'mr';
        if (isHindi) return 'hi';
        return 'hi';
      }
      return lang;
    }
  }

  return detectSarvamLanguage(text);
}
