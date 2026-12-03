import { NextResponse } from 'next/server';
import { extractApiKeyFromRequest, resolveApiKey } from '@/lib/gemini-server';
import { PanelSeatId, ResolvedPanelistVoice } from '@/lib/types';
import {
  discoverIndianPanelistVoices,
  getFallbackPanelistVoices,
} from '@/lib/voices';
import { GoogleGenAI } from '@google/genai';

const DEFAULT_LIVE_MODEL = 'gemini-4-live';
const PREFERRED_LIVE_MODELS = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-2.5-flash-native-audio-preview-09-2025',
  'gemini-3.1-flash-live-preview',
  'gemini-2.0-flash-live-001',
  'gemini-2.0-flash-exp',
];

const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
const cachedModelsResult = new Map<
  string,
  {
    liveModels: string[];
    preferredLiveModel: string;
    voices: Record<PanelSeatId, ResolvedPanelistVoice>;
    cachedAt: number;
  }
>();

async function discoverLiveModels(client: GoogleGenAI): Promise<string[]> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listPromise = (async () => {
    const pager = await client.models.list();
    const found: string[] = [];
    for await (const m of pager) {
      const rawName = m.name || '';
      const cleanName = rawName.replace(/^models\//, '');
      const lowerName = cleanName.toLowerCase();
      if (lowerName.includes('translate') || lowerName.includes('transcribe')) {
        continue;
      }
      const modelObj = m as {
        supportedActions?: string[];
        supportedGenerationMethods?: string[];
      };
      const actions =
        modelObj.supportedActions || modelObj.supportedGenerationMethods || [];
      if (
        actions.includes('bidiGenerateContent') ||
        lowerName.includes('native-audio') ||
        lowerName.includes('flash-live') ||
        lowerName.endsWith('-live')
      ) {
        found.push(cleanName);
      }
    }
    return found;
  })();

  const timeoutPromise = new Promise<string[]>((_, reject) => {
    timer = setTimeout(() => reject(new Error('models.list timeout')), 3500);
  });

  try {
    return await Promise.race([listPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function POST(request: Request) {
  try {
    const customKey = extractApiKeyFromRequest(request);
    const apiKey = resolveApiKey(customKey);
    const cacheKey = customKey ? `custom:${apiKey}` : 'default';

    let liveModels: string[] = [];
    let preferredLiveModel = DEFAULT_LIVE_MODEL;
    let voices: Record<PanelSeatId, ResolvedPanelistVoice> =
      getFallbackPanelistVoices();

    const cached = cachedModelsResult.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < MODEL_CACHE_TTL_MS) {
      liveModels = cached.liveModels;
      preferredLiveModel = cached.preferredLiveModel;
      voices = cached.voices;
    } else {
      // Check available models supporting bidirectional content generation and Indian voices in parallel
      const client = new GoogleGenAI({
        apiKey,
        httpOptions: {
          apiVersion: apiKey.startsWith('auth_tokens/') ? 'v1alpha' : 'v1beta',
        },
      });

      const [modelsResult, voicesResult] = await Promise.allSettled([
        discoverLiveModels(client),
        discoverIndianPanelistVoices(client),
      ]);

      if (voicesResult.status === 'fulfilled') {
        voices = voicesResult.value;
      } else {
        console.warn(
          'Voice discovery failed, using classic fallback voices:',
          voicesResult.reason
        );
        voices = getFallbackPanelistVoices();
      }

      if (
        modelsResult.status === 'fulfilled' &&
        modelsResult.value.length > 0
      ) {
        liveModels = modelsResult.value;
        const matched = PREFERRED_LIVE_MODELS.find((pref) =>
          liveModels.includes(pref)
        );
        const nativeAudioFallback = liveModels.find((m) =>
          m.includes('native-audio')
        );
        preferredLiveModel = matched || nativeAudioFallback || liveModels[0];
        cachedModelsResult.set(cacheKey, {
          liveModels,
          preferredLiveModel,
          voices,
          cachedAt: Date.now(),
        });
      } else {
        if (modelsResult.status === 'rejected') {
          console.warn(
            'models.list check failed or timed out, using fallback live models:',
            modelsResult.reason
          );
        }
        liveModels = [DEFAULT_LIVE_MODEL, ...PREFERRED_LIVE_MODELS.slice(1)];
        preferredLiveModel = DEFAULT_LIVE_MODEL;
      }
    }

    return NextResponse.json({
      token: apiKey,
      isEphemeral: false,
      model: preferredLiveModel,
      liveModels: liveModels.length > 0 ? liveModels : [DEFAULT_LIVE_MODEL],
      voices,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Failed to retrieve Live session token';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function GET(request: Request) {
  return POST(request);
}
