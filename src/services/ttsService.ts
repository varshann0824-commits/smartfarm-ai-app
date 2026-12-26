import { supabase } from './supabaseClient';

export interface TTSState {
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
}

type SupportedTTSLanguage = 'te-IN' | 'hi-IN' | 'en-IN';
const MAX_TTS_CHARS = 500;

// Accepts short codes, full BCP-47 codes, and full language names.
// Never silently defaults an unsupported language to English.
const LANGUAGE_ALIASES: Record<string, SupportedTTSLanguage> = {
  te: 'te-IN',
  'te-in': 'te-IN',
  telugu: 'te-IN',
  hi: 'hi-IN',
  'hi-in': 'hi-IN',
  hindi: 'hi-IN',
  en: 'en-IN',
  'en-in': 'en-IN',
  english: 'en-IN',
};

export function normalizeTTSLanguage(language: string): SupportedTTSLanguage {
  const key = language.trim().toLowerCase();
  const code = LANGUAGE_ALIASES[key];
  if (!code) {
    throw new Error(
      `TTS is not available for "${language}". Supported languages: Telugu (te-IN), Hindi (hi-IN), English (en-IN).`
    );
  }
  return code;
}

class TTSService {
  private audio: HTMLAudioElement | null = null;
  private isPlaying = false;
  private isLoading = false;
  private error: string | null = null;
  // Each request captures the current operation ID. Incrementing it makes an
  // in-flight request stale immediately when playback is stopped or replaced.
  private operationId = 0;
  private listeners: Array<(state: TTSState) => void> = [];
  private cancelPlayback: (() => void) | null = null;

  /** True while a request is in flight (loading) or audio is playing. */
  get busy(): boolean {
    return this.isLoading || this.isPlaying;
  }

  private notify(): void {
    const state: TTSState = { isPlaying: this.isPlaying, isLoading: this.isLoading, error: this.error };
    this.listeners.forEach((l) => l(state));
  }

  onStateChange(listener: (state: TTSState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  getState(): TTSState {
    return { isPlaying: this.isPlaying, isLoading: this.isLoading, error: this.error };
  }

  /** Stop any in-flight request or active playback and reset state. */
  stop(): void {
    this.operationId += 1;
    this.cancelPlayback?.();
    this.cancelPlayback = null;
    this.isPlaying = false;
    this.isLoading = false;
    this.error = null;
    this.notify();
  }

  /**
   * Generate and play TTS audio via the farm-pilot-tts Edge Function.
   * Only called on explicit user action — never automatically.
   * Rejects if another TTS operation is already in progress.
   */
  async speak(text: string, language: string): Promise<void> {
    if (this.busy) {
      throw new Error('TTS is already in progress. Please wait or stop current playback.');
    }

    const languageCode = normalizeTTSLanguage(language);
    const segments = splitTextForTTS(text);
    if (segments.length === 0) {
      throw new Error('Please provide text to convert to speech.');
    }

    const operationId = ++this.operationId;
    this.isLoading = true;
    this.error = null;
    this.isPlaying = false;
    this.notify();

    try {
      for (let index = 0; index < segments.length; index += 1) {
        const { data, error, response } = await supabase.functions.invoke('farm-pilot-tts', {
          body: {
            text: segments[index],
            language_code: languageCode,
          },
        });

        if (operationId !== this.operationId) return;
        if (error) throw new Error(await getFunctionErrorMessage(error, response));

        const audioBase64 = data?.audio_base64 as string | undefined;
        const contentType = (data?.content_type as string | undefined) || 'audio/wav';
        if (!audioBase64) throw new Error('No audio received from TTS service.');

        this.isLoading = false;
        this.isPlaying = true;
        this.error = null;
        this.notify();

        await this.playAudio(audioBase64, contentType, operationId);
        if (operationId !== this.operationId) return;

        this.isPlaying = false;
        if (index < segments.length - 1) {
          this.isLoading = true;
          this.notify();
        }
      }

      if (operationId !== this.operationId) return;
      this.isPlaying = false;
      this.isLoading = false;
      this.notify();
    } catch (err) {
      if (operationId !== this.operationId) {
        return;
      }
      this.isLoading = false;
      this.isPlaying = false;
      this.error = err instanceof Error ? err.message : 'TTS error.';
      this.notify();
      throw err;
    }
  }

  private playAudio(audioBase64: string, contentType: string, operationId: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = new Audio(`data:${contentType};base64,${audioBase64}`);
      let settled = false;

      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        if (this.audio === audio) this.audio = null;
        if (this.cancelPlayback === cancel) this.cancelPlayback = null;
      };
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (operationId !== this.operationId) resolve();
        else if (error) reject(error);
        else resolve();
      };
      const cancel = () => finish();

      this.audio = audio;
      this.cancelPlayback = cancel;
      audio.onended = () => finish();
      audio.onerror = () => finish(new Error('Audio playback failed.'));
      void audio.play().catch(() => finish(new Error('Audio playback failed.')));
    });
  }
}

function splitTextForTTS(text: string): string[] {
  const remaining = text.trim();
  if (!remaining) return [];

  const segments: string[] = [];
  let current = '';
  for (const token of remaining.split(/(\s+)/)) {
    if (Array.from(current + token).length <= MAX_TTS_CHARS) {
      current += token;
      continue;
    }

    if (current.trim()) segments.push(current.trim());
    current = '';
    for (const character of Array.from(token)) {
      if (Array.from(current + character).length > MAX_TTS_CHARS) {
        segments.push(current);
        current = '';
      }
      current += character;
    }
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

async function getFunctionErrorMessage(error: unknown, response?: Response): Promise<string> {
  const errorResponse = response ?? (
    error && typeof error === 'object' && 'context' in error
      ? (error as { context?: unknown }).context
      : undefined
  );

  if (errorResponse instanceof Response) {
    try {
      const body = await errorResponse.clone().json() as {
        error?: unknown;
        upstreamError?: unknown;
        providedLength?: unknown;
      };
      if (typeof body.error === 'string') {
        const length = typeof body.providedLength === 'number'
          ? ` (received ${body.providedLength} characters)`
          : '';
        const upstream = typeof body.upstreamError === 'string' ? ` ${body.upstreamError}` : '';
        return `${body.error}${length}${upstream}`;
      }
    } catch {
      // Fall through to the SDK error message if the response is not JSON.
    }
  }

  return error instanceof Error ? error.message : 'TTS request failed.';
}

export const ttsService = new TTSService();
