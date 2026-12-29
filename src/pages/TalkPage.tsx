import { useState, useRef, useCallback, useEffect } from 'react';
import { PageWrapper } from '@/components/PageWrapper';
import { DataBadge, SourceInfo } from '@/components/DataBadges';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { processAIQueryWithRADE, type AIAssistantContext } from '@/services/aiAssistantService';
import { ttsService, normalizeTTSLanguage } from '@/services/ttsService';
import { sttService, normalizeSTTLanguage, type STTStatus } from '@/services/sttService';
import { getSarvamChatReply, localizeDataBackedResponse, type ChatResponseLanguage } from '@/services/sarvamChatService';
import { detectLanguage, detectSarvamLanguage, resolveResponseLanguage } from '@/services/languageDetector';
import { ALL_CHILLI_MARKET_COMMODITIES, isAllChilliPriceFollowUp } from '@/services/intentDetector';
import { extractEntities, resolveChilliMarketFollowUp } from '@/services/entityExtractor';
import { formatIntentLabel, formatEntities, getResponseTemplate } from '@/services/multilingualResponses';
import { freshnessBadge } from '@/services/freshnessValidator';
import type { AIResponse } from '@/types';
import { Send, Volume2, Square, ExternalLink, Sparkles, Tag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { VoiceOrb, type VoiceState } from '@/components/voice/VoiceOrb';
import type { STTMode } from '@/services/sttService';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  response?: AIResponse;
  detectedLanguage?: string;
  intent?: string;
  entityChips?: string[];
  freshnessLevel?: string;
}

interface ChilliMarketConversation {
  commodity: 'Chilli';
  responseLanguage: string;
}

const SUGGESTED_QUESTIONS = [
  'What is today\u2019s price?',
  'Will it rain today?',
  'What government schemes are available?',
  'Where can I sell my crop?',
  'What crop should I grow?',
  'How do I check my crop health?',
];

const LANG_LABELS: Record<string, string> = {
  en: 'English', te: 'తెలుగు', hi: 'हिन्दी', ta: 'தமிழ்', kn: 'ಕನ್ನಡ', ml: 'മലയാളം', mr: 'मराठी',
};

export function TalkPage() {
  const { t, language, location, demoMode } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: getResponseTemplate(language).greeting,
    },
  ]);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [recognizedText, setRecognizedText] = useState<string | null>(null);
  const [recognizedLanguageCode, setRecognizedLanguageCode] = useState<'te-IN' | 'hi-IN' | 'en-IN' | null>(null);
  const [transcriptLanguageWarning, setTranscriptLanguageWarning] = useState<string | null>(null);
  const [sttMode, setSttMode] = useState<STTMode>('transcribe');
  const [responseLanguageMode, setResponseLanguageMode] = useState<'selected' | 'auto'>('selected');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [sttStatus, setSttStatus] = useState<STTStatus>('idle');
  const [recordingSecondsRemaining, setRecordingSecondsRemaining] = useState<number | null>(null);
  const [ttsActiveIndex, setTtsActiveIndex] = useState<number | null>(null);
  const [ttsPlayingIndex, setTtsPlayingIndex] = useState<number | null>(null);
  const [ttsErrorIndex, setTtsErrorIndex] = useState<number | null>(null);
  const [ttsErrorMessage, setTtsErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const lastQueryRef = useRef<string>('');
  const activeTtsIndexRef = useRef<number | null>(null);
  const pendingMarketIntentRef = useRef<ChilliMarketConversation | null>(null);
  const recentChilliMarketRef = useRef<ChilliMarketConversation | null>(null);

  useEffect(() => {
    pendingMarketIntentRef.current = null;
    recentChilliMarketRef.current = null;
  }, [user?.id]);

  // Visualization state derived from the existing pipeline flags only
  const voiceState: VoiceState = sttStatus === 'recording'
    ? 'listening'
    : isProcessing || sttStatus === 'requesting' || sttStatus === 'processing'
      ? 'thinking'
      : ttsActiveIndex !== null
        ? 'speaking'
        : 'idle';


  useEffect(() => {
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isProcessing]);

  useEffect(() => {
    return sttService.onStateChange((state) => {
      setSttStatus(state.status);
      setRecordingSecondsRemaining(state.recordingSecondsRemaining);
      if (state.status === 'completed' && state.transcript) {
        setInput(state.transcript);
        setRecognizedText(state.transcript);
        setRecognizedLanguageCode(state.detectedLanguageCode ?? null);
        setTranscriptLanguageWarning(state.languageWarning ?? null);
      } else if (state.status === 'error' && state.error) {
        setVoiceError(state.error);
      }
    });
  }, []);

  // Mirror the service lifecycle using a ref so asynchronous callbacks cannot
  // apply an old playback result to a newer message.
  useEffect(() => {
    const unsub = ttsService.onStateChange((state) => {
      const index = activeTtsIndexRef.current;
      if (index === null) return;

      if (state.error) {
        setTtsErrorIndex(index);
        setTtsErrorMessage(state.error);
        setTtsPlayingIndex(null);
        setTtsActiveIndex(null);
        activeTtsIndexRef.current = null;
      } else if (state.isLoading) {
        setTtsActiveIndex(index);
        setTtsPlayingIndex(null);
      } else if (state.isPlaying) {
        setTtsActiveIndex(index);
        setTtsPlayingIndex(index);
      } else {
        setTtsPlayingIndex(null);
        setTtsActiveIndex(null);
        activeTtsIndexRef.current = null;
      }
    });
    return unsub;
  }, []);

  useEffect(() => () => {
    sttService.cancel();
    ttsService.stop();
  }, []);

  // Update greeting when language changes
  useEffect(() => {
    setMessages(prev => {
      if (prev.length === 1 && prev[0].role === 'assistant' && !prev[0].response) {
        return [{ role: 'assistant', text: getResponseTemplate(language).greeting }];
      }
      return prev;
    });
  }, [language]);

  const handleSpeak = useCallback(async (text: string, index: number, msgLang?: string) => {
    if (activeTtsIndexRef.current === index && ttsService.busy) {
      ttsService.stop();
      activeTtsIndexRef.current = null;
      setTtsActiveIndex(null);
      setTtsPlayingIndex(null);
      setTtsErrorIndex(null);
      setTtsErrorMessage(null);
      return;
    }

    if (ttsService.busy) {
      ttsService.stop();
      activeTtsIndexRef.current = null;
      setTtsActiveIndex(null);
      setTtsPlayingIndex(null);
    }

    let speakLang: string;
    try {
      speakLang = normalizeTTSLanguage(msgLang || language);
    } catch {
      setTtsErrorIndex(index);
      setTtsErrorMessage(
        `TTS is not available for "${msgLang || language}". Supported: Telugu, Hindi, English.`
      );
      return;
    }

    activeTtsIndexRef.current = index;
    setTtsActiveIndex(index);
    setTtsErrorIndex(null);
    setTtsErrorMessage(null);

    try {
      await ttsService.speak(text, speakLang);
    } catch (error) {
      if (activeTtsIndexRef.current !== index) return;
      activeTtsIndexRef.current = null;
      setTtsActiveIndex(null);
      setTtsErrorIndex(index);
      setTtsErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'Sarvam voice playback is unavailable. Please try again.',
      );
    }
  }, [language]);

  const handleListen = useCallback(async () => {
    setVoiceError(null);

    if (sttStatus === 'requesting') {
      sttService.cancel();
      return;
    }
    if (sttStatus === 'recording') {
      sttService.stop();
      return;
    }
    if (sttStatus === 'processing') {
      sttService.cancel();
      return;
    }

    // Sarvam playback must not overlap a new recording.
    ttsService.stop();

    try {
      const languageCode = responseLanguageMode === 'auto' ? 'unknown' : normalizeSTTLanguage(language);
      const mode = languageCode === 'unknown' || languageCode === 'en-IN' ? 'transcribe' : sttMode;
      await sttService.start(languageCode, mode);
      setRecognizedText(null);
      setRecognizedLanguageCode(null);
      setTranscriptLanguageWarning(null);
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Could not start voice recording.');
    }
  }, [language, responseLanguageMode, sttMode, sttStatus]);

  const handleSubmit = useCallback(async (textArg?: string, sttLanguageCode?: string | null) => {
    const query = (textArg ?? input).trim();
    if (!query || isProcessing) return;

    lastQueryRef.current = query;
    const detectedLang = detectLanguage(query);
    const responseLanguage = resolveResponseLanguage(
      language,
      responseLanguageMode,
      query,
      sttLanguageCode,
    );
    const llmLanguage: ChatResponseLanguage = responseLanguage;
    const userMsg: ChatMessage = { role: 'user', text: query, detectedLanguage: detectedLang };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setRecognizedText(null);
    setRecognizedLanguageCode(null);
    setIsProcessing(true);

    const previousPendingMarketIntent = pendingMarketIntentRef.current;
    const previousRecentMarketContext = recentChilliMarketRef.current;
    const activeMarketContext = previousPendingMarketIntent ?? previousRecentMarketContext;
    const queryEntities = extractEntities(query);
    const pendingCommodity = activeMarketContext
      ? resolveChilliMarketFollowUp(query, 'Chilli')
      : null;
    const pendingLocationCommodity = activeMarketContext && !pendingCommodity
      && Boolean(queryEntities.state || queryEntities.district)
      ? 'Chilli'
      : null;
    const isAllChilliPriceFollowUpQuery = isAllChilliPriceFollowUp(
      query,
      messages,
      Boolean(activeMarketContext),
    );
    const isChilliMarketFollowUp = Boolean(pendingCommodity || pendingLocationCommodity || isAllChilliPriceFollowUpQuery);
    pendingMarketIntentRef.current = null;
    if (!isChilliMarketFollowUp) recentChilliMarketRef.current = null;
    const marketResponseLanguage = responseLanguageMode === 'auto'
      ? responseLanguage
      : language;
    const storedMarketLanguage = activeMarketContext?.responseLanguage;
    const trustedLocation = location && location.source !== 'fallback' ? location : null;
    const hasQueryMarketLocation = Boolean(queryEntities.state || queryEntities.district);
    const suppliedMarketLocation = pendingLocationCommodity || (pendingCommodity && hasQueryMarketLocation)
      ? {
        latitude: trustedLocation?.latitude ?? null,
        longitude: trustedLocation?.longitude ?? null,
        country: trustedLocation?.country ?? 'India',
        state: queryEntities.state ?? trustedLocation?.state ?? '',
        district: queryEntities.district ?? trustedLocation?.district ?? '',
        city: trustedLocation?.city ?? '',
        village: trustedLocation?.village ?? null,
        pincode: trustedLocation?.pincode ?? null,
        source: 'manual' as const,
      }
      : trustedLocation;
    const pendingMarketCommodities = pendingCommodity
        ? [pendingCommodity]
        : pendingLocationCommodity
          ? ALL_CHILLI_MARKET_COMMODITIES
          : isAllChilliPriceFollowUpQuery
            ? ALL_CHILLI_MARKET_COMMODITIES
            : undefined;
    const marketContextLanguage = responseLanguageMode === 'auto'
      ? responseLanguage
      : storedMarketLanguage === language ? storedMarketLanguage : language;
    const ctx: AIAssistantContext = {
      location: suppliedMarketLocation,
      language: isChilliMarketFollowUp ? marketContextLanguage : responseLanguage,
      demoMode,
      marketCommodities: pendingMarketCommodities,
    };

    try {
      const radeResult = await processAIQueryWithRADE(query, ctx);
      const chilliCommodityIntent = ['Chilli', 'Green Chilli', 'Dry Chillies', 'Red Chilli']
        .includes(radeResult.entities.crop ?? '');
      if (radeResult.intent === 'MARKET_PRICE'
        && radeResult.response.dataStatus === 'ai'
        && chilliCommodityIntent
        && !pendingCommodity
        && !pendingLocationCommodity
        && !isAllChilliPriceFollowUpQuery
      ) {
        pendingMarketIntentRef.current = {
          commodity: 'Chilli',
          responseLanguage: marketResponseLanguage,
        };
        recentChilliMarketRef.current = pendingMarketIntentRef.current;
      } else if (
        isChilliMarketFollowUp
        && radeResult.intent === 'MARKET_PRICE'
      ) {
        recentChilliMarketRef.current = {
          commodity: 'Chilli',
          responseLanguage: storedMarketLanguage ?? marketResponseLanguage,
        };
      }
      const dataBackedIntents = [
        'MARKET_PRICE',
        'WEATHER',
        'CROP_DISEASE',
        'PEST_PROBLEM',
        'CROP_RECOMMENDATION',
        'GOVERNMENT_SCHEME',
        'CROP_BUYER',
        'CROP_PROFIT',
        'CROP_RISK',
        'RBK_FINDER',
      ];
      const useAgricultureData = dataBackedIntents.includes(radeResult.intent);
      const selectedLanguage = responseLanguage;
      let responseLanguageForSpeech = selectedLanguage;
      let finalResponse: AIResponse;
      const responseNeedsTranslation = useAgricultureData
        && responseLanguage !== 'en'
        && radeResult.intent !== 'MARKET_PRICE'
        && radeResult.intent !== 'RBK_FINDER';
      if (responseNeedsTranslation) {
        try {
          finalResponse = {
            ...radeResult.response,
            text: await localizeDataBackedResponse(radeResult.response.text, responseLanguage),
          };
        } catch (error) {
          console.error('[smartfarm] Could not localize data-backed response:', error);
          finalResponse = {
            ...radeResult.response,
            text: responseLanguage === 'te'
              ? 'క్షమించండి, ఈ సమాధానాన్ని తెలుగులో సిద్ధం చేయలేకపోయాను. దయచేసి మళ్లీ ప్రయత్నించండి.'
              : 'माफ़ कीजिए, मैं इस उत्तर को हिंदी में तैयार नहीं कर पाया। कृपया फिर से प्रयास करें।',
            dataStatus: 'unavailable',
          };
        }
      } else if (useAgricultureData) {
        finalResponse = radeResult.response;
      } else {
        const chatResponse = await getSarvamChatReply(
          query,
          llmLanguage,
          messages
            .filter((historyMessage, index) =>
              index !== 0 || historyMessage.response !== undefined)
            .map(({ role, text }) => ({ role, content: text })),
        );
        if (responseLanguageMode === 'auto') {
          responseLanguageForSpeech = detectSarvamLanguage(chatResponse);
        }
        finalResponse = {
            text: chatResponse,
            confidence: null,
            dataStatus: 'ai' as const,
            sources: [],
            actions: [],
          };
      }
      const hideDiseaseMetadata = ['CROP_DISEASE', 'PEST_PROBLEM'].includes(radeResult.intent)
        && (finalResponse.confidence === 'Low'
          || finalResponse.dataStatus === 'unavailable'
          || /unable to determine/i.test(finalResponse.text));
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        text: finalResponse.text,
        response: finalResponse,
        detectedLanguage: responseLanguageForSpeech,
        intent: useAgricultureData ? radeResult.intent : undefined,
        entityChips: useAgricultureData
          ? formatEntities(selectedLanguage, radeResult.entities, { hideDisease: hideDiseaseMetadata })
          : undefined,
        freshnessLevel: useAgricultureData ? radeResult.freshness?.level : undefined,
      };
      setMessages(prev => [...prev, assistantMsg]);

      if (autoSpeak) void handleSpeak(finalResponse.text, messages.length + 1, responseLanguageForSpeech);
    } catch (error) {
      console.error('[smartfarm] Talk request failed:', error);
      const errorText = responseLanguage === 'te'
        ? 'క్షమించండి, SmartFarm AI ప్రస్తుతం సమాధానం ఇవ్వలేకపోయింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
        : responseLanguage === 'hi'
          ? 'माफ़ कीजिए, SmartFarm AI अभी उत्तर नहीं दे पाया। कृपया फिर से प्रयास करें।'
          : error instanceof Error ? error.message : 'SmartFarm AI is unavailable. Please try again.';
      const errorLanguage = responseLanguageMode === 'auto'
        ? detectSarvamLanguage(errorText) : language;
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        text: errorText,
        detectedLanguage: errorLanguage,
        response: { text: errorText, confidence: null, dataStatus: 'unavailable', sources: [], actions: [] },
      };
      setMessages(prev => [...prev, assistantMsg]);
    } finally {
      setIsProcessing(false);
    }
  }, [input, isProcessing, location, language, responseLanguageMode, demoMode, autoSpeak, messages, handleSpeak]);

  return (
    <PageWrapper showHeader={false} showBackButton={false}>
      <main className="mx-auto flex min-h-[calc(100dvh-7rem)] w-full max-w-6xl flex-col md:min-h-[calc(100dvh-5rem)]">
        <section className="flex min-h-[min(72vh,720px)] flex-1 flex-col overflow-hidden rounded-[24px] border border-stone-200/90 bg-white shadow-[0_18px_50px_rgba(28,46,36,0.08)]">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6 sm:py-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-green-800">Your Farming Assistant</p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-stone-900 sm:text-2xl">Talk to SmartFarm AI</h1>
              <p className="mt-1 max-w-2xl text-sm leading-5 text-stone-600">
                Ask a question by voice or text. Include your crop and location when they matter.
              </p>
            </div>
            {demoMode && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">Demo mode</span>}
          </header>

          {isProcessing && (
          <div className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 sm:mx-6" role="status" aria-live="polite">
            <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-green-700" />
            <span className="text-sm font-medium text-green-900">SmartFarm AI is preparing your answer…</span>
            <span className="ml-auto flex gap-1" aria-hidden="true">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-green-700" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-green-700 [animation-delay:100ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-green-700 [animation-delay:200ms]" />
            </span>
          </div>
          )}

          <div
            ref={messagesContainerRef}
            role="log"
            aria-label="Conversation"
            aria-live="polite"
            aria-relevant="additions text"
            tabIndex={0}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-stone-50 p-4 sm:p-5"
          >
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`min-w-0 max-w-[92%] rounded-2xl border p-3 shadow-sm sm:max-w-[86%] sm:p-4 ${msg.role === 'user' ? 'border-green-700 bg-green-700 text-white' : 'border-stone-200 bg-white text-stone-800'}`}>
                  {msg.role === 'user' && msg.detectedLanguage && (
                    <div className="mb-1 text-xs opacity-75">
                      {LANG_LABELS[msg.detectedLanguage] || msg.detectedLanguage}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{msg.text}</p>

                  {msg.response && (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {msg.intent && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                            <Sparkles className="h-3 w-3" />
                            {formatIntentLabel(msg.detectedLanguage || language, msg.intent as never)}
                          </span>
                        )}
                        <DataBadge status={msg.response.dataStatus} />
                        {msg.response.confidence && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
                            Confidence: {msg.response.confidence}
                          </span>
                        )}
                        {msg.freshnessLevel && msg.freshnessLevel !== 'UNAVAILABLE' && (
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${freshnessBadge(msg.freshnessLevel as never).color}`}>
                            {freshnessBadge(msg.freshnessLevel as never).text}
                          </span>
                        )}
                      </div>

                      {msg.entityChips && msg.entityChips.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {msg.entityChips.map((chip, ci) => (
                            <span key={ci} className="inline-flex items-center gap-1 rounded-md bg-stone-100 px-2 py-1 text-xs text-stone-700">
                              <Tag className="h-3 w-3" />{chip}
                            </span>
                          ))}
                        </div>
                      )}

                      {msg.response.sources.length > 0 && (
                        <div className="space-y-1">
                          {msg.response.sources.map((source, si) => (
                            <SourceInfo key={si} source={source} />
                          ))}
                        </div>
                      )}

                      {msg.response.actions.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {msg.response.actions.map((action, ai) => (
                            action.link?.startsWith('/') ? (
                              <button key={ai} onClick={() => navigate(action.link!)} className="btn btn-secondary min-h-10 px-3 py-2 text-sm">
                                {action.label}
                              </button>
                            ) : action.link ? (
                              <a key={ai} href={action.link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary min-h-10 px-3 py-2 text-sm">
                                <ExternalLink className="h-4 w-4" /> {action.label}
                              </a>
                            ) : action.action === 'retry' ? (
                              <button key={ai} onClick={() => { setMessages(prev => prev.slice(0, -1)); handleSubmit(lastQueryRef.current); }} className="btn btn-primary min-h-10 px-3 py-2 text-sm">
                                {action.label}
                              </button>
                            ) : null
                          ))}
                        </div>
                      )}

                      {msg.role === 'assistant' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            onClick={() => handleSpeak(msg.text, i, msg.detectedLanguage)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-green-800 transition-colors hover:bg-green-50"
                            aria-label={ttsPlayingIndex === i ? t('stop') : t('listen')}
                            disabled={ttsActiveIndex !== null && ttsActiveIndex !== i}
                          >
                            {ttsPlayingIndex === i ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                            {ttsPlayingIndex === i ? t('stop') : t('listen')}
                          </button>
                          {ttsActiveIndex === i && ttsPlayingIndex !== i && <span className="text-xs text-green-700">Preparing voice…</span>}
                          {ttsPlayingIndex === i && <span className="text-xs text-green-700">Speaking…</span>}
                          {ttsErrorIndex === i && <span className="text-xs text-red-600">{ttsErrorMessage}</span>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {messages.length <= 1 && recognizedText === null && (
            <div className="border-t border-stone-200 px-3 py-3 sm:px-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
                {language === 'te' ? 'ప్రయత్నించండి' : language === 'hi' ? 'ये पूछें' : 'Suggested questions'}
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {SUGGESTED_QUESTIONS.map((question, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => { setInput(question); handleSubmit(question); }}
                    className="min-h-10 shrink-0 rounded-full border border-stone-200 bg-white px-3 py-2 text-left text-xs font-medium text-stone-700 transition-colors hover:border-green-300 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-stone-200 bg-white p-3 sm:p-4">
            {recognizedText !== null && !isProcessing && (
              <div className="mb-3 rounded-xl border border-green-200 bg-green-50 p-3">
                <p className="mb-1 text-xs font-semibold text-stone-600">
                  {LANG_LABELS[detectLanguage(recognizedText)] || 'Recognized speech'} — review before sending
                </p>
                <textarea
                  value={recognizedText}
                  onChange={(event) => {
                    setRecognizedText(event.target.value);
                    setInput(event.target.value);
                  }}
                  rows={2}
                  className="w-full resize-y rounded-lg border border-green-300 bg-white p-2.5 text-base text-stone-800"
                  aria-label="Review and edit recognized speech"
                />
                {transcriptLanguageWarning && <p className="mt-2 text-sm text-amber-800">{transcriptLanguageWarning}</p>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button onClick={() => handleSubmit(recognizedText, recognizedLanguageCode)} disabled={!recognizedText.trim() || isProcessing} className="btn btn-primary min-h-10 px-3 py-2 text-sm">
                    {language === 'te' ? 'సరిచేసిన ప్రశ్న పంపండి' : language === 'hi' ? 'सुधारा हुआ प्रश्न भेजें' : 'Send corrected transcript'}
                  </button>
                  <button onClick={() => { setInput(recognizedText); setRecognizedText(null); inputRef.current?.focus(); }} className="btn btn-outline min-h-10 px-3 py-2 text-sm">
                    Edit in message box
                  </button>
                  <button onClick={handleListen} className="btn btn-outline min-h-10 px-3 py-2 text-sm">
                    Speak again
                  </button>
                </div>
              </div>
            )}

            {voiceError && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                <span>{voiceError}</span>
                <button onClick={() => setVoiceError(null)} className="font-semibold underline">Dismiss</button>
              </div>
            )}

            <form
              onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}
              className="flex min-w-0 items-end gap-2"
            >
              <div className="shrink-0">
                <VoiceOrb
                  state={voiceState}
                  size={62}
                  onClick={handleListen}
                  disabled={isProcessing || sttStatus === 'processing'}
                  title={sttStatus === 'requesting' ? 'Tap to cancel microphone access' : sttStatus === 'recording' ? 'Tap to stop recording' : sttStatus === 'processing' ? 'Transcribing your question' : 'Ask by voice'}
                />
              </div>
              <div className="flex min-w-0 flex-1 items-end gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={language === 'te' ? 'మీ ప్రశ్నను టైప్ చేయండి...' : language === 'hi' ? 'अपना प्रश्न टाइप करें...' : 'Type your farming question…'}
                  className="input-field min-w-0 flex-1"
                  aria-label="Type your farming question"
                  autoComplete="off"
                />
                <button type="submit" disabled={!input.trim() || isProcessing} className="btn btn-primary min-h-12 shrink-0 px-3 sm:px-4" aria-label={t('send')}>
                  <Send className="h-5 w-5" />
                  <span className="hidden sm:inline">{t('send')}</span>
                </button>
              </div>
            </form>

            {(sttStatus === 'requesting' || sttStatus === 'recording' || sttStatus === 'processing') && (
              <p className="mt-2 text-center text-xs font-medium text-green-800" role="status" aria-live="polite">
                {sttStatus === 'requesting'
                  ? 'Waiting for microphone access… tap the microphone to cancel.'
                  : sttStatus === 'recording'
                    ? `Recording… ${recordingSecondsRemaining ?? 28}s left. Tap the microphone to stop.`
                    : 'Transcribing your question…'}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
              <label className="flex min-w-0 items-center gap-2 text-xs font-medium text-stone-600">
                <span className="shrink-0">Reply language</span>
                <select
                  value={responseLanguageMode}
                  onChange={(event) => setResponseLanguageMode(event.target.value as 'selected' | 'auto')}
                  className="min-h-9 max-w-[220px] rounded-lg border border-stone-200 bg-white px-2 text-xs text-stone-800"
                  aria-label="Assistant response language"
                >
                  <option value="selected">App language ({LANG_LABELS[language] || language})</option>
                  <option value="auto">Auto-detect question language</option>
                </select>
              </label>
              <label className="inline-flex min-h-9 items-center gap-2 text-xs font-medium text-stone-600">
                <input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} className="h-4 w-4 rounded accent-green-700" />
                Auto voice response
              </label>
              {(language === 'te' || language === 'hi') && (
                <label className="inline-flex min-h-9 items-center gap-2 text-xs text-stone-600">
                  <input
                    type="checkbox"
                    checked={sttMode === 'codemix'}
                    onChange={(event) => setSttMode(event.target.checked ? 'codemix' : 'transcribe')}
                    disabled={sttStatus === 'requesting' || sttStatus === 'recording' || sttStatus === 'processing'}
                    className="h-4 w-4 rounded accent-green-700"
                  />
                  {language === 'te' ? 'Telugu + English mixed speech' : 'Hindi + English mixed speech'}
                </label>
              )}
            </div>
          </div>
        </section>

        <p className="px-1 text-xs leading-5 text-stone-500">
          SmartFarm AI can make mistakes. Verify important crop, treatment and market decisions with trusted local experts and official sources.
        </p>
      </main>
    </PageWrapper>
  );
}
