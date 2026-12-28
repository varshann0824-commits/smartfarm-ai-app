import { useState, useRef, useCallback, useEffect, Suspense, lazy } from 'react';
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
import { Send, Volume2, Square, Keyboard, ExternalLink, Sparkles, Tag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { VoiceOrb, type VoiceState } from '@/components/voice/VoiceOrb';
import type { STTMode } from '@/services/sttService';

// 3D AI core is lazily loaded — visualization only, zero impact on the
// STT → LLM → TTS pipeline below. The Suspense fallback keeps the page
// usable (never blank) while the chunk loads; a failure is caught by the
// route error boundary in App.tsx.
const VoiceCore3D = lazy(() => import('@/components/voice/VoiceCore3D'));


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
  const [showTextInput, setShowTextInput] = useState(false);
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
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
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  useEffect(() => {
    if (showTextInput) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [showTextInput]);

  useEffect(() => {
    return sttService.onStateChange((state) => {
      setSttStatus(state.status);
      setRecordingSecondsRemaining(state.recordingSecondsRemaining);
      if (state.status === 'completed' && state.transcript) {
        setInput(state.transcript);
        setRecognizedText(state.transcript);
        setRecognizedLanguageCode(state.detectedLanguageCode ?? null);
        setTranscriptLanguageWarning(state.languageWarning ?? null);
        setShowTextInput(false);
      } else if (state.status === 'error' && state.error) {
        setVoiceError(state.error);
        setShowTextInput(true);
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
      setShowTextInput(false);
      setRecognizedText(null);
      setRecognizedLanguageCode(null);
      setTranscriptLanguageWarning(null);
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : 'Could not start voice recording.');
      setShowTextInput(true);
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
    <PageWrapper title={`\u{1F3A4} ${t('talkToAI')}`}>
      {/* Processing indicator with RADE steps */}
      {isProcessing && (
        <div className="card mb-3 bg-green-50 border-green-200">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-green-700 animate-pulse" />
            <span className="text-sm font-medium text-green-800">SmartFarm AI processing...</span>
          </div>
          <div className="flex gap-1.5">
            <span className="w-2 h-2 bg-green-600 rounded-full animate-bounce" />
            <span className="w-2 h-2 bg-green-600 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
            <span className="w-2 h-2 bg-green-600 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="space-y-3 mb-4 max-h-[50vh] overflow-y-auto rounded-2xl border border-emerald-950/25 bg-emerald-950/80 p-3 shadow-hero backdrop-blur-sm">
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl p-3 ${msg.role === 'user' ? 'bg-green-700 text-white shadow-card' : 'bg-white/95 text-stone-900 border border-white/50 shadow-card'}`}>
              {/* Detected language indicator for user messages */}
              {msg.role === 'user' && msg.detectedLanguage && (
                <div className="text-xs mb-1 opacity-80">
                  {LANG_LABELS[msg.detectedLanguage] || msg.detectedLanguage}
                </div>
              )}
              <p className="text-sm whitespace-pre-wrap">{msg.text}</p>

              {/* Response metadata and relevant actions */}
              {msg.response && (
                <div className="mt-2 space-y-2">
                  {/* Intent + freshness badges */}
                  <div className="flex flex-wrap gap-1.5">
                    {msg.intent && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-800 font-medium">
                        <Sparkles className="w-3 h-3" />
                        {formatIntentLabel(msg.detectedLanguage || language, msg.intent as never)}
                      </span>
                    )}
                    <DataBadge status={msg.response.dataStatus} />
                    {msg.response.confidence && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-medium">
                        Confidence: {msg.response.confidence}
                      </span>
                    )}
                    {msg.freshnessLevel && msg.freshnessLevel !== 'UNAVAILABLE' && (
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${freshnessBadge(msg.freshnessLevel as never).color}`}>
                        {freshnessBadge(msg.freshnessLevel as never).text}
                      </span>
                    )}
                  </div>

                  {/* Entity chips */}
                  {msg.entityChips && msg.entityChips.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {msg.entityChips.map((chip, ci) => (
                        <span key={ci} className="inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded bg-stone-100 text-stone-700">
                          <Tag className="w-2.5 h-2.5" />{chip}
                        </span>
                      ))}
                    </div>
                  )}

                  {msg.response.sources.length > 0 && (
                    <div>
                      {msg.response.sources.map((s, si) => (
                        <SourceInfo key={si} source={s} />
                      ))}
                    </div>
                  )}
                  {msg.response.actions.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {msg.response.actions.map((a, ai) => (
                        a.link?.startsWith('/') ? (
                          <button key={ai} onClick={() => navigate(a.link!)} className="btn btn-secondary text-sm px-3 py-2">
                            {a.label}
                          </button>
                        ) : a.link ? (
                          <a key={ai} href={a.link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary text-sm px-3 py-2">
                            <ExternalLink className="w-4 h-4" /> {a.label}
                          </a>
                        ) : a.action === 'retry' ? (
                          <button key={ai} onClick={() => { setMessages(prev => prev.slice(0, -1)); handleSubmit(lastQueryRef.current); }} className="btn btn-primary text-sm px-3 py-2">
                            {a.label}
                          </button>
                        ) : null
                      ))}
                    </div>
                  )}
                  {msg.role === 'assistant' && (
                    <>
                      <button
                        onClick={() => handleSpeak(msg.text, i, msg.detectedLanguage)}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-green-700 hover:text-green-800 mt-1"
                        aria-label={t('listen')}
                        disabled={ttsActiveIndex !== null && ttsActiveIndex !== i}
                      >
                        {ttsPlayingIndex === i ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                        {ttsPlayingIndex === i ? t('stop') : t('listen')}
                      </button>
                      {ttsActiveIndex === i && ttsPlayingIndex !== i && (
                        <span className="text-xs text-green-600 animate-pulse mt-0.5">
                          {language === 'te' ? 'వినబడుతోంది...' : language === 'hi' ? 'बोल रहा है...' : 'Speaking...'}
                        </span>
                      )}
                      {ttsPlayingIndex === i && (
                        <span className="text-xs text-green-600 mt-0.5">
                          {language === 'te' ? 'వినబడుతోంది...' : language === 'hi' ? 'बोल रहा है...' : 'Speaking...'}
                        </span>
                      )}
                      {ttsErrorIndex === i && (
                        <span className="text-xs text-red-500 mt-0.5">{ttsErrorMessage}</span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Recognized text confirmation */}
      {recognizedText !== null && !isProcessing && (
        <div className="card mb-3 bg-green-50 border-green-200 animate-fade-in">
          <p className="text-sm font-medium text-stone-600 mb-1">
            {LANG_LABELS[detectLanguage(recognizedText)] || 'You'}:
          </p>
          <textarea
            value={recognizedText}
            onChange={(event) => {
              setRecognizedText(event.target.value);
              setInput(event.target.value);
            }}
            rows={3}
            className="w-full rounded-lg border border-green-300 bg-white p-2 text-sm text-stone-800 mb-2"
            aria-label="Review and edit recognized speech"
          />
          {transcriptLanguageWarning && (
            <p className="text-sm text-amber-800 mb-2">{transcriptLanguageWarning}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => handleSubmit(recognizedText, recognizedLanguageCode)} disabled={!recognizedText.trim() || isProcessing} className="btn btn-primary text-sm px-3 py-2 touch-target">
              {language === 'te' ? 'సరిచేసిన ప్రశ్న పంపండి' : language === 'hi' ? 'सुधारा हुआ प्रश्न भेजें' : 'Send corrected transcript'}
            </button>
            <button onClick={() => { setInput(recognizedText); setShowTextInput(true); setRecognizedText(null); }} className="btn btn-outline text-sm px-3 py-2 touch-target">
              {language === 'te' ? 'సవరించండి' : language === 'hi' ? 'संपादित करें' : 'Edit'}
            </button>
            <button onClick={handleListen} className="btn btn-outline text-sm px-3 py-2 touch-target">
              {language === 'te' ? 'మళ్లీ మాట్లాడండి' : language === 'hi' ? 'फिर से बोलें' : 'Speak Again'}
            </button>
          </div>
        </div>
      )}

      {/* Suggested Questions */}
      {messages.length <= 1 && recognizedText === null && (
        <div className="mb-4 rounded-2xl border border-white/25 bg-emerald-950/70 p-3 shadow-card backdrop-blur-sm">
          <p className="text-sm font-medium text-white mb-2">
            {language === 'te' ? 'ప్రయత్నించండి:' : language === 'hi' ? 'पूछें:' : 'Try asking:'}
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q, i) => (
              <button key={i} onClick={() => { setInput(q); handleSubmit(q); }} className="btn btn-secondary text-sm px-3 py-2 shadow-card">
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Voice Error */}
      {voiceError && (
        <div className="card mb-3 bg-amber-50 border-amber-200 text-sm text-amber-800">
          {voiceError}
          <button onClick={() => { setVoiceError(null); setShowTextInput(true); }} className="ml-2 underline font-medium">
            {t('typeInstead')}
          </button>
        </div>
      )}

      {/* Text Input */}
      {showTextInput && (
        <div className="flex gap-2 mb-4">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            placeholder={language === 'te' ? 'మీ ప్రశ్నను టైప్ చేయండి...' : language === 'hi' ? 'अपना प्रश्न टाइप करें...' : 'Type your question...'}
            className="flex-1 rounded-xl border border-emerald-950/30 bg-white/95 px-4 py-3 text-base text-stone-900 placeholder:text-stone-500 shadow-card focus:outline-none focus:border-green-600 focus:ring-2 focus:ring-green-500/40"
            aria-label="Type your question"
          />
          <button onClick={() => handleSubmit()} disabled={!input.trim() || isProcessing} className="btn btn-primary touch-target px-4" aria-label={t('send')}>
            <Send className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Auto-speak toggle */}
      <div className="flex items-center justify-center mb-3">
        <label className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-emerald-950/70 px-3 py-2 text-sm font-medium text-white shadow-card backdrop-blur-sm">
          <span>Reply language</span>
          <select
            value={responseLanguageMode}
            onChange={(event) => setResponseLanguageMode(event.target.value as 'selected' | 'auto')}
            className="rounded-md border border-white/30 bg-white px-2 py-1 text-stone-900"
            aria-label="Assistant response language"
          >
            <option value="selected">App language ({LANG_LABELS[language] || language})</option>
            <option value="auto">Auto-detect question language</option>
          </select>
        </label>
      </div>
      <div className="flex items-center justify-center mb-3">
        <label className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-emerald-950/70 px-3 py-2 text-sm font-medium text-white cursor-pointer shadow-card backdrop-blur-sm">
          <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="w-4 h-4 rounded accent-green-700" />
          {language === 'te' ? 'స్వయంచాలక వాయిస్' : language === 'hi' ? 'स्वतः आवाज़' : 'Auto voice response'}
        </label>
      </div>

      {/* Microphone Button — premium AI interaction: layered photographic
          halo + orb + lightweight 3D core. Visualization only; the
          STT → LLM → TTS pipeline below is untouched. */}
      <div className="flex flex-col items-center gap-3">
        <div className="relative w-full max-w-sm h-48 pointer-events-none select-none overflow-hidden rounded-3xl" aria-hidden="true">
          <img
            src={`${import.meta.env.BASE_URL}assets/cinematic/field.jpg`}
            alt=""
            draggable={false}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/55 via-emerald-950/25 to-[#f8faf8]" />
          <div className="absolute inset-0">
            <Suspense fallback={<div className="w-full h-full flex items-center justify-center text-emerald-100/70 text-xs">Loading AI visual...</div>}>
              <VoiceCore3D state={voiceState} height={192} />
            </Suspense>
          </div>
        </div>
        <div className="relative z-10 -mt-14">
          <VoiceOrb
            state={voiceState}
            size={116}
            onClick={handleListen}
            disabled={isProcessing}
            title={sttStatus === 'requesting' ? 'Tap to cancel microphone access' : sttStatus === 'recording' ? 'Tap to stop recording' : sttStatus === 'processing' ? 'Tap to cancel transcription' : t('tapToSpeak')}
          />
        </div>
        {sttStatus === 'requesting' && (
          <p className="text-sm font-medium text-green-700">Waiting for microphone access… tap the microphone to cancel.</p>
        )}
        {sttStatus === 'recording' && (
          <p className="text-sm font-medium text-red-700">
            Recording… {recordingSecondsRemaining ?? 28}s left. Tap the microphone to stop.
          </p>
        )}
        {sttStatus === 'processing' && (
          <p className="text-sm font-medium text-green-700">Transcribing… tap the microphone to cancel.</p>
        )}
        {(language === 'te' || language === 'hi') && (
          <label className="inline-flex items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              checked={sttMode === 'codemix'}
              onChange={(event) => setSttMode(event.target.checked ? 'codemix' : 'transcribe')}
              disabled={sttStatus === 'requesting' || sttStatus === 'recording' || sttStatus === 'processing'}
            />
            {language === 'te' ? 'తెలుగు + English mixed speech' : 'हिन्दी + English मिश्रित भाषा'}
          </label>
        )}
        <button onClick={() => setShowTextInput(s => !s)} className="btn btn-secondary text-sm px-4 py-2 shadow-card">
          <Keyboard className="w-4 h-4" /> {t('typeInstead')}
        </button>
      </div>
    </PageWrapper>
  );
}
