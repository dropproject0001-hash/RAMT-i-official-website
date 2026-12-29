import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOpenRouterMessages,
  createLiveOpenRouterAdapter,
  deterministicNonAiClassify,
  GeminiModelRouter,
  type GeminiClientAdapter,
  type OpenRouterClientAdapter,
} from './aiRouter.ts';

test('GeminiModelRouter prioritizes Free-Tier and fails over cleanly on 429 rate limit without touching paid models', async () => {
  const attemptedModels: string[] = [];
  const fakeAdapter: GeminiClientAdapter = {
    async callInteraction(params) {
      attemptedModels.push(params.model);
      if (params.model === 'gemini-helium') {
        const err = new Error('429 RESOURCE_EXHAUSTED quota reached');
        (err as Error & { status?: number }).status = 429;
        throw err;
      }
      return {
        outputText: '{"ok":true,"fallback":"worked"}',
      };
    },
    async listAvailableModelIds() {
      return [];
    },
  };

  const router = new GeminiModelRouter(() => fakeAdapter);

  // Confirm paid fallback starts STRICTLY OFF
  assert.equal(router.getSettings().paidFallbackEnabled, false);

  const res = await router.executeInteraction({
    taskType: 'classify_file',
    actorUid: 'user-1',
    requiredModalities: ['text', 'json'],
    input: 'Test file metadata',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.modelId, 'gemini-3.5-flash-lite');
    assert.deepEqual(attemptedModels, ['gemini-helium', 'gemini-3.5-flash-lite']);
    const heliumState = router.listModels().find((m) => m.modelId === 'gemini-helium');
    assert.equal(heliumState?.availabilityStatus, 'quota_exhausted');
    assert.ok((heliumState?.cooldownUntilMs || 0) > Date.now());
  }
});

test('GeminiModelRouter queues task instead of invoking paid models when all free models fail and paidFallbackEnabled is false', async () => {
  const attemptedModels: string[] = [];
  const fakeAdapter: GeminiClientAdapter = {
    async callInteraction(params) {
      attemptedModels.push(params.model);
      const err = new Error('503 Service Unavailable');
      (err as Error & { status?: number }).status = 503;
      throw err;
    },
    async listAvailableModelIds() {
      return [];
    },
  };

  const router = new GeminiModelRouter(() => fakeAdapter);

  const res = await router.executeInteraction({
    taskType: 'classify_file',
    actorUid: 'user-2',
    requiredModalities: ['text', 'json'],
    input: 'Deferred task',
    queueOnExhaustion: true,
    queuePayload: { originalFilename: 'bosch_me7.bin' },
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.queued, true);
    assert.ok(res.queueJob);
    assert.equal(res.queueJob.status, 'queued');
    // Must NEVER attempt paid tier models like gemini-4-neon when paidFallbackEnabled is false
    assert.equal(attemptedModels.includes('gemini-4-neon'), false);
    assert.equal(attemptedModels.includes('gemini-4-argon'), false);
  }
});

test('GeminiModelRouter only considers paid models after explicit admin opt-in and free exhaustion', async () => {
  const attemptedModels: string[] = [];
  const fakeAdapter: GeminiClientAdapter = {
    async callInteraction(params) {
      attemptedModels.push(params.model);
      if (params.model !== 'gemini-4-neon') {
        const err = new Error('429 RESOURCE_EXHAUSTED');
        (err as Error & { status?: number }).status = 429;
        throw err;
      }
      return {
        outputText: 'paid fallback succeeded after opt-in',
      };
    },
    async listAvailableModelIds() {
      return [];
    },
  };

  const router = new GeminiModelRouter(() => fakeAdapter);
  router.updateSettings({ paidFallbackEnabled: true, maxRetriesPerModel: 0 }, 'admin-test');

  // Still blocked until the paid model itself is explicitly enabled
  const blockedRes = await router.executeInteraction({
    taskType: 'admin_assist',
    actorUid: 'admin-test',
    requiredModalities: ['text'],
    input: 'Important release check',
  });
  assert.equal(blockedRes.ok, false);

  // Now enable gemini-4-neon explicitly and verify free exhaustion -> paid fallback
  router.updateModelControl('gemini-4-neon', { enabled: true, resetCooldown: true });
  // Reset cooldowns on free models so we confirm free models are attempted BEFORE paid
  router.updateModelControl('gemini-helium', { resetCooldown: true });
  attemptedModels.length = 0;

  const res = await router.executeInteraction({
    taskType: 'admin_assist',
    actorUid: 'admin-test',
    requiredModalities: ['text'],
    input: 'Important release check',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.modelId, 'gemini-4-neon');
    assert.ok(attemptedModels.indexOf('gemini-helium') < attemptedModels.indexOf('gemini-4-neon'));
  }
});

test('deterministicNonAiClassify holds binaries and SHA-256 duplicates without altering original filename', () => {
  const binResult = deterministicNonAiClassify(
    {
      originalFilename: 'BMW_N55_Original.bin',
      fileExtension: 'bin',
      mimeType: 'application/octet-stream',
      fileSize: 2097152,
      sha256: 'c'.repeat(64),
      preferredProjectId: 'proj-remap',
      projects: [{ id: 'proj-remap', title: 'RAMTI Open Remap' }],
      actorUid: 'user-1',
    },
    82,
  );

  assert.equal(binResult.isBinaryProtected, true);
  assert.equal(binResult.requiresAdminApproval, true);
  assert.equal(binResult.shouldAutoAttach, false);
  assert.equal(binResult.visualAlbumEligible, false);
  assert.equal(binResult.suggestedFilename, 'BMW_N55_Original.bin');

  const dupResult = deterministicNonAiClassify(
    {
      originalFilename: 'harness_layout.png',
      fileExtension: 'png',
      mimeType: 'image/png',
      fileSize: 102400,
      sha256: 'd'.repeat(64),
      preferredProjectId: 'proj-lab',
      projects: [{ id: 'proj-lab', title: 'AutoElectro Lab Pro' }],
      existingSha256List: [
        {
          fileId: 'existing-file-1',
          projectId: 'proj-lab',
          sha256: 'd'.repeat(64),
          originalFilename: 'harness_layout.png',
        },
      ],
      actorUid: 'user-1',
    },
    82,
  );

  assert.equal(dupResult.duplicateOfFileId, 'existing-file-1');
  assert.equal(dupResult.requiresAdminApproval, true);
  assert.equal(dupResult.shouldAutoAttach, false);
});

test('GeminiModelRouter fails over to OpenRouter free vision model when all free Gemini models hit 429', async () => {
  const geminiAttempts: string[] = [];
  const orAttempts: string[] = [];

  const geminiAdapter: GeminiClientAdapter = {
    async callInteraction(params) {
      geminiAttempts.push(params.model);
      const err = new Error('429 RESOURCE_EXHAUSTED');
      (err as Error & { status?: number }).status = 429;
      throw err;
    },
  };
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction(params) {
      orAttempts.push(params.model);
      return { outputText: '{"ok":true,"provider":"openrouter"}' };
    },
  };

  const router = new GeminiModelRouter(() => geminiAdapter, () => Date.now(), () => openRouterAdapter);
  const res = await router.executeInteraction({
    taskType: 'organize_uploads',
    actorUid: 'admin-1',
    requiredModalities: ['text', 'json', 'image'],
    input: 'Categorize uploaded harness screenshot',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.provider, 'openrouter');
    assert.equal(res.modelId, 'nvidia/nemotron-3.5-super-vl:free');
    assert.ok(geminiAttempts.includes('gemini-helium'));
    assert.deepEqual(orAttempts, ['nvidia/nemotron-3.5-super-vl:free']);
    assert.ok(res.fallbackChain.some((entry) => entry.startsWith('gemini-helium:RATE_LIMIT_429')));
    assert.equal(geminiAttempts.includes('gemini-4-neon'), false);
  }
});

test('GeminiModelRouter routes directly to OpenRouter when GEMINI_API_KEY is missing', async () => {
  const orAttempts: string[] = [];
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction(params) {
      orAttempts.push(params.model);
      return { outputText: '{"classified":"ok"}' };
    },
  };

  const router = new GeminiModelRouter(() => null, () => Date.now(), () => openRouterAdapter);
  assert.deepEqual(router.getProvidersConfigured(), { gemini: false, openrouter: true });

  const res = await router.executeInteraction({
    taskType: 'classify_file',
    actorUid: 'admin-1',
    requiredModalities: ['text', 'json', 'image'],
    input: 'Bulk photo categorization without Gemini key',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.provider, 'openrouter');
    assert.equal(res.modelId, 'nvidia/nemotron-3.5-super-vl:free');
    assert.deepEqual(res.fallbackChain, ['gemini:KEY_UNCONFIGURED']);
    assert.deepEqual(orAttempts, ['nvidia/nemotron-3.5-super-vl:free']);
  }
});

test('openRouterFallbackEnabled=false blocks OpenRouter models and returns AI_UNAVAILABLE when Gemini is missing', async () => {
  let orCalled = false;
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction() {
      orCalled = true;
      return { outputText: 'should not run' };
    },
  };

  const router = new GeminiModelRouter(() => null, () => Date.now(), () => openRouterAdapter);
  router.updateSettings({ openRouterFallbackEnabled: false }, 'admin-1');

  const res = await router.executeInteraction({
    taskType: 'organize_uploads',
    actorUid: 'admin-1',
    requiredModalities: ['text', 'json'],
    input: 'Categorize batch',
    queueOnExhaustion: true,
    queuePayload: { count: 2 },
  });

  assert.equal(res.ok, false);
  assert.equal(orCalled, false);
  if (!res.ok) {
    assert.equal(res.code, 'AI_UNAVAILABLE');
    assert.equal(res.queued, true);
    assert.ok(res.queueJob);
  }
});

test('TTS/audio requests never route to OpenRouter even when Gemini key is missing', async () => {
  let orCalled = false;
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction() {
      orCalled = true;
      return { outputText: 'wrong' };
    },
  };

  const router = new GeminiModelRouter(() => null, () => Date.now(), () => openRouterAdapter);
  const res = await router.executeInteraction({
    taskType: 'tts_narration',
    actorUid: 'admin-1',
    requiredModalities: ['tts', 'audio'],
    input: 'Read telemetry summary aloud',
  });

  assert.equal(res.ok, false);
  assert.equal(orCalled, false);
  if (!res.ok) {
    assert.equal(res.code, 'AI_UNAVAILABLE');
    assert.match(res.message, /audio\/TTS/i);
  }
});

test('AUTH_INVALID_KEY (401) cools down failing OpenRouter model immediately without retry and fails over', async () => {
  const attempts: string[] = [];
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction(params) {
      attempts.push(params.model);
      if (params.model === 'nvidia/nemotron-3.5-super-vl:free') {
        const err = new Error('401 Unauthorized: invalid API key');
        (err as Error & { status?: number }).status = 401;
        throw err;
      }
      return { outputText: '{"recovered":true}' };
    },
  };

  const router = new GeminiModelRouter(() => null, () => Date.now(), () => openRouterAdapter);
  router.updateSettings({ maxRetriesPerModel: 2 }, 'admin-1');

  const res = await router.executeInteraction({
    taskType: 'organize_uploads',
    actorUid: 'admin-1',
    requiredModalities: ['text', 'json', 'image'],
    input: 'Test 401 cooldown',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.modelId, 'google/gemma-4-31b-it:free');
    assert.deepEqual(attempts, [
      'nvidia/nemotron-3.5-super-vl:free',
      'google/gemma-4-31b-it:free',
    ]);
    assert.ok(res.fallbackChain.includes('nvidia/nemotron-3.5-super-vl:free:AUTH_INVALID_KEY'));
    const cooled = router.listModels().find((m) => m.modelId === 'nvidia/nemotron-3.5-super-vl:free');
    assert.equal(cooled?.lastErrorCode, 'AUTH_INVALID_KEY');
    assert.ok((cooled?.cooldownUntilMs || 0) > Date.now());
  }
});

test('buildOpenRouterMessages converts text and base64 image blocks to OpenAI-compatible image_url data URIs', () => {
  const messages = buildOpenRouterMessages(
    [
      { type: 'text', text: 'Inspect this ECU pinout diagram' },
      { type: 'image', mime_type: 'image/png', data: 'iVBORw0KGgo=' },
    ],
    'Return structured JSON.',
  );

  assert.equal(messages.length, 2);
  assert.deepEqual(messages[0], { role: 'system', content: 'Return structured JSON.' });
  assert.equal(messages[1].role, 'user');
  assert.ok(Array.isArray(messages[1].content));
  assert.deepEqual(messages[1].content, [
    { type: 'text', text: 'Inspect this ECU pinout diagram' },
    { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } },
  ]);
});

test('createLiveOpenRouterAdapter downgrades json_schema -> json_object on 400, redacts API key, and strictly filters free pricing', async () => {
  const sentFormats: unknown[] = [];
  const fakeKey = 'sk-or-v1-secret-test-key-999';

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const urlStr = String(url);
    if (urlStr.endsWith('/models')) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: 'vendor/free-vision:free',
              name: 'Free Vision',
              context_length: 128000,
              pricing: { prompt: '0', completion: '0' },
              architecture: { input_modalities: ['text', 'image'] },
            },
            {
              id: 'vendor/paid-model',
              name: 'Paid Model',
              context_length: 200000,
              pricing: { prompt: '0.000001', completion: '0.000002' },
              architecture: { input_modalities: ['text', 'image'] },
            },
            {
              id: 'vendor/dynamic-router',
              name: 'Dynamic Router',
              context_length: 200000,
              pricing: { prompt: '-1', completion: '-1' },
              architecture: { input_modalities: ['text', 'image'] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const body = JSON.parse(String(init?.body || '{}')) as { model?: string; response_format?: { type?: string } };
    sentFormats.push(body.response_format?.type ?? null);

    if (body.response_format?.type === 'json_schema') {
      return new Response(
        JSON.stringify({ error: { message: 'json_schema response_format not supported by provider' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (body.model === 'bad/key-model') {
      return new Response(
        JSON.stringify({ error: { message: `Invalid token ${fakeKey}` } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        choices: [{ message: { content: '{"ok":true}' } }],
        usage: { prompt_tokens: 12, completion_tokens: 6 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const adapter = createLiveOpenRouterAdapter(fakeKey, mockFetch);
  assert.ok(adapter);

  const callRes = await adapter.callInteraction({
    model: 'nvidia/nemotron-3.5-super-vl:free',
    input: 'Test schema fallback',
    responseFormat: {
      mime_type: 'application/json',
      schema: { type: 'object', properties: { ok: { type: 'boolean' } } },
    },
  });
  assert.equal(callRes.outputText, '{"ok":true}');
  assert.deepEqual(sentFormats, ['json_schema', 'json_object']);

  await assert.rejects(
    () =>
      adapter.callInteraction({
        model: 'bad/key-model',
        input: 'Trigger secret redaction',
      }),
    (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      assert.equal(msg.includes(fakeKey), false);
      assert.ok(msg.includes('[REDACTED]'));
      return true;
    },
  );

  const models = await adapter.listAvailableModels!();
  assert.equal(models.find((m) => m.id === 'vendor/free-vision:free')?.isFree, true);
  assert.equal(models.find((m) => m.id === 'vendor/paid-model')?.isFree, false);
  assert.equal(models.find((m) => m.id === 'vendor/dynamic-router')?.isFree, false);
});

test('discoverModels only adds zero-cost free OpenRouter models (never paid or -1 pricing routers)', async () => {
  const openRouterAdapter: OpenRouterClientAdapter = {
    async callInteraction() {
      return { outputText: '{}' };
    },
    async listAvailableModels() {
      return [
        { id: 'free/text-only:free', name: 'Free Text', contextWindow: 64000, isFree: true, supportsImage: false },
        { id: 'free/vision-big:free', name: 'Free Vision', contextWindow: 256000, isFree: true, supportsImage: true },
        { id: 'paid/flagship', name: 'Paid Flagship', contextWindow: 200000, isFree: false, supportsImage: true },
      ];
    },
  };

  const router = new GeminiModelRouter(() => null, () => Date.now(), () => openRouterAdapter);
  const discovered = await router.discoverModels();
  assert.equal(discovered.openRouterDiscoveredCount, 2);
  assert.ok(discovered.models.some((m) => m.modelId === 'free/vision-big:free' && m.tier === 'free'));
  assert.ok(discovered.models.some((m) => m.modelId === 'free/text-only:free' && m.tier === 'free'));
  assert.equal(discovered.models.some((m) => m.modelId === 'paid/flagship'), false);

  const vision = discovered.models.find((m) => m.modelId === 'free/vision-big:free')!;
  const textOnly = discovered.models.find((m) => m.modelId === 'free/text-only:free')!;
  assert.ok(vision.priority < textOnly.priority);
});

