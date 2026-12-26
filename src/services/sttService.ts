import { supabase } from './supabaseClient';

export type STTStatus = 'idle' | 'requesting' | 'recording' | 'processing' | 'completed' | 'cancelled' | 'error';

export interface STTState {
  status: STTStatus;
  transcript: string | null;
  error: string | null;
  recordingSecondsRemaining: number | null;
  languageWarning?: string | null;
  detectedLanguageCode?: 'te-IN' | 'hi-IN' | 'en-IN' | null;
}

type SupportedSTTLanguage = 'te-IN' | 'hi-IN' | 'en-IN' | 'unknown';
export type STTMode = 'transcribe' | 'codemix';
const MAX_RECORDING_MS = 28_000;
const MIN_RECORDING_MS = 1_000;

const LANGUAGE_ALIASES: Record<string, SupportedSTTLanguage> = {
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

export function normalizeSTTLanguage(language: string): SupportedSTTLanguage {
  const normalized = LANGUAGE_ALIASES[language.trim().toLowerCase()];
  if (!normalized) {
    throw new Error('Sarvam transcription is available for Telugu, Hindi, and English.');
  }
  return normalized;
}

class STTService {
  private recorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private timeoutId: number | null = null;
  private countdownIntervalId: number | null = null;
  private operationId = 0;
  private recordingStartedAt = 0;
  private startPending = false;
  private transcriptionPending = false;
  private trackEndedHandler: (() => void) | null = null;
  private state: STTState = { status: 'idle', transcript: null, error: null, recordingSecondsRemaining: null };
  private listeners: Array<(state: STTState) => void> = [];

  get isSupported(): boolean {
    return typeof window !== 'undefined'
      && typeof navigator !== 'undefined'
      && Boolean(navigator.mediaDevices?.getUserMedia)
      && typeof MediaRecorder !== 'undefined';
  }

  get busy(): boolean {
    return this.startPending
      || this.transcriptionPending
      || this.state.status === 'requesting'
      || this.state.status === 'recording'
      || this.state.status === 'processing';
  }

  onStateChange(listener: (state: STTState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((item) => item !== listener);
    };
  }

  async start(language: string, mode: STTMode = 'transcribe'): Promise<void> {
    if (this.busy) throw new Error('A voice recording is already in progress.');
    if (!this.isSupported) throw new Error('Microphone recording is not supported in this browser.');

    const languageCode = normalizeSTTLanguage(language);
    if (mode === 'codemix' && languageCode === 'en-IN') {
      throw new Error('Code-mixed transcription is available for Telugu and Hindi.');
    }
    const operationId = ++this.operationId;
    this.releaseResources();
    this.startPending = true;
    this.update({ status: 'requesting', transcript: null, error: null, recordingSecondsRemaining: null });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (operationId !== this.operationId) {
        this.startPending = false;
        return;
      }
      this.startPending = false;
      const message = getMicrophoneErrorMessage(error);
      this.update({ status: 'error', transcript: null, error: message, recordingSecondsRemaining: null });
      throw new Error(message);
    }

    if (operationId !== this.operationId) {
      this.startPending = false;
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const mimeType = preferredMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      this.startPending = false;
      stream.getTracks().forEach((track) => track.stop());
      this.update({
        status: 'error',
        transcript: null,
        error: 'This browser cannot create an audio recording.',
        recordingSecondsRemaining: null,
      });
      throw new Error('This browser cannot create an audio recording.');
    }

    const chunks: Blob[] = [];
    this.stream = stream;
    this.recorder = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      if (operationId !== this.operationId) return;
      this.releaseResources();
      this.finishWithError('Audio recording failed. Please try again.');
    };
    recorder.onstop = () => {
      const durationMs = this.recordingStartedAt > 0 ? Date.now() - this.recordingStartedAt : 0;
      this.releaseResources();
      if (operationId !== this.operationId) return;
      if (this.state.status !== 'processing') return;
      if (durationMs < MIN_RECORDING_MS) {
        this.finishWithError('Recording was too short. Please speak for at least one second and try again.');
        return;
      }
      if (durationMs >= 30_000) {
        this.finishWithError('Recording exceeded Sarvam’s 30-second limit. Please try a shorter recording.');
        return;
      }
      const actualMimeType = recorder.mimeType || chunks.find((chunk) => chunk.type)?.type || '';
      const audio = new Blob(chunks, { type: actualMimeType });
      if (audio.size === 0) {
        this.finishWithError('No audio was recorded. Please try again.');
        return;
      }
      const audioFormat = getSarvamAudioFormat(audio.type);
      if (!audioFormat) {
        this.finishWithError('This browser recorded an audio format that Sarvam does not support.');
        return;
      }
      void this.transcribe(audio, audioFormat, languageCode, mode, durationMs, operationId);
    };

    this.trackEndedHandler = () => {
      if (operationId !== this.operationId || this.state.status !== 'recording') return;
      this.releaseResources();
      this.finishWithError('The microphone recording was interrupted. Please check the microphone and try again.');
    };
    stream.getTracks().forEach((track) => track.addEventListener('ended', this.trackEndedHandler!));

    try {
      recorder.start();
      this.startPending = false;
      this.recordingStartedAt = Date.now();
      this.update({
        status: 'recording',
        transcript: null,
        error: null,
        recordingSecondsRemaining: MAX_RECORDING_MS / 1000,
      });
      this.countdownIntervalId = window.setInterval(() => {
        if (this.state.status !== 'recording') return;
        const remainingMs = MAX_RECORDING_MS - (Date.now() - this.recordingStartedAt);
        const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
        if (remainingSeconds === 0) {
          this.stop();
          return;
        }
        this.update({ ...this.state, recordingSecondsRemaining: remainingSeconds });
      }, 1_000);
      this.timeoutId = window.setTimeout(() => this.stop(), MAX_RECORDING_MS);
    } catch {
      this.startPending = false;
      this.releaseResources();
      this.update({
        status: 'error',
        transcript: null,
        error: 'Could not start the audio recording.',
        recordingSecondsRemaining: null,
      });
      throw new Error('Could not start the audio recording.');
    }
  }

  stop(): void {
    if (!this.recorder || this.state.status !== 'recording') return;
    this.clearTimeout();
    this.update({ status: 'processing', transcript: null, error: null, recordingSecondsRemaining: null });
    try {
      this.recorder.stop();
    } catch {
      this.finishWithError('Could not stop the recording. Please try again.');
    }
  }

  cancel(): void {
    this.operationId += 1;
    const recorder = this.recorder;
    this.releaseResources();
    if (recorder?.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        // The recorder may already have stopped.
      }
    }
    this.update({ status: 'cancelled', transcript: null, error: null, recordingSecondsRemaining: null });
  }

  private async transcribe(
    audio: Blob,
    audioFormat: SarvamAudioFormat,
    languageCode: SupportedSTTLanguage,
    mode: STTMode,
    recordingDurationMs: number,
    operationId: number,
  ): Promise<void> {
    if (audio.size === 0) {
      this.finishWithError('No audio was recorded. Please try again.');
      return;
    }
    const formData = new FormData();
    formData.append(
      'audio',
      new File([audio], `farm-pilot-recording.${audioFormat.extension}`, { type: audioFormat.mimeType }),
    );
    formData.append('language_code', languageCode);
    formData.append('mode', mode);
    formData.append('recording_duration_ms', String(recordingDurationMs));

    this.transcriptionPending = true;
    try {
      const { data, error, response } = await supabase.functions.invoke('farm-pilot-stt', { body: formData });
      if (operationId !== this.operationId) return;
      if (error) throw new Error(await getFunctionErrorMessage(error, response));

      const transcript = typeof data?.transcript === 'string' ? data.transcript.trim() : '';
      if (!transcript) throw new Error('No speech was recognized. Please speak clearly and try another recording.');
      const detectedLanguage = typeof data?.language_code === 'string' ? data.language_code : null;
      const supportedDetectedLanguage = detectedLanguage === 'te-IN'
        || detectedLanguage === 'hi-IN'
        || detectedLanguage === 'en-IN'
        ? detectedLanguage
        : null;
      const detectedLanguageBase = supportedDetectedLanguage?.split('-')[0].toLowerCase();
      const selectedLanguageBase = languageCode.split('-')[0].toLowerCase();
      const languageWarning = detectedLanguage
        && languageCode !== 'unknown'
        && detectedLanguageBase !== selectedLanguageBase
        && !(mode === 'codemix' && detectedLanguageBase === 'en')
        ? `Sarvam detected ${detectedLanguage}, which differs from the selected ${languageCode}. Review the transcript before sending.`
        : null;
      this.update({
        status: 'completed',
        transcript,
        error: null,
        recordingSecondsRemaining: null,
        languageWarning,
        detectedLanguageCode: supportedDetectedLanguage,
      });
    } catch (error) {
      if (operationId !== this.operationId) return;
      this.finishWithError(error instanceof Error ? error.message : 'Transcription failed. Please try again.');
    } finally {
      this.transcriptionPending = false;
    }
  }

  private finishWithError(error: string): void {
    this.releaseResources();
    this.update({ status: 'error', transcript: null, error, recordingSecondsRemaining: null });
  }

  private releaseResources(): void {
    this.clearTimeout();
    if (this.countdownIntervalId !== null) {
      window.clearInterval(this.countdownIntervalId);
      this.countdownIntervalId = null;
    }
    if (this.recorder) {
      this.recorder.ondataavailable = null;
      this.recorder.onerror = null;
      this.recorder.onstop = null;
    }
    this.recorder = null;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        if (this.trackEndedHandler) track.removeEventListener('ended', this.trackEndedHandler);
        track.stop();
      });
      this.stream = null;
    }
    this.trackEndedHandler = null;
    this.recordingStartedAt = 0;
  }

  private clearTimeout(): void {
    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  private update(state: STTState): void {
    this.state = state;
    this.listeners.forEach((listener) => listener(state));
  }
}

function preferredMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
  ]
    .find((type) => MediaRecorder.isTypeSupported(type));
}

function getMicrophoneErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      return 'Microphone permission was denied. Allow microphone access and try again.';
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'No microphone was found. Connect a microphone and try again.';
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'The microphone is busy or unavailable. Check it and try again.';
    }
  }
  return 'Could not access the microphone. Check its permission and availability, then try again.';
}

interface SarvamAudioFormat {
  mimeType: string;
  extension: string;
}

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

function getSarvamAudioFormat(mimeType: string): SarvamAudioFormat | null {
  const normalizedMimeType = mimeType.split(';', 1)[0].trim().toLowerCase();
  const extension = SARVAM_AUDIO_EXTENSIONS[normalizedMimeType];
  return extension ? { mimeType: normalizedMimeType, extension } : null;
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
        upstreamStatus?: unknown;
        request_id?: unknown;
      };
      if (typeof body.error === 'string') {
        const requestId = typeof body.request_id === 'string' ? ` (request ${body.request_id})` : '';
        const status = typeof body.upstreamStatus === 'number' ? ` Sarvam HTTP ${body.upstreamStatus}.` : '';
        return `${body.error}${status}${typeof body.upstreamError === 'string' ? ` ${body.upstreamError}` : ''}${requestId}`;
      }
    } catch {
      // The SDK error message remains useful when the response is not JSON.
    }
  }
  return error instanceof Error ? error.message : 'Transcription failed. Please try again.';
}

export const sttService = new STTService();
