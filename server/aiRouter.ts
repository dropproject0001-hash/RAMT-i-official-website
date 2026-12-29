import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

export type AiProvider = 'gemini' | 'openrouter';
export type AiModelTier = 'free' | 'paid';
export type AiModality = 'text' | 'json' | 'image' | 'pdf' | 'audio' | 'tts';
export type AiModelAvailability = 'active' | 'cooldown' | 'disabled' | 'quota_exhausted';

export type AiTaskType =
  | 'classify_file'
  | 'analyze_document'
  | 'analyze_image'
  | 'summarize_update'
  | 'extract_metadata'
  | 'generate_description'
  | 'detect_project'
  | 'chat_assistant'
  | 'tech_search'
  | 'admin_assist'
  | 'organize_uploads'
  | 'update_monitor'
  | 'update_organize'
  | 'tts_narration'
  | 'process_queued_task';

export interface AiModelRegistryEntry {
  modelId: string;
  docId: string;
  displayName: string;
  provider: AiProvider;
  tier: AiModelTier;
  modalities: AiModality[];
  contextWindow: number;
  enabled: boolean;
  priority: number;
  availabilityStatus: AiModelAvailability;
  cooldownUntilMs: number;
  successCount: number;
  failureCount: number;
  avgLatencyMs: number;
  lastSuccessAt: string;
  lastFailureAt: string;
  lastErrorCode: string;
  discoveredFromApi?: boolean;
}

export interface AiRoutingSettings {
  paidFallbackEnabled: boolean;
  openRouterFallbackEnabled: boolean;
  autoAttachConfidenceThreshold: number;
  cooldownSeconds: number;
  maxRetriesPerModel: number;
  autoPublishVisualUpdates: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface AiRoutingLogEntry {
  id: string;
  taskId: string;
  taskType: AiTaskType;
  provider: string;
  modelId: string;
  selectionReason: string;
  fallbackChain: string[];
  retryCount: number;
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
  outcome: 'success' | 'failed' | 'queued';
  errorCode: string;
  errorMessage: string;
  actorUid: string;
  createdAt: string;
}

export interface AiProcessingQueueJob {
  jobId: string;
  taskType: AiTaskType;
  projectId: string;
  fileId: string;
  payloadJson: string;
  status: 'queued' | 'processing' | 'completed' | 'failed_non_ai' | 'cancelled';
  retryCount: number;
  maxRetries: number;
  nextAttemptAtMs: number;
  lastError: string;
  assignedModelId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RouterInteractionRequest {
  taskType: AiTaskType;
  actorUid: string;
  requiredModalities: AiModality[];
  input: unknown;
  systemInstruction?: string;
  responseFormat?: Record<string, unknown>;
  generationConfig?: Record<string, unknown>;
  useBetaClient?: boolean;
  projectId?: string;
  fileId?: string;
  queueOnExhaustion?: boolean;
  queuePayload?: Record<string, unknown>;
}

export interface RouterExecutionSuccess {
  ok: true;
  outputText: string;
  outputAudio?: { data?: string; mime_type?: string };
  modelId: string;
  provider: string;
  selectionReason: string;
  fallbackChain: string[];
  retryCount: number;
  latencyMs: number;
  logEntry: AiRoutingLogEntry;
}

export interface RouterExecutionQueued {
  ok: false;
  queued: true;
  code: 'FREE_TIER_EXHAUSTED' | 'AI_UNAVAILABLE' | 'ALL_FREE_MODELS_COOLDOWN';
  message: string;
  fallbackChain: string[];
  queueJob?: AiProcessingQueueJob;
  logEntry: AiRoutingLogEntry;
}

export type RouterExecutionResult = RouterExecutionSuccess | RouterExecutionQueued;

export interface AiErrorClassification {
  isQuotaOrRateLimit: boolean;
  isTransientOutage: boolean;
  isModelNotFound: boolean;
  isPaidRequired: boolean;
  isAuthError?: boolean;
  code: string;
  message: string;
}

export function sanitizeModelDocId(modelId: string): string {
  return modelId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'model_unknown';
}

export function classifyAiError(err: unknown): AiErrorClassification {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown AI error');
  const lower = raw.toLowerCase();
  const status = (err as { status?: number; code?: number })?.status || (err as { code?: number })?.code;

  const isAuthError =
    status === 401 ||
    status === 403 ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized') ||
    lower.includes('user not found');

  const isQuotaOrRateLimit =
    status === 429 ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests');

  const isPaidRequired =
    status === 402 ||
    lower.includes('insufficient credits') ||
    lower.includes('billing') ||
    lower.includes('paid tier') ||
    lower.includes('upgrade to paid');

  const isModelNotFound =
    status === 404 ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('no endpoints found') ||
    lower.includes('not supported');

  const isTransientOutage =
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('unavailable') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('overloaded');

  const code = isAuthError
    ? 'AUTH_INVALID_KEY'
    : isQuotaOrRateLimit
      ? 'RATE_LIMIT_429'
      : isPaidRequired
        ? 'PAID_TIER_REQUIRED'
        : isModelNotFound
          ? 'MODEL_UNAVAILABLE_404'
          : isTransientOutage
            ? 'SERVICE_UNAVAILABLE_503'
            : 'AI_EXECUTION_ERROR';

  return {
    isQuotaOrRateLimit,
    isTransientOutage,
    isModelNotFound,
    isPaidRequired,
    isAuthError,
    code,
    message: raw.slice(0, 360),
  };
}

// Prohibited / retiring models must NEVER be registered or routed.
const PROHIBITED_MODEL_IDS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'lyria-realtime-exp',
]);

// Known verified Gemini Free-Tier models first, followed by admin-gated Paid models (disabled & blocked by default).
export const DEFAULT_GEMINI_REGISTRY: AiModelRegistryEntry[] = [
  {
    modelId: 'gemini-helium',
    docId: sanitizeModelDocId('gemini-helium'),
    displayName: 'Gemini 4 Flash (Helium)',
    provider: 'gemini',
    tier: 'free',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 1_000_000,
    enabled: true,
    priority: 1,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-3.5-flash-lite',
    docId: sanitizeModelDocId('gemini-3.5-flash-lite'),
    displayName: 'Gemini 3.5 Flash Lite',
    provider: 'gemini',
    tier: 'free',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 1_000_000,
    enabled: true,
    priority: 2,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-4-hydrogen',
    docId: sanitizeModelDocId('gemini-4-hydrogen'),
    displayName: 'Gemini 4 Hydrogen',
    provider: 'gemini',
    tier: 'free',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 1_000_000,
    enabled: true,
    priority: 3,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-3.8-flash-lite-tts',
    docId: sanitizeModelDocId('gemini-3.8-flash-lite-tts'),
    displayName: 'Gemini 3.8 Flash Lite TTS',
    provider: 'gemini',
    tier: 'free',
    modalities: ['tts', 'audio'],
    contextWindow: 64_000,
    enabled: true,
    priority: 4,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-4-neon',
    docId: sanitizeModelDocId('gemini-4-neon'),
    displayName: 'Gemini 4 Pro (Neon) [Paid Tier]',
    provider: 'gemini',
    tier: 'paid',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 2_000_000,
    enabled: false,
    priority: 20,
    availabilityStatus: 'disabled',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-4-argon',
    docId: sanitizeModelDocId('gemini-4-argon'),
    displayName: 'Gemini 4 Argon [Paid Tier]',
    provider: 'gemini',
    tier: 'paid',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 2_000_000,
    enabled: false,
    priority: 21,
    availabilityStatus: 'disabled',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'gemini-4-carbon',
    docId: sanitizeModelDocId('gemini-4-carbon'),
    displayName: 'Gemini 4 Carbon [Paid Tier]',
    provider: 'gemini',
    tier: 'paid',
    modalities: ['text', 'json', 'image', 'pdf'],
    contextWindow: 2_000_000,
    enabled: false,
    priority: 22,
    availabilityStatus: 'disabled',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
];

// Default OpenRouter Free Vision-capable models + automatic free meta-router fallback chain.
export const DEFAULT_OPENROUTER_REGISTRY: AiModelRegistryEntry[] = [
  {
    modelId: 'nvidia/nemotron-3.5-super-vl:free',
    docId: sanitizeModelDocId('nvidia/nemotron-3.5-super-vl:free'),
    displayName: 'Nemotron 3.5 Super VL (Free Vision)',
    provider: 'openrouter',
    tier: 'free',
    modalities: ['text', 'json', 'image'],
    contextWindow: 1_000_000,
    enabled: true,
    priority: 10,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'google/gemma-4-31b-it:free',
    docId: sanitizeModelDocId('google/gemma-4-31b-it:free'),
    displayName: 'Gemma 4 31B IT (Free Vision)',
    provider: 'openrouter',
    tier: 'free',
    modalities: ['text', 'json', 'image'],
    contextWindow: 262_144,
    enabled: true,
    priority: 11,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'google/gemma-4-26b-a4b-it:free',
    docId: sanitizeModelDocId('google/gemma-4-26b-a4b-it:free'),
    displayName: 'Gemma 4 26B A4B IT (Free Vision)',
    provider: 'openrouter',
    tier: 'free',
    modalities: ['text', 'json', 'image'],
    contextWindow: 262_144,
    enabled: true,
    priority: 12,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    docId: sanitizeModelDocId('nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'),
    displayName: 'Nemotron 3 Nano Omni 30B (Free Vision)',
    provider: 'openrouter',
    tier: 'free',
    modalities: ['text', 'json', 'image'],
    contextWindow: 256_000,
    enabled: true,
    priority: 13,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
  {
    modelId: 'openrouter/free',
    docId: sanitizeModelDocId('openrouter/free'),
    displayName: 'OpenRouter Free Auto-Router',
    provider: 'openrouter',
    tier: 'free',
    modalities: ['text', 'json', 'image'],
    contextWindow: 262_144,
    enabled: true,
    priority: 14,
    availabilityStatus: 'active',
    cooldownUntilMs: 0,
    successCount: 0,
    failureCount: 0,
    avgLatencyMs: 0,
    lastSuccessAt: '',
    lastFailureAt: '',
    lastErrorCode: '',
  },
];

export const DEFAULT_AI_ROUTING_SETTINGS: AiRoutingSettings = {
  paidFallbackEnabled: false,
  openRouterFallbackEnabled: true,
  autoAttachConfidenceThreshold: 80,
  cooldownSeconds: 90,
  maxRetriesPerModel: 1,
  autoPublishVisualUpdates: false,
  updatedBy: 'system',
  updatedAt: new Date().toISOString(),
};

export interface GeminiClientAdapter {
  callInteraction: (params: {
    model: string;
    input: unknown;
    systemInstruction?: string;
    responseFormat?: Record<string, unknown>;
    generationConfig?: Record<string, unknown>;
    useBetaClient?: boolean;
  }) => Promise<{
    outputText: string;
    outputAudio?: { data?: string; mime_type?: string };
    promptTokens?: number;
    outputTokens?: number;
  }>;
  listAvailableModelIds?: () => Promise<string[]>;
}

export function createLiveGeminiAdapter(apiKey?: string): GeminiClientAdapter | null {
  const key = (apiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;

  const stdClient = new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  const betaClient = new GoogleGenAI({
    apiKey: key,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  return {
    async callInteraction(params) {
      const client = params.useBetaClient ? betaClient : stdClient;
      const interaction = await (client.interactions.create as unknown as (arg: Record<string, unknown>) => Promise<{
        output_text?: string;
        output_audio?: { data?: string; mime_type?: string };
        usage?: { input_tokens?: number; output_tokens?: number };
      }>)({
        model: params.model,
        input: params.input,
        store: false,
        ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
        ...(params.responseFormat ? { response_format: params.responseFormat } : {}),
        ...(params.generationConfig ? { generation_config: params.generationConfig } : {}),
      });

      return {
        outputText: interaction.output_text || '',
        outputAudio: interaction.output_audio,
        promptTokens: interaction.usage?.input_tokens || 0,
        outputTokens: interaction.usage?.output_tokens || 0,
      };
    },
    async listAvailableModelIds() {
      const collected: string[] = [];
      try {
        const pager = await stdClient.models.list({ config: { pageSize: 50 } });
        for await (const m of pager as AsyncIterable<{ name?: string }>) {
          if (m?.name) {
            const cleaned = m.name.replace(/^models\//, '').trim();
            if (cleaned) collected.push(cleaned);
          }
          if (collected.length >= 40) break;
        }
      } catch {
        // Non-fatal discovery fallback to verified default registry
      }
      return collected;
    },
  };
}

export interface DiscoveredOpenRouterModel {
  id: string;
  name: string;
  contextWindow: number;
  isFree: boolean;
  supportsImage: boolean;
}

export interface OpenRouterClientAdapter {
  callInteraction: GeminiClientAdapter['callInteraction'];
  listAvailableModels?: () => Promise<DiscoveredOpenRouterModel[]>;
}

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

type OpenRouterContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface OpenRouterMessage {
  role: 'system' | 'user';
  content: string | OpenRouterContentPart[];
}

export function buildOpenRouterMessages(input: unknown, systemInstruction?: string): OpenRouterMessage[] {
  const messages: OpenRouterMessage[] = [];
  const sys = (systemInstruction || '').trim();
  if (sys) {
    messages.push({ role: 'system', content: sys });
  }

  if (typeof input === 'string') {
    messages.push({ role: 'user', content: input });
    return messages;
  }

  if (Array.isArray(input)) {
    const parts: OpenRouterContentPart[] = [];
    for (const block of input) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; text?: string; mime_type?: string; data?: string };
      if (b.type === 'text' && typeof b.text === 'string') {
        parts.push({ type: 'text', text: b.text });
      } else if (b.type === 'image' && typeof b.data === 'string' && b.data.length > 0) {
        const mime =
          b.mime_type === 'image/png' || b.mime_type === 'image/webp' || b.mime_type === 'image/jpeg'
            ? b.mime_type
            : 'image/jpeg';
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${mime};base64,${b.data}` },
        });
      }
    }
    if (parts.length === 0) {
      messages.push({ role: 'user', content: JSON.stringify(input) });
    } else if (parts.every((p) => p.type === 'text')) {
      messages.push({
        role: 'user',
        content: parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n\n'),
      });
    } else {
      messages.push({ role: 'user', content: parts });
    }
    return messages;
  }

  messages.push({ role: 'user', content: JSON.stringify(input ?? '') });
  return messages;
}

function getSafeOpenRouterReferer(): string | undefined {
  const raw = (process.env.APP_URL || '').trim();
  if (!raw || raw === 'MY_APP_URL') return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractOpenRouterText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

function isFreeOpenRouterPricing(pricing?: { prompt?: string | number; completion?: string | number }): boolean {
  if (!pricing) return false;
  const p = Number(pricing.prompt);
  const c = Number(pricing.completion);
  return Number.isFinite(p) && Number.isFinite(c) && p === 0 && c === 0;
}

export function createLiveOpenRouterAdapter(
  apiKey?: string,
  fetchFn: typeof fetch = fetch,
): OpenRouterClientAdapter | null {
  const key = (apiKey || process.env.OPENROUTER_API_KEY || '').trim();
  if (!key || key === 'MY_OPENROUTER_API_KEY') return null;

  const referer = getSafeOpenRouterReferer();

  const buildHeaders = (withAuth: boolean): Record<string, string> => ({
    ...(withAuth ? { Authorization: `Bearer ${key}` } : {}),
    'Content-Type': 'application/json',
    ...(referer ? { 'HTTP-Referer': referer } : {}),
    'X-Title': 'RAMTi Innovation Hub',
  });

  async function postCompletion(bodyPayload: Record<string, unknown>) {
    const resp = await fetchFn(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: buildHeaders(true),
      body: JSON.stringify(bodyPayload),
      signal: AbortSignal.timeout(45_000),
    });

    const json = (await resp.json().catch(() => ({}))) as {
      error?: { message?: string; code?: number };
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    if (!resp.ok) {
      const msg = (json?.error?.message || `OpenRouter HTTP ${resp.status}`).replaceAll(key, '[REDACTED]');
      const err = new Error(msg) as Error & { status?: number };
      err.status = resp.status;
      throw err;
    }

    const outputText = extractOpenRouterText(json?.choices?.[0]?.message?.content);
    if (!outputText) {
      const err = new Error('OpenRouter returned an empty response body.') as Error & { status?: number };
      err.status = 502;
      throw err;
    }

    return {
      outputText,
      promptTokens: Number(json?.usage?.prompt_tokens || 0),
      outputTokens: Number(json?.usage?.completion_tokens || 0),
    };
  }

  return {
    async callInteraction(params) {
      const wantsJson = params.responseFormat?.mime_type === 'application/json';
      const schemaObj =
        wantsJson && params.responseFormat?.schema && typeof params.responseFormat.schema === 'object'
          ? (params.responseFormat.schema as Record<string, unknown>)
          : undefined;

      const sysWithJsonGuard = wantsJson
        ? [
            params.systemInstruction || '',
            'OUTPUT REQUIREMENT: Respond with valid JSON only (no markdown fences, no prose outside the JSON object).',
          ]
            .filter(Boolean)
            .join('\n\n')
        : params.systemInstruction;

      const messages = buildOpenRouterMessages(params.input, sysWithJsonGuard);
      const baseBody: Record<string, unknown> = {
        model: params.model,
        messages,
      };

      if (!wantsJson) {
        return postCompletion(baseBody);
      }

      // Try strict/lenient json_schema first when schema is provided; gracefully degrade to json_object or plain JSON prompt.
      const formatCandidates: Array<Record<string, unknown> | null> = schemaObj
        ? [
            {
              type: 'json_schema',
              json_schema: {
                name: 'ramti_response',
                strict: false,
                schema: schemaObj,
              },
            },
            { type: 'json_object' },
            null,
          ]
        : [{ type: 'json_object' }, null];

      let lastErr: unknown;
      for (const fmt of formatCandidates) {
        try {
          return await postCompletion({
            ...baseBody,
            ...(fmt ? { response_format: fmt } : {}),
          });
        } catch (err) {
          lastErr = err;
          const status = (err as { status?: number })?.status;
          const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
          const isSchemaUnsupported =
            status === 400 &&
            (lower.includes('response_format') ||
              lower.includes('json_schema') ||
              lower.includes('json_object') ||
              lower.includes('structured') ||
              lower.includes('schema') ||
              lower.includes('not supported'));
          if (!isSchemaUnsupported || fmt === null) {
            throw err;
          }
        }
      }
      throw lastErr;
    },

    async listAvailableModels() {
      const results: DiscoveredOpenRouterModel[] = [];
      try {
        const resp = await fetchFn(OPENROUTER_MODELS_URL, {
          method: 'GET',
          headers: buildHeaders(false),
          signal: AbortSignal.timeout(12_000),
        });
        if (!resp.ok) return results;
        const json = (await resp.json().catch(() => ({}))) as {
          data?: Array<{
            id?: string;
            name?: string;
            context_length?: number;
            pricing?: { prompt?: string | number; completion?: string | number };
            architecture?: { input_modalities?: string[]; modality?: string };
          }>;
        };
        for (const m of Array.isArray(json.data) ? json.data : []) {
          const id = typeof m?.id === 'string' ? m.id.trim() : '';
          if (!id) continue;
          const isFree = isFreeOpenRouterPricing(m.pricing);
          const inputMods = Array.isArray(m.architecture?.input_modalities)
            ? m.architecture.input_modalities.map((x) => String(x).toLowerCase())
            : [];
          const modalityStr = String(m.architecture?.modality || '').toLowerCase();
          const supportsImage = inputMods.includes('image') || modalityStr.includes('image->');
          results.push({
            id,
            name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 120) : id,
            contextWindow:
              typeof m.context_length === 'number' && Number.isFinite(m.context_length) && m.context_length > 0
                ? Math.round(m.context_length)
                : 128_000,
            isFree,
            supportsImage,
          });
        }
      } catch {
        // Non-fatal discovery fallback to default OpenRouter roster
      }
      return results;
    },
  };
}

export class GeminiModelRouter {
  private models = new Map<string, AiModelRegistryEntry>();
  private settings: AiRoutingSettings = { ...DEFAULT_AI_ROUTING_SETTINGS };
  private logs: AiRoutingLogEntry[] = [];
  private queue: AiProcessingQueueJob[] = [];
  private adapterFactory: () => GeminiClientAdapter | null;
  private openRouterAdapterFactory: () => OpenRouterClientAdapter | null;
  private nowFn: () => number;

  constructor(
    adapterFactory: () => GeminiClientAdapter | null = () => createLiveGeminiAdapter(),
    nowFn: () => number = () => Date.now(),
    openRouterAdapterFactory: () => OpenRouterClientAdapter | null = () => createLiveOpenRouterAdapter(),
  ) {
    this.adapterFactory = adapterFactory;
    this.nowFn = nowFn;
    this.openRouterAdapterFactory = openRouterAdapterFactory;
    for (const entry of [...DEFAULT_GEMINI_REGISTRY, ...DEFAULT_OPENROUTER_REGISTRY]) {
      this.models.set(entry.modelId, { ...entry, modalities: [...entry.modalities] });
    }
  }

  public getProvidersConfigured(): { gemini: boolean; openrouter: boolean } {
    return {
      gemini: Boolean(this.adapterFactory()),
      openrouter: Boolean(this.openRouterAdapterFactory()),
    };
  }

  public getSettings(): AiRoutingSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<AiRoutingSettings>, actorUid: string): AiRoutingSettings {
    const nextThreshold =
      typeof patch.autoAttachConfidenceThreshold === 'number'
        ? Math.min(100, Math.max(50, Math.round(patch.autoAttachConfidenceThreshold)))
        : this.settings.autoAttachConfidenceThreshold;
    const nextCooldown =
      typeof patch.cooldownSeconds === 'number'
        ? Math.min(3600, Math.max(10, Math.round(patch.cooldownSeconds)))
        : this.settings.cooldownSeconds;
    const nextRetries =
      typeof patch.maxRetriesPerModel === 'number'
        ? Math.min(5, Math.max(0, Math.round(patch.maxRetriesPerModel)))
        : this.settings.maxRetriesPerModel;

    this.settings = {
      paidFallbackEnabled:
        typeof patch.paidFallbackEnabled === 'boolean'
          ? patch.paidFallbackEnabled
          : this.settings.paidFallbackEnabled,
      openRouterFallbackEnabled:
        typeof patch.openRouterFallbackEnabled === 'boolean'
          ? patch.openRouterFallbackEnabled
          : this.settings.openRouterFallbackEnabled,
      autoAttachConfidenceThreshold: nextThreshold,
      cooldownSeconds: nextCooldown,
      maxRetriesPerModel: nextRetries,
      autoPublishVisualUpdates:
        typeof patch.autoPublishVisualUpdates === 'boolean'
          ? patch.autoPublishVisualUpdates
          : this.settings.autoPublishVisualUpdates,
      updatedBy: actorUid,
      updatedAt: new Date(this.nowFn()).toISOString(),
    };
    return this.getSettings();
  }

  private refreshRecoveredCooldowns(): void {
    const now = this.nowFn();
    for (const m of this.models.values()) {
      if (!m.enabled) {
        m.availabilityStatus = 'disabled';
        continue;
      }
      if ((m.availabilityStatus === 'cooldown' || m.availabilityStatus === 'quota_exhausted') && m.cooldownUntilMs <= now) {
        m.availabilityStatus = 'active';
        m.cooldownUntilMs = 0;
      }
    }
  }

  public listModels(): AiModelRegistryEntry[] {
    this.refreshRecoveredCooldowns();
    return Array.from(this.models.values())
      .map((m) => ({ ...m, modalities: [...m.modalities] }))
      .sort((a, b) => a.priority - b.priority || a.modelId.localeCompare(b.modelId));
  }

  public updateModelControl(
    modelId: string,
    patch: { enabled?: boolean; priority?: number; resetCooldown?: boolean },
  ): AiModelRegistryEntry | null {
    const entry = this.models.get(modelId);
    if (!entry) return null;

    if (typeof patch.enabled === 'boolean') {
      entry.enabled = patch.enabled;
      entry.availabilityStatus = patch.enabled ? 'active' : 'disabled';
      if (patch.enabled) entry.cooldownUntilMs = 0;
    }
    if (typeof patch.priority === 'number' && Number.isFinite(patch.priority)) {
      entry.priority = Math.min(1000, Math.max(0, Math.round(patch.priority)));
    }
    if (patch.resetCooldown) {
      entry.cooldownUntilMs = 0;
      entry.availabilityStatus = entry.enabled ? 'active' : 'disabled';
      entry.lastErrorCode = '';
    }
    return { ...entry, modalities: [...entry.modalities] };
  }

  public async discoverModels(): Promise<{
    discoveredCount: number;
    geminiDiscoveredCount: number;
    openRouterDiscoveredCount: number;
    models: AiModelRegistryEntry[];
  }> {
    let geminiDiscoveredCount = 0;
    let openRouterDiscoveredCount = 0;

    const adapter = this.adapterFactory();
    if (adapter?.listAvailableModelIds) {
      const ids = await adapter.listAvailableModelIds();
      let maxFreePrio = Math.max(
        4,
        ...Array.from(this.models.values())
          .filter((m) => m.provider === 'gemini' && m.tier === 'free')
          .map((m) => m.priority),
      );

      for (const rawId of ids) {
        const id = rawId.trim();
        if (!id || PROHIBITED_MODEL_IDS.has(id)) continue;
        if (this.models.has(id)) continue;
        if (!id.startsWith('gemini-')) continue;

        const lower = id.toLowerCase();
        // Never auto-classify heavy/paid models as free; only explicit flash-lite / flash / helium / hydrogen variants
        const looksPaidOnly =
          lower.includes('carbon') ||
          lower.includes('neon') ||
          lower.includes('argon') ||
          lower.includes('pro') ||
          lower.includes('image') ||
          lower.includes('omni') ||
          lower.includes('live') ||
          lower.includes('deep-research');
        const isFreeCandidate =
          !looksPaidOnly &&
          (lower.includes('flash-lite') || lower.includes('helium') || lower.includes('hydrogen') || lower.includes('flash'));

        const modalities: AiModality[] = lower.includes('tts')
          ? ['tts', 'audio']
          : ['text', 'json', 'image', 'pdf'];

        maxFreePrio += 1;
        this.models.set(id, {
          modelId: id,
          docId: sanitizeModelDocId(id),
          displayName: id,
          provider: 'gemini',
          tier: isFreeCandidate ? 'free' : 'paid',
          modalities,
          contextWindow: 1_000_000,
          enabled: isFreeCandidate,
          priority: isFreeCandidate ? Math.min(9, maxFreePrio) : 50 + geminiDiscoveredCount,
          availabilityStatus: isFreeCandidate ? 'active' : 'disabled',
          cooldownUntilMs: 0,
          successCount: 0,
          failureCount: 0,
          avgLatencyMs: 0,
          lastSuccessAt: '',
          lastFailureAt: '',
          lastErrorCode: '',
          discoveredFromApi: true,
        });
        geminiDiscoveredCount += 1;
      }
    }

    const openRouterAdapter = this.openRouterAdapterFactory();
    if (openRouterAdapter?.listAvailableModels) {
      const orModels = await openRouterAdapter.listAvailableModels();
      // Strictly keep ONLY zero-cost free models from discovery, prioritizing vision-capable models first.
      const freeModels = orModels
        .filter((m) => m.isFree)
        .sort((a, b) => Number(b.supportsImage) - Number(a.supportsImage) || b.contextWindow - a.contextWindow);

      let maxOrPrio = Math.max(
        14,
        ...Array.from(this.models.values())
          .filter((m) => m.provider === 'openrouter' && m.tier === 'free')
          .map((m) => m.priority),
      );

      for (const m of freeModels) {
        if (openRouterDiscoveredCount >= 20) break;
        if (this.models.has(m.id)) continue;

        const modalities: AiModality[] = m.supportsImage ? ['text', 'json', 'image'] : ['text', 'json'];
        maxOrPrio += 1;
        this.models.set(m.id, {
          modelId: m.id,
          docId: sanitizeModelDocId(m.id),
          displayName: m.name,
          provider: 'openrouter',
          tier: 'free',
          modalities,
          contextWindow: m.contextWindow,
          enabled: true,
          priority: maxOrPrio,
          availabilityStatus: 'active',
          cooldownUntilMs: 0,
          successCount: 0,
          failureCount: 0,
          avgLatencyMs: 0,
          lastSuccessAt: '',
          lastFailureAt: '',
          lastErrorCode: '',
          discoveredFromApi: true,
        });
        openRouterDiscoveredCount += 1;
      }
    }

    return {
      discoveredCount: geminiDiscoveredCount + openRouterDiscoveredCount,
      geminiDiscoveredCount,
      openRouterDiscoveredCount,
      models: this.listModels(),
    };
  }

  public getLogs(limitCount = 120): AiRoutingLogEntry[] {
    return this.logs.slice(0, limitCount);
  }

  public getQueue(limitCount = 100): AiProcessingQueueJob[] {
    return this.queue.slice(0, limitCount);
  }

  public enqueueJob(params: {
    taskType: AiTaskType;
    projectId?: string;
    fileId?: string;
    payload: Record<string, unknown>;
    createdBy: string;
    lastError: string;
    delaySeconds?: number;
  }): AiProcessingQueueJob {
    const now = this.nowFn();
    const job: AiProcessingQueueJob = {
      jobId: `qjob-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      taskType: params.taskType,
      projectId: params.projectId || '',
      fileId: params.fileId || '',
      payloadJson: JSON.stringify(params.payload).slice(0, 19500),
      status: 'queued',
      retryCount: 0,
      maxRetries: 5,
      nextAttemptAtMs: now + (params.delaySeconds ?? this.settings.cooldownSeconds) * 1000,
      lastError: params.lastError.slice(0, 380),
      assignedModelId: '',
      createdBy: params.createdBy,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    this.queue.unshift(job);
    if (this.queue.length > 200) this.queue.length = 200;
    return job;
  }

  public cancelJob(jobId: string): AiProcessingQueueJob | null {
    const job = this.queue.find((q) => q.jobId === jobId);
    if (!job) return null;
    job.status = 'cancelled';
    job.updatedAt = new Date(this.nowFn()).toISOString();
    return { ...job };
  }

  public updateQueueJob(jobId: string, patch: Partial<AiProcessingQueueJob>): AiProcessingQueueJob | null {
    const job = this.queue.find((q) => q.jobId === jobId);
    if (!job) return null;
    Object.assign(job, patch, { updatedAt: new Date(this.nowFn()).toISOString() });
    return { ...job };
  }

  public selectCandidateModels(
    requiredModalities: AiModality[],
    availableProviders?: { gemini: boolean; openrouter: boolean },
  ): AiModelRegistryEntry[] {
    this.refreshRecoveredCooldowns();
    const now = this.nowFn();
    const allowPaid = this.settings.paidFallbackEnabled === true;
    const allowOpenRouter = this.settings.openRouterFallbackEnabled !== false;

    const candidates = Array.from(this.models.values()).filter((m) => {
      if (!m.enabled) return false;
      if (m.provider === 'openrouter' && !allowOpenRouter) return false;
      if (availableProviders) {
        if (m.provider === 'gemini' && !availableProviders.gemini) return false;
        if (m.provider === 'openrouter' && !availableProviders.openrouter) return false;
      }
      if (m.tier === 'paid' && !allowPaid) return false;
      if (m.cooldownUntilMs > now) return false;
      if (PROHIBITED_MODEL_IDS.has(m.modelId)) return false;
      return requiredModalities.every((mod) => m.modalities.includes(mod));
    });

    // Ordering:
    // 1. Free-tier ALWAYS strictly ahead of Paid-tier even when paidFallbackEnabled is ON
    // 2. Within same tier, Gemini primary strictly ahead of OpenRouter fallback
    // 3. Priority ascending, then error rate & latency
    candidates.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier === 'free' ? -1 : 1;
      if (a.provider !== b.provider) return a.provider === 'gemini' ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      const errRateA = a.failureCount / Math.max(1, a.successCount + a.failureCount);
      const errRateB = b.failureCount / Math.max(1, b.successCount + b.failureCount);
      if (Math.abs(errRateA - errRateB) > 0.05) return errRateA - errRateB;
      return a.avgLatencyMs - b.avgLatencyMs;
    });

    return candidates;
  }

  private pushLog(entry: AiRoutingLogEntry): void {
    this.logs.unshift(entry);
    if (this.logs.length > 300) this.logs.length = 300;
  }

  public markCooldown(modelId: string, code: string, customCooldownSec?: number): void {
    const entry = this.models.get(modelId);
    if (!entry) return;
    const now = this.nowFn();
    const durationSec = customCooldownSec ?? this.settings.cooldownSeconds;
    entry.failureCount += 1;
    entry.lastFailureAt = new Date(now).toISOString();
    entry.lastErrorCode = code;
    entry.availabilityStatus = code === 'RATE_LIMIT_429' ? 'quota_exhausted' : 'cooldown';
    entry.cooldownUntilMs = now + durationSec * 1000;
  }

  public async executeInteraction(req: RouterInteractionRequest): Promise<RouterExecutionResult> {
    const taskId = `task-${this.nowFn().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const geminiAdapter = this.adapterFactory();
    const openRouterAdapter = this.settings.openRouterFallbackEnabled ? this.openRouterAdapterFactory() : null;
    const fallbackChain: string[] = [];

    const requiresGeminiOnly = req.requiredModalities.includes('tts') || req.requiredModalities.includes('audio');
    const usableOpenRouter = requiresGeminiOnly ? null : openRouterAdapter;

    if (!geminiAdapter && !usableOpenRouter) {
      const missingReason = requiresGeminiOnly
        ? 'GEMINI_API_KEY is required for audio/TTS generation and is not configured on the server.'
        : this.settings.openRouterFallbackEnabled
          ? 'Neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured on the server.'
          : 'GEMINI_API_KEY is not configured and OpenRouter fallback is disabled.';
      const queueJob = req.queueOnExhaustion
        ? this.enqueueJob({
            taskType: req.taskType,
            projectId: req.projectId,
            fileId: req.fileId,
            payload: req.queuePayload || {},
            createdBy: req.actorUid,
            lastError: missingReason,
          })
        : undefined;
      const logEntry: AiRoutingLogEntry = {
        id: `rlog-${crypto.randomBytes(5).toString('hex')}`,
        taskId,
        taskType: req.taskType,
        provider: 'gemini',
        modelId: 'none',
        selectionReason: missingReason.slice(0, 290),
        fallbackChain,
        retryCount: 0,
        latencyMs: 0,
        promptTokens: 0,
        outputTokens: 0,
        outcome: queueJob ? 'queued' : 'failed',
        errorCode: 'AI_KEY_UNCONFIGURED',
        errorMessage: missingReason.slice(0, 360),
        actorUid: req.actorUid,
        createdAt: new Date(this.nowFn()).toISOString(),
      };
      this.pushLog(logEntry);
      return {
        ok: false,
        queued: true,
        code: 'AI_UNAVAILABLE',
        message: missingReason,
        fallbackChain,
        queueJob,
        logEntry,
      };
    }

    const candidates = this.selectCandidateModels(req.requiredModalities, {
      gemini: Boolean(geminiAdapter),
      openrouter: Boolean(usableOpenRouter),
    });
    let totalRetries = 0;
    let lastErrorClass: AiErrorClassification = {
      isQuotaOrRateLimit: true,
      isTransientOutage: false,
      isModelNotFound: false,
      isPaidRequired: false,
      code: 'ALL_FREE_MODELS_COOLDOWN',
      message: 'All eligible Gemini and OpenRouter free-tier models are currently in cooldown or unavailable.',
    };

    if (!geminiAdapter && usableOpenRouter) {
      fallbackChain.push('gemini:KEY_UNCONFIGURED');
    }

    for (let idx = 0; idx < candidates.length; idx += 1) {
      const candidate = candidates[idx];
      const activeAdapter = candidate.provider === 'openrouter' ? usableOpenRouter : geminiAdapter;
      if (!activeAdapter) continue;

      const maxAttemptsForModel = 1 + this.settings.maxRetriesPerModel;
      let modelSucceeded = false;

      for (let attempt = 0; attempt < maxAttemptsForModel; attempt += 1) {
        if (attempt > 0) totalRetries += 1;
        const started = this.nowFn();
        try {
          const resp = await activeAdapter.callInteraction({
            model: candidate.modelId,
            input: req.input,
            systemInstruction: req.systemInstruction,
            responseFormat: req.responseFormat,
            generationConfig: req.generationConfig,
            useBetaClient: req.useBetaClient,
          });
          const latencyMs = Math.max(1, this.nowFn() - started);
          const regEntry = this.models.get(candidate.modelId);
          if (regEntry) {
            regEntry.successCount += 1;
            regEntry.avgLatencyMs =
              regEntry.avgLatencyMs > 0
                ? Math.round(regEntry.avgLatencyMs * 0.7 + latencyMs * 0.3)
                : latencyMs;
            regEntry.lastSuccessAt = new Date(this.nowFn()).toISOString();
            regEntry.availabilityStatus = 'active';
            regEntry.cooldownUntilMs = 0;
          }

          const selectionReason =
            fallbackChain.length === 0
              ? `Primary eligible ${candidate.provider} ${candidate.tier}-tier model (${candidate.modelId}) for ${req.taskType}`
              : `Auto-routed ${candidate.provider} fallback (${candidate.tier}-tier: ${candidate.modelId}) after ${fallbackChain.join(' -> ')}`;

          const logEntry: AiRoutingLogEntry = {
            id: `rlog-${crypto.randomBytes(5).toString('hex')}`,
            taskId,
            taskType: req.taskType,
            provider: candidate.provider,
            modelId: candidate.modelId,
            selectionReason: selectionReason.slice(0, 290),
            fallbackChain: fallbackChain.slice(-8),
            retryCount: totalRetries,
            latencyMs,
            promptTokens: resp.promptTokens || 0,
            outputTokens: resp.outputTokens || 0,
            outcome: 'success',
            errorCode: '',
            errorMessage: '',
            actorUid: req.actorUid,
            createdAt: new Date(this.nowFn()).toISOString(),
          };
          this.pushLog(logEntry);
          modelSucceeded = true;

          return {
            ok: true,
            outputText: resp.outputText,
            outputAudio: resp.outputAudio,
            modelId: candidate.modelId,
            provider: candidate.provider,
            selectionReason,
            fallbackChain,
            retryCount: totalRetries,
            latencyMs,
            logEntry,
          };
        } catch (err) {
          lastErrorClass = classifyAiError(err);

          // Auth errors (401/403) immediately cool down the model/key without retrying
          if (lastErrorClass.isAuthError) {
            this.markCooldown(candidate.modelId, lastErrorClass.code, 300);
            fallbackChain.push(`${candidate.modelId}:${lastErrorClass.code}`);
            break;
          }

          // Paid-required errors immediately block a misclassified paid model when paidFallbackEnabled is false
          if (lastErrorClass.isPaidRequired && !this.settings.paidFallbackEnabled) {
            this.markCooldown(candidate.modelId, lastErrorClass.code, 300);
            fallbackChain.push(`${candidate.modelId}:${lastErrorClass.code}`);
            break;
          }

          // Quota / 429 / 404 immediately cools down this model & moves to next compatible free model
          if (lastErrorClass.isQuotaOrRateLimit || lastErrorClass.isModelNotFound) {
            this.markCooldown(
              candidate.modelId,
              lastErrorClass.code,
              lastErrorClass.isModelNotFound ? 600 : this.settings.cooldownSeconds,
            );
            fallbackChain.push(`${candidate.modelId}:${lastErrorClass.code}`);
            break;
          }

          // Transient 503/500/timeout: bounded jitter backoff up to maxRetriesPerModel, then cooldown & failover
          if (attempt + 1 >= maxAttemptsForModel) {
            this.markCooldown(
              candidate.modelId,
              lastErrorClass.code,
              Math.max(30, Math.round(this.settings.cooldownSeconds / 2)),
            );
            fallbackChain.push(`${candidate.modelId}:${lastErrorClass.code}`);
          } else {
            const jitterMs = 20 + Math.floor(Math.random() * 40);
            await new Promise((r) => setTimeout(r, Math.min(250, (attempt + 1) * 60 + jitterMs)));
          }
        }
      }

      if (modelSucceeded) break;
    }

    // All eligible free-tier models exhausted or in cooldown; NEVER auto-upgrade to paid models.
    const queueJob = req.queueOnExhaustion
      ? this.enqueueJob({
          taskType: req.taskType,
          projectId: req.projectId,
          fileId: req.fileId,
          payload: req.queuePayload || {},
          createdBy: req.actorUid,
          lastError: lastErrorClass.message,
        })
      : undefined;

    const lastCandidate = candidates[candidates.length - 1];
    const exhaustedLog: AiRoutingLogEntry = {
      id: `rlog-${crypto.randomBytes(5).toString('hex')}`,
      taskId,
      taskType: req.taskType,
      provider: lastCandidate?.provider || (usableOpenRouter ? 'openrouter' : 'gemini'),
      modelId: lastCandidate?.modelId || 'none_available',
      selectionReason: this.settings.paidFallbackEnabled
        ? 'All enabled Gemini and OpenRouter models unavailable; task deferred.'
        : 'All eligible free-tier Gemini and OpenRouter models exhausted/cooldown; Paid Fallback OFF -> task queued cleanly.',
      fallbackChain: fallbackChain.slice(-8),
      retryCount: totalRetries,
      latencyMs: 0,
      promptTokens: 0,
      outputTokens: 0,
      outcome: queueJob ? 'queued' : 'failed',
      errorCode: lastErrorClass.code,
      errorMessage: lastErrorClass.message,
      actorUid: req.actorUid,
      createdAt: new Date(this.nowFn()).toISOString(),
    };
    this.pushLog(exhaustedLog);

    return {
      ok: false,
      queued: true,
      code: lastErrorClass.isQuotaOrRateLimit ? 'FREE_TIER_EXHAUSTED' : 'ALL_FREE_MODELS_COOLDOWN',
      message: queueJob
        ? 'Free-tier capacity across Gemini and OpenRouter is temporarily saturated. Your files are saved safely and AI classification was queued for recovery (Paid Fallback OFF).'
        : 'Free-tier AI models (Gemini & OpenRouter) are temporarily busy or cooling down. Paid fallback is disabled.',
      fallbackChain,
      queueJob,
      logEntry: exhaustedLog,
    };
  }
}

/**
 * Provider-Independent AI Adapter Interface (Module 8 Part H).
 * Every high-level project/file/update operation consumes this standard contract
 * rather than coupling features to a raw Gemini SDK model string.
 */
export interface FileClassificationInput {
  originalFilename: string;
  fileExtension: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  previewTextSnippet?: string;
  imageBase64?: string;
  imageMimeType?: 'image/jpeg' | 'image/png' | 'image/webp';
  preferredProjectId?: string;
  projects: Array<{
    id: string;
    title: string;
    categoryName?: string;
    versionLabel?: string;
    shortDescription?: string;
  }>;
  existingSha256List?: Array<{ fileId: string; projectId: string; sha256: string; originalFilename: string }>;
  actorUid: string;
}

export interface FileClassificationOutput {
  formatSummary: string;
  probableProjectId: string;
  projectMatchConfidence: number;
  category:
    | 'firmware'
    | 'binary_ecu'
    | 'diagnostics'
    | 'documentation'
    | 'media_screenshot'
    | 'media_video'
    | 'software_build'
    | 'archive'
    | 'general';
  suggestedFilename: string;
  extractedVersion: string;
  duplicateOfFileId: string;
  conciseDescription: string;
  recommendedDestination: string;
  rationale: string;
  shouldAutoAttach: boolean;
  requiresAdminApproval: boolean;
  isBinaryProtected: boolean;
  visualAlbumEligible: boolean;
  aiRoutedModelId: string;
  aiRoutedProvider?: AiProvider | 'queued' | 'deterministic';
  aiQueued: boolean;
  queueJob?: AiProcessingQueueJob;
  routingSelectionReason: string;
}

const BINARY_PROTECTED_EXTENSIONS = new Set(['bin', 'dat', 'hex', 'zip', 'tar', 'gz', '7z', 'rar', 'rom', 'ecu', 's19', 'ori', 'mod']);
const VISUAL_MEDIA_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov']);

export function deterministicNonAiClassify(
  input: FileClassificationInput,
  confidenceThreshold: number,
): Omit<FileClassificationOutput, 'aiRoutedModelId' | 'aiQueued' | 'queueJob' | 'routingSelectionReason'> {
  const ext = input.fileExtension.toLowerCase().replace(/^\./, '');
  const lowerName = input.originalFilename.toLowerCase();
  const mime = input.mimeType.toLowerCase();

  const dup = (input.existingSha256List || []).find((f) => f.sha256 === input.sha256);
  const isBinaryProtected = BINARY_PROTECTED_EXTENSIONS.has(ext);
  const isVisual = mime.startsWith('image/') || mime.startsWith('video/') || VISUAL_MEDIA_EXTENSIONS.has(ext);

  let category: FileClassificationOutput['category'] = 'general';
  if (ext === 'bin' || ext === 'dat' || ext === 'hex' || ext === 'ori' || ext === 'ecu') category = 'binary_ecu';
  else if (ext === 'zip' || ext === '7z' || ext === 'rar' || ext === 'tar' || ext === 'gz') category = 'archive';
  else if (mime.startsWith('image/')) category = 'media_screenshot';
  else if (mime.startsWith('video/')) category = 'media_video';
  else if (ext === 'pdf' || ext === 'doc' || ext === 'docx' || ext === 'md' || ext === 'txt' || mime.includes('pdf')) category = 'documentation';
  else if (ext === 'exe' || ext === 'msi' || ext === 'apk' || ext === 'dmg') category = 'software_build';
  else if (ext === 'log' || ext === 'csv' || ext === 'json') category = 'diagnostics';

  const versionMatch = input.originalFilename.match(/v?\d+\.\d+(?:\.\d+)?(?:[-_][a-zA-Z0-9]+)?/i);
  const extractedVersion = versionMatch ? versionMatch[0] : '';

  let bestProject = input.projects.find((p) => p.id === input.preferredProjectId) || input.projects[0];
  let confidence = input.preferredProjectId ? 86 : 45;

  if (!input.preferredProjectId) {
    for (const p of input.projects) {
      const tokens = p.title.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
      const hits = tokens.filter((t) => lowerName.includes(t));
      if (hits.length >= 2) {
        bestProject = p;
        confidence = 84;
        break;
      }
      if (hits.length === 1 && confidence < 68) {
        bestProject = p;
        confidence = 68;
      }
    }
  }

  const requiresAdminApproval =
    Boolean(dup) ||
    isBinaryProtected ||
    confidence < confidenceThreshold ||
    category === 'documentation';

  return {
    formatSummary: `${ext ? ext.toUpperCase() : 'FILE'} (${input.mimeType || 'application/octet-stream'})`,
    probableProjectId: bestProject?.id || '',
    projectMatchConfidence: confidence,
    category,
    suggestedFilename: input.originalFilename,
    extractedVersion,
    duplicateOfFileId: dup?.fileId || '',
    conciseDescription: `Uploaded artifact ${input.originalFilename}${extractedVersion ? ` (${extractedVersion})` : ''} categorized as ${category}.`,
    recommendedDestination: bestProject ? `${bestProject.title} / ${category}` : `Unassigned / ${category}`,
    rationale: dup
      ? `Exact SHA-256 duplicate of ${dup.originalFilename}; flagged for Admin confirmation.`
      : isBinaryProtected
        ? 'Binary/archive firmware format preserved bit-exact and routed for admin verification.'
        : 'Classified deterministically while awaiting or bypassing AI enrichment.',
    shouldAutoAttach: !requiresAdminApproval && confidence >= confidenceThreshold && Boolean(bestProject),
    requiresAdminApproval,
    isBinaryProtected,
    visualAlbumEligible: isVisual && !isBinaryProtected,
  };
}

export class RamtAiProviderService {
  public readonly router: GeminiModelRouter;

  constructor(router: GeminiModelRouter) {
    this.router = router;
  }

  public async classifyFile(input: FileClassificationInput): Promise<FileClassificationOutput> {
    const threshold = this.router.getSettings().autoAttachConfidenceThreshold;
    const baseDeterministic = deterministicNonAiClassify(input, threshold);

    const blocks: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [
      {
        type: 'text',
        text: JSON.stringify({
          originalFilename: input.originalFilename,
          fileExtension: input.fileExtension,
          mimeType: input.mimeType,
          fileSize: input.fileSize,
          sha256: input.sha256,
          preferredProjectId: input.preferredProjectId || '',
          duplicateDetectedByChecksum: Boolean(baseDeterministic.duplicateOfFileId),
          duplicateOfFileId: baseDeterministic.duplicateOfFileId,
          previewTextSnippet: (input.previewTextSnippet || '').slice(0, 2500),
          candidateProjects: input.projects.slice(0, 40),
        }),
      },
    ];

    const modalities: AiModality[] = ['text', 'json'];
    if (input.imageBase64 && input.imageMimeType) {
      modalities.push('image');
      blocks.push({
        type: 'image',
        mime_type: input.imageMimeType,
        data: input.imageBase64,
      });
    }

    const result = await this.router.executeInteraction({
      taskType: 'classify_file',
      actorUid: input.actorUid,
      requiredModalities: modalities,
      projectId: input.preferredProjectId || baseDeterministic.probableProjectId,
      input: blocks,
      queueOnExhaustion: true,
      queuePayload: {
        originalFilename: input.originalFilename,
        fileExtension: input.fileExtension,
        mimeType: input.mimeType,
        fileSize: input.fileSize,
        sha256: input.sha256,
        preferredProjectId: input.preferredProjectId || '',
      },
      systemInstruction: [
        'You are the RAMT Project File Classification Engine.',
        'Analyze the file metadata, optional snippet/image, and project catalog.',
        'CRITICAL RULES:',
        '- NEVER modify or claim to rename the original file on storage; only provide "suggestedFilename".',
        '- NEVER invent project names or IDs; "probableProjectId" MUST be one of candidateProjects[].id or "" if uncertain.',
        '- Binary/ECU files (.bin, .dat, .hex, .zip, .ecu) are sensitive: describe safely and never fabricate calibration contents.',
        '- Score "projectMatchConfidence" 0..100 honestly; use <= 65 when ambiguous.',
      ].join('\n'),
      responseFormat: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            formatSummary: { type: 'string' },
            probableProjectId: { type: 'string' },
            projectMatchConfidence: { type: 'integer' },
            category: {
              type: 'string',
              enum: [
                'firmware',
                'binary_ecu',
                'diagnostics',
                'documentation',
                'media_screenshot',
                'media_video',
                'software_build',
                'archive',
                'general',
              ],
            },
            suggestedFilename: { type: 'string' },
            extractedVersion: { type: 'string' },
            conciseDescription: { type: 'string' },
            recommendedDestination: { type: 'string' },
            rationale: { type: 'string' },
          },
          required: [
            'formatSummary',
            'probableProjectId',
            'projectMatchConfidence',
            'category',
            'suggestedFilename',
            'extractedVersion',
            'conciseDescription',
            'recommendedDestination',
            'rationale',
          ],
        },
      },
    });

    if (!result.ok) {
      return {
        ...baseDeterministic,
        aiRoutedModelId: 'queued',
        aiRoutedProvider: 'queued',
        aiQueued: true,
        queueJob: result.queueJob,
        routingSelectionReason: result.message,
      };
    }

    try {
      const cleaned = result.outputText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleaned) as Partial<FileClassificationOutput>;
      const validIds = new Set(input.projects.map((p) => p.id));
      const pickedProjectId =
        parsed.probableProjectId && validIds.has(parsed.probableProjectId)
          ? parsed.probableProjectId
          : baseDeterministic.probableProjectId;
      const confidence =
        typeof parsed.projectMatchConfidence === 'number'
          ? Math.min(100, Math.max(0, Math.round(parsed.projectMatchConfidence)))
          : baseDeterministic.projectMatchConfidence;
      const safeCategory = parsed.category || baseDeterministic.category;

      const requiresAdminApproval =
        Boolean(baseDeterministic.duplicateOfFileId) ||
        baseDeterministic.isBinaryProtected ||
        confidence < threshold ||
        !pickedProjectId ||
        safeCategory === 'documentation';

      return {
        formatSummary: (parsed.formatSummary || baseDeterministic.formatSummary).slice(0, 120),
        probableProjectId: pickedProjectId,
        projectMatchConfidence: input.preferredProjectId ? Math.max(confidence, threshold) : confidence,
        category: safeCategory,
        suggestedFilename: (parsed.suggestedFilename || baseDeterministic.suggestedFilename).slice(0, 250),
        extractedVersion: (parsed.extractedVersion || baseDeterministic.extractedVersion).slice(0, 60),
        duplicateOfFileId: baseDeterministic.duplicateOfFileId,
        conciseDescription: (parsed.conciseDescription || baseDeterministic.conciseDescription).slice(0, 900),
        recommendedDestination: (parsed.recommendedDestination || baseDeterministic.recommendedDestination).slice(0, 180),
        rationale: (parsed.rationale || baseDeterministic.rationale).slice(0, 750),
        shouldAutoAttach: !requiresAdminApproval && Boolean(pickedProjectId),
        requiresAdminApproval,
        isBinaryProtected: baseDeterministic.isBinaryProtected,
        visualAlbumEligible: baseDeterministic.visualAlbumEligible,
        aiRoutedModelId: result.modelId,
        aiRoutedProvider: result.provider as AiProvider,
        aiQueued: false,
        routingSelectionReason: result.selectionReason,
      };
    } catch {
      return {
        ...baseDeterministic,
        aiRoutedModelId: result.modelId,
        aiRoutedProvider: result.provider as AiProvider,
        aiQueued: false,
        routingSelectionReason: `${result.selectionReason} (deterministic fallback parser)`,
      };
    }
  }

  public async summarizeProjectUpdate(params: {
    projectTitle: string;
    originalFilename: string;
    category: string;
    extractedVersion: string;
    notes?: string;
    actorUid: string;
  }) {
    const result = await this.router.executeInteraction({
      taskType: 'summarize_update',
      actorUid: params.actorUid,
      requiredModalities: ['text', 'json'],
      queueOnExhaustion: true,
      queuePayload: params,
      systemInstruction:
        'Generate a concise, factual engineering update title and technical summary based strictly on the uploaded file metadata. Never invent metrics.',
      input: JSON.stringify(params),
      responseFormat: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            proposedTitle: { type: 'string' },
            technicalSummary: { type: 'string' },
            suggestedStage: {
              type: 'string',
              enum: ['Concept', 'In Development', 'Prototype', 'Release Candidate', 'Production', 'Maintenance'],
            },
          },
          required: ['proposedTitle', 'technicalSummary', 'suggestedStage'],
        },
      },
    });

    if (!result.ok) {
      return {
        proposedTitle: `${params.projectTitle} · ${params.originalFilename}`,
        technicalSummary: params.notes || `Uploaded ${params.originalFilename} (${params.category}).`,
        suggestedStage: 'In Development' as const,
        queued: true,
        modelId: 'queued',
        provider: 'queued',
      };
    }

    try {
      const cleaned = result.outputText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleaned) as {
        proposedTitle?: string;
        technicalSummary?: string;
        suggestedStage?: 'Concept' | 'In Development' | 'Prototype' | 'Release Candidate' | 'Production' | 'Maintenance';
      };
      return {
        proposedTitle: (parsed.proposedTitle || `${params.projectTitle} · ${params.originalFilename}`).slice(0, 160),
        technicalSummary: (parsed.technicalSummary || `Added ${params.originalFilename}`).slice(0, 1200),
        suggestedStage: parsed.suggestedStage || 'In Development',
        queued: false,
        modelId: result.modelId,
        provider: result.provider,
      };
    } catch {
      return {
        proposedTitle: `${params.projectTitle} · ${params.originalFilename}`,
        technicalSummary: `Uploaded ${params.originalFilename} (${params.category}).`,
        suggestedStage: 'In Development' as const,
        queued: false,
        modelId: result.modelId,
        provider: result.provider,
      };
    }
  }
}
