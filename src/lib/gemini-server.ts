import { GoogleGenAI } from '@google/genai';

/**
 * Error thrown when no server or custom Gemini API key is configured.
 */
export class GeminiConfigurationError extends Error {
  constructor(
    message = 'The interview service is temporarily unavailable. Please try again shortly.'
  ) {
    super(message);
    this.name = 'GeminiConfigurationError';
  }
}

/**
 * Maps internal server errors to safe HTTP status codes and user-facing payloads
 * without leaking environment variables, headers, or SDK internals.
 */
export function toSafeApiError(
  error: unknown,
  fallbackMessage: string
): { status: number; body: { error: string; code: string } } {
  if (error instanceof GeminiConfigurationError) {
    return {
      status: 503,
      body: { error: error.message, code: 'SERVICE_UNAVAILABLE' },
    };
  }
  return {
    status: 500,
    body: { error: fallbackMessage, code: 'INTERNAL_ERROR' },
  };
}

/**
 * Resolves the Gemini API key from the incoming request header or environment variables.
 * Allows users to provide their own key in the web UI header (x-gemini-api-key)
 * or default to the server's GEMINI_API_KEY from .env.local.
 */
export function resolveApiKey(customApiKey?: string | null): string {
  const key = customApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    console.error(
      '[gemini-server] Missing GEMINI_API_KEY environment variable and no custom API key header provided.'
    );
    throw new GeminiConfigurationError(
      'The interview service is temporarily unavailable. Please try again shortly.'
    );
  }
  return key;
}

/**
 * Extracts the custom API key header from Next.js Request if present.
 */
export function extractApiKeyFromRequest(request: Request): string | null {
  return request.headers.get('x-gemini-api-key') || null;
}

/**
 * Initializes and returns an official GoogleGenAI client and the resolved API key.
 */
export function getGeminiClient(customApiKey?: string | null) {
  const apiKey = resolveApiKey(customApiKey);
  const client = new GoogleGenAI({ apiKey });
  return { client, apiKey };
}
