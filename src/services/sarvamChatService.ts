import { supabase } from './supabaseClient';
import type { LanguageCode } from '@/context/AppContext';

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type ChatResponseLanguage = LanguageCode | 'auto';

export async function getSarvamChatReply(
  message: string,
  language: ChatResponseLanguage,
  history: ChatHistoryMessage[],
): Promise<string> {
  const { data, error, response } = await supabase.functions.invoke('farm-pilot-llm', {
    body: { message, language, history },
  });
  if (error) throw new Error(await getFunctionErrorMessage(error, response));

  if (data?.success !== true) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Chat service returned an unexpected response. Please try again.',
    );
  }
  const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';
  if (!reply) {
    throw new Error('Chat service returned no answer. Please try again; if this continues, check the Edge Function logs.');
  }
  return reply;
}

export async function localizeDataBackedResponse(
  response: string,
  language: ChatResponseLanguage,
): Promise<string> {
  const languageName = language === 'te' ? 'Telugu' : language === 'hi' ? 'Hindi' : null;
  if (!languageName) return response;
  return getSarvamChatReply(
    `Translate the following verified SmartFarm response into ${languageName}. Translate explanatory prose and labels only. Preserve all source commodity names, mandi names, personal names, phone numbers, email addresses, URLs, dates, units, and numerical values exactly. Do not add, remove, infer, average, or alter facts. Return only the translation:\n\n${response}`,
    language,
    [],
  );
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
        request_id?: unknown;
        retryAfterSeconds?: unknown;
      };
      if (typeof body.error === 'string') {
        const requestId = typeof body.request_id === 'string' ? ` (request ${body.request_id})` : '';
        if (errorResponse.status === 429) {
          const retry = typeof body.retryAfterSeconds === 'number'
            ? ` Please try again in ${body.retryAfterSeconds} seconds.`
            : ' Please try again shortly.';
          return `${body.error}${retry}${requestId}`;
        }
        return `${body.error}${requestId}`;
      }
    } catch {
      // Use the SDK message if the Edge Function response is not JSON.
    }
  }
  return error instanceof Error ? error.message : 'Sarvam AI is unavailable. Please try again.';
}
