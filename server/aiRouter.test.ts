import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deterministicNonAiClassify,
  GeminiModelRouter,
  type GeminiClientAdapter,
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
