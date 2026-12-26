// Supabase Edge Function: farm-pilot-tts
//
// Server-side Sarvam Bulbul v4 Pro Text-to-Speech integration for FarmPilot.
// Converts text (with optional emotion/sound tags) into spoken audio and
// returns it in a frontend-compatible Base64 JSON format.
//
// OFFICIAL PRIVATE BETA TESTER DOCS (Sarvam Bulbul v4 Pro):
//   Endpoint   : POST https://api.sarvam.ai/text-to-speech
//   Auth header: api-subscription-key: <SARVAM_API_KEY>
//   Model      : bulbul:v4-pro  (required via TTS_MODEL secret)
//   Speaker    : Bulbul v4 voice ID (required via TTS_SPEAKER secret,
//                e.g. aparna_en_companion)
//   Text limit : 500 characters per request, emotion/sound tags included
//   Languages  : te-IN (Telugu), hi-IN (Hindi), en-IN (English) and others
//   Response   : JSON { request_id, audios: [base64-encoded WAV audio],
//                warnings?: [...] }
//   Access     : limited access — must be enabled by your Sarvam contact
//
// SECRETS (set via `supabase secrets set`, never committed):
//   SARVAM_API_KEY - required Sarvam API subscription key
//   TTS_MODEL      - required, must be bulbul:v4-pro
//   TTS_SPEAKER    - required, must be a Bulbul v4 Pro-compatible voice ID
//
// Do NOT silently fall back to Flash. Do NOT use Flash-only voices
// (kavitha_te_narration, tarun_te_narration) with the Pro model.
//
// Do not modify the existing farm-pilot chat function. This is a separate function.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_TEXT_CHARS = 500;

const SUPPORTED_LANGUAGES = ["te-IN", "hi-IN", "en-IN"];

interface TtsRequestBody {
  text?: unknown;
  language_code?: unknown;
}

interface UpstreamErrorBody {
  error?: {
    message?: string;
    code?: string | number;
    request_id?: string;
  };
  message?: string;
  request_id?: string;
}

interface TtsResult {
  request_id?: string;
  audios?: unknown[];
  warnings?: unknown[];
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

interface FetchWithTimeoutResult {
  response: Response;
  cleanup: () => void;
}

function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
): Promise<FetchWithTimeoutResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return fetch(url, { ...init, signal: controller.signal }).then(
    (response) => ({
      response,
      cleanup: () => clearTimeout(timeoutId),
    }),
  );
}

/**
 * Extract a readable error message and request_id from the Sarvam upstream
 * error response body, falling back to the raw text when it is not JSON.
 */
function parseUpstreamError(
  responseText: string,
): { message: string; request_id: string | null } {
  let parsed: UpstreamErrorBody | null = null;
  try {
    parsed = JSON.parse(responseText);
  } catch {
    // Not JSON — fall through to raw-text fallback.
  }

  const message =
    parsed?.error?.message ??
    parsed?.message ??
    (responseText.trim()
      ? responseText.slice(0, 500)
      : "Unknown upstream error.");

  const request_id =
    parsed?.error?.request_id ?? parsed?.request_id ?? null;

  return { message, request_id };
}

/**
 * Build a structured error response for a non-ok upstream response, preserving
 * the HTTP status, Sarvam error message, and request ID for debugging.
 */
// Upstream HTTP statuses that the Supabase function should preserve as-is.
const PRESERVED_UPSTREAM_STATUSES = [400, 401, 403, 422, 429, 503];

function upstreamErrorResponse(
  status: number,
  responseText: string,
): Response {
  const { message, request_id } = parseUpstreamError(responseText);
  // Preserve the relevant upstream status; use 502 for other server errors.
  const responseStatus = PRESERVED_UPSTREAM_STATUSES.includes(status)
    ? status
    : 502;
  return jsonResponse(
    {
      error: "Sarvam TTS API request failed.",
      upstreamStatus: status,
      upstreamError: message,
      request_id,
    },
    responseStatus,
  );
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // ------------------------------------------------------------------------
  // 1) Server-side credentials (Supabase Secrets only — never reach browser).
  // ------------------------------------------------------------------------
  const apiKey = Deno.env.get("SARVAM_API_KEY");
  if (!apiKey) {
    return jsonResponse(
      { error: "SARVAM_API_KEY is not configured on the server." },
      500,
    );
  }

  // TTS_MODEL is REQUIRED for the Pro model. No fallback to Flash.
  const resolvedModel = Deno.env.get("TTS_MODEL");
  if (!resolvedModel) {
    return jsonResponse(
      {
        error: "TTS_MODEL is not configured on the server.",
        detail: "Set TTS_MODEL to bulbul:v4-pro in Supabase Secrets.",
      },
      500,
    );
  }

  // Validate that the configured model is exactly bulbul:v4-pro.
  // Never silently use Flash or any other model.
  if (resolvedModel !== "bulbul:v4-pro") {
    return jsonResponse(
      {
        error: "TTS_MODEL is not configured for Bulbul v4 Pro.",
        detail: `Expected bulbul:v4-pro, got "${resolvedModel}".`,
        supportedModel: "bulbul:v4-pro",
      },
      500,
    );
  }

  // TTS_SPEAKER is REQUIRED for the Pro model. No language-based default.
  const resolvedSpeaker = Deno.env.get("TTS_SPEAKER");
  if (!resolvedSpeaker) {
    return jsonResponse(
      {
        error: "TTS_SPEAKER is not configured on the server.",
        detail: "Set TTS_SPEAKER (e.g. aparna_en_companion) in Supabase Secrets.",
      },
      500,
    );
  }

  // ------------------------------------------------------------------------
  // 2) Parse and validate the request body.
  // ------------------------------------------------------------------------
  let body: TtsRequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request." }, 400);
  }

  // Validate that the parsed JSON body is a non-null object and not an array.
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return jsonResponse({ error: "Invalid JSON request body." }, 400);
  }

  const text = isString(body.text) ? body.text.trim() : "";
  const language = isString(body.language_code)
    ? body.language_code.trim()
    : "";

  if (!text) {
    return jsonResponse(
      { error: "Please provide text to convert to speech." },
      400,
    );
  }

  // 500-character limit including emotion/sound tags (Pro contract).
  // Count Unicode code points correctly using Array.from.
  const charCount = Array.from(text).length;
  if (charCount > MAX_TEXT_CHARS) {
    return jsonResponse(
      {
        error: `Text must be at most ${MAX_TEXT_CHARS} characters (emotion/sound tags included).`,
        providedLength: charCount,
      },
      400,
    );
  }

  if (!SUPPORTED_LANGUAGES.includes(language)) {
    return jsonResponse(
      {
        error: `Unsupported language_code '${language}'. Supported: ${SUPPORTED_LANGUAGES.join(
          ", ",
        )}.`,
      },
      400,
    );
  }

  // ------------------------------------------------------------------------
  // 3) Call the Sarvam TTS API server-side (key never reaches the browser).
  //    model and speaker come exclusively from Supabase Secrets — no body
  //    override, no silent Flash fallback.
  // ------------------------------------------------------------------------
  try {
    const { response: upstream, cleanup } = await fetchWithTimeout(
      SARVAM_TTS_URL,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": apiKey,
        },
        body: JSON.stringify({
          text,
          language_code: language,
          model: resolvedModel,
          speaker: resolvedSpeaker,
        }),
      },
    );

    const responseText = await upstream.text();
    // Keep the AbortController active until the entire body has been read,
    // then release the timeout timer.
    cleanup();

    if (!upstream.ok) {
      return upstreamErrorResponse(upstream.status, responseText);
    }

    let result: TtsResult;
    try {
      result = JSON.parse(responseText);
    } catch {
      return jsonResponse(
        { error: "Sarvam TTS API returned a malformed response." },
        502,
      );
    }

    const audioBase64 =
      Array.isArray(result?.audios) && result.audios.length > 0
        ? result.audios[0]
        : null;

    if (!isString(audioBase64) || !audioBase64) {
      return jsonResponse(
        { error: "Sarvam TTS API returned no audio." },
        502,
      );
    }

    // ------------------------------------------------------------------------
    // 4) Return audio in a frontend-compatible format (Base64 WAV JSON).
    //    Preserve existing response field names: success, request_id,
    //    audio_base64, content_type, language_code, model, speaker.
    //    Include Pro-specific warnings when present.
    //    Frontend can play via: new Audio('data:audio/wav;base64,<audio_base64>')
    // ------------------------------------------------------------------------
    const responseBody: Record<string, unknown> = {
      success: true,
      request_id: result.request_id ?? null,
      audio_base64: audioBase64,
      content_type: "audio/wav",
      language_code: language,
      model: resolvedModel,
      speaker: resolvedSpeaker,
    };

    if (Array.isArray(result.warnings) && result.warnings.length > 0) {
      responseBody.warnings = result.warnings;
    }

    return jsonResponse(responseBody);
  } catch (error) {
    // AbortError = our 90-second request timeout.
    if (error instanceof Error && error.name === "AbortError") {
      return jsonResponse(
        { error: "The TTS request timed out.", code: 504 },
        504,
      );
    }
    return jsonResponse(
      {
        error: "Could not communicate with Sarvam TTS API.",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      502,
    );
  }
});
