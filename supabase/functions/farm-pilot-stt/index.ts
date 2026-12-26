import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SARVAM_STT_URL = 'https://api.sarvam.ai/speech-to-text';
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_AUDIO_DURATION_MS = 30_000;
const MODEL = 'saaras:v4';
const SUPPORTED_LANGUAGES = new Set(['te-IN', 'hi-IN', 'en-IN', 'unknown']);
const AGRICULTURE_KEYTERMS = [
  'rice', 'paddy', 'wheat', 'maize', 'cotton', 'chilli', 'tomato',
  'rice blast', 'bacterial leaf blight', 'yellow rust', 'early blight',
  'soil moisture', 'irrigation', 'organic matter', 'nitrogen', 'potassium', 'phosphorus',
  'Krishi Vigyan Kendra', 'KVK', 'mandi', 'AGMARKNET', 'e-NAM', 'Rythu Bharosa Kendra',
];
const LOCALIZED_CROP_KEYTERMS: Record<string, string[]> = {
  'te-IN': ['వరి', 'గోధుమ', 'పత్తి', 'మిరప', 'టమాటా'],
  'hi-IN': ['धान', 'गेहूँ', 'कपास', 'मिर्च', 'टमाटर'],
};
const SUPPORTED_MODES = new Set(['transcribe', 'codemix']);
const SARVAM_AUDIO_EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/ogg': 'ogg',
  'application/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/aac': 'aac',
  'audio/x-aac': 'aac',
  'audio/aiff': 'aiff',
  'audio/x-aiff': 'aiff',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'video/mp4': 'mp4',
  'audio/amr': 'amr',
  'audio/x-ms-wma': 'wma',
};

function normalizeLanguageCode(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const aliases: Record<string, string> = {
    te: 'te-IN',
    'te-in': 'te-IN',
    telugu: 'te-IN',
    hi: 'hi-IN',
    'hi-in': 'hi-IN',
    hindi: 'hi-IN',
    en: 'en-IN',
    'en-in': 'en-IN',
    english: 'en-IN',
    auto: 'unknown',
    unknown: 'unknown',
  };
  return aliases[value.trim().toLowerCase()] ?? null;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface STTDiagnostics {
  language_code: string;
  mode: string;
  audio_mime_type: string;
  audio_bytes: number;
  recording_duration_ms: number | null;
}

function logSTTDiagnostics(details: STTDiagnostics & {
  http_status: number | null;
  model: string;
  transcript_non_empty: boolean;
  request_id: string | null;
  detected_language_code: string | null;
  language_probability: number | null;
}): void {
  console.info(JSON.stringify({ event: 'sarvam_stt_response', ...details }));
}

function keytermsForLanguage(languageCode: string): string[] {
  return [...new Set([
    ...AGRICULTURE_KEYTERMS,
    ...(LOCALIZED_CROP_KEYTERMS[languageCode] || []),
  ])].filter((term) => term.length <= 64).slice(0, 50);
}

async function upstreamError(response: Response, diagnostics: STTDiagnostics): Promise<Response> {
  const text = await response.text();
  let message = text || 'Unknown upstream error.';
  let requestId: string | null = response.headers.get('x-request-id');
  try {
    const parsed = JSON.parse(text) as {
      error?: { message?: string; request_id?: string } | string;
      message?: string;
      request_id?: string;
    };
    message = typeof parsed.error === 'object' && parsed.error?.message
      ? parsed.error.message
      : typeof parsed.error === 'string'
        ? parsed.error
        : parsed.message || message;
    requestId = (typeof parsed.error === 'object' ? parsed.error?.request_id : parsed.request_id) || requestId;
  } catch {
    // Preserve a short non-JSON upstream response for troubleshooting.
    message = message.slice(0, 500);
  }

  logSTTDiagnostics({
    ...diagnostics,
    http_status: response.status,
    model: MODEL,
    transcript_non_empty: false,
    request_id: requestId,
    detected_language_code: null,
    language_probability: null,
  });

  const status = [400, 401, 402, 403, 422, 429, 503].includes(response.status) ? response.status : 502;
  return jsonResponse({ error: 'Sarvam STT API request failed.', upstreamStatus: response.status, upstreamError: message, request_id: requestId }, status);
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  const apiKey = Deno.env.get('SARVAM_API_KEY');
  if (!apiKey) return jsonResponse({ error: 'SARVAM_API_KEY is not configured on the server.' }, 500);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonResponse({ error: 'Expected a multipart audio upload.' }, 400);
  }

  const audio = form.get('audio');
  const submittedLanguageCode = form.get('language_code');
  const languageCode = normalizeLanguageCode(submittedLanguageCode);
  if (!(audio instanceof File) || audio.size === 0) {
    return jsonResponse({ error: 'Please provide a non-empty audio recording.' }, 400);
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return jsonResponse({ error: 'Audio recording is too large. Please keep it under 30 seconds.' }, 400);
  }
  const normalizedMimeType = audio.type.split(';', 1)[0].trim().toLowerCase();
  const audioExtension = SARVAM_AUDIO_EXTENSIONS[normalizedMimeType];
  if (!audioExtension) {
    return jsonResponse({ error: 'Unsupported audio format. Please record using a Sarvam-supported audio format.' }, 400);
  }
  if (!languageCode || !SUPPORTED_LANGUAGES.has(languageCode)) {
    return jsonResponse({ error: 'Unsupported language_code. Supported: te-IN, hi-IN, en-IN, unknown (auto-detect).' }, 400);
  }
  const modeValue = form.get('mode');
  const mode = typeof modeValue === 'string' && modeValue ? modeValue : 'transcribe';
  if (!SUPPORTED_MODES.has(mode) || (mode === 'codemix' && (languageCode === 'en-IN' || languageCode === 'unknown'))) {
    return jsonResponse({ error: 'Unsupported transcription mode for the selected language.' }, 400);
  }
  const durationValue = form.get('recording_duration_ms');
  const recordingDurationMs = typeof durationValue === 'string' && durationValue.trim()
    ? Number(durationValue)
    : null;
  if (recordingDurationMs !== null && (!Number.isFinite(recordingDurationMs) || recordingDurationMs < 0)) {
    return jsonResponse({ error: 'Invalid recording duration.' }, 400);
  }
  if (recordingDurationMs !== null && recordingDurationMs > MAX_AUDIO_DURATION_MS) {
    return jsonResponse({ error: 'Recording exceeds the 30-second transcription limit. Please record a shorter clip.' }, 400);
  }
  if (recordingDurationMs !== null && recordingDurationMs < 1_000) {
    return jsonResponse({ error: 'Recording was too short. Please speak for at least one second.' }, 400);
  }

  const diagnostics: STTDiagnostics = {
    language_code: languageCode,
    mode,
    audio_mime_type: normalizedMimeType,
    audio_bytes: audio.size,
    recording_duration_ms: recordingDurationMs,
  };
  const sarvamForm = new FormData();
  const normalizedAudio = new File(
    [audio],
    `farm-pilot-recording.${audioExtension}`,
    { type: normalizedMimeType },
  );
  sarvamForm.append('file', normalizedAudio);
  sarvamForm.append('model', MODEL);
  sarvamForm.append('mode', mode);
  sarvamForm.append('language_code', languageCode);
  sarvamForm.append('keyterms', JSON.stringify(keytermsForLanguage(languageCode)));

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(SARVAM_STT_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey },
      body: sarvamForm,
      signal: controller.signal,
    });
    if (!response.ok) return await upstreamError(response, diagnostics);

    const responseText = await response.text();
    let parsedResult: unknown;
    try {
      parsedResult = JSON.parse(responseText);
    } catch {
      logSTTDiagnostics({
        ...diagnostics,
        http_status: response.status,
        model: MODEL,
        transcript_non_empty: false,
        request_id: response.headers.get('x-request-id'),
        detected_language_code: null,
        language_probability: null,
      });
      return jsonResponse({ error: 'Sarvam returned an unreadable transcription response. Please try again.' }, 502);
    }
    if (typeof parsedResult !== 'object' || parsedResult === null) {
      logSTTDiagnostics({
        ...diagnostics,
        http_status: response.status,
        model: MODEL,
        transcript_non_empty: false,
        request_id: response.headers.get('x-request-id'),
        detected_language_code: null,
        language_probability: null,
      });
      return jsonResponse({ error: 'Sarvam returned an unexpected transcription response. Please try again.' }, 502);
    }

    const result = parsedResult as {
      request_id?: string;
      transcript?: unknown;
      language_code?: string | null;
      language_probability?: number | null;
    };
    const transcript = typeof result.transcript === 'string' ? result.transcript.trim() : '';
    const detectedLanguageCode = typeof result.language_code === 'string' ? result.language_code : null;
    const languageProbability = typeof result.language_probability === 'number'
      && Number.isFinite(result.language_probability)
      && result.language_probability >= 0
      && result.language_probability <= 1
      ? result.language_probability
      : null;
    const requestId = typeof result.request_id === 'string'
      ? result.request_id
      : response.headers.get('x-request-id');
    logSTTDiagnostics({
      ...diagnostics,
      http_status: response.status,
      model: MODEL,
      transcript_non_empty: Boolean(transcript),
      request_id: requestId,
      detected_language_code: detectedLanguageCode,
      language_probability: languageProbability,
    });
    if (!transcript) {
      return jsonResponse({
        error: 'No speech was recognized. Please speak clearly and try another recording.',
        request_id: requestId,
      }, 502);
    }
    return jsonResponse({
      success: true,
      request_id: requestId,
      transcript,
      language_code: detectedLanguageCode,
      language_probability: languageProbability,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      logSTTDiagnostics({
        ...diagnostics,
        http_status: null,
        model: MODEL,
        transcript_non_empty: false,
        request_id: null,
        detected_language_code: null,
        language_probability: null,
      });
      return jsonResponse({ error: 'The transcription request timed out.' }, 504);
    }
    logSTTDiagnostics({
      ...diagnostics,
      http_status: null,
      model: MODEL,
      transcript_non_empty: false,
      request_id: null,
      detected_language_code: null,
      language_probability: null,
    });
    return jsonResponse({ error: 'Could not communicate with Sarvam STT API. Please try again.' }, 502);
  } finally {
    clearTimeout(timeoutId);
  }
});
