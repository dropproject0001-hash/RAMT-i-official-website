import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildReleaseDedupeId,
  buildSoftwareNotificationPayload,
  compareSemver,
  extractSha256FromText,
  inferChannelFromTag,
  isNewerVersion,
  isSafeHttpsUrl,
  isValidPushEndpoint,
  parseGitHubReleasePayload,
  sanitizeVersionKey,
  validateDriveManifest,
  verifyGitHubSignature,
} from './softwareUpdateHelpers.ts';

describe('softwareUpdateHelpers', () => {
  it('compares SemVer versions including prerelease precedence', () => {
    assert.ok(compareSemver('1.2.0', '1.1.9') > 0);
    assert.ok(compareSemver('v2.0.0', '1.9.9') > 0);
    assert.equal(compareSemver('1.2.0', 'v1.2.0'), 0);
    assert.ok(compareSemver('1.2.0', '1.2.0-rc.1') > 0);
    assert.ok(compareSemver('1.2.0-rc.2', '1.2.0-rc.1') > 0);
    assert.ok(compareSemver('1.2.0-rc.1', '1.2.0-beta.5') > 0);
    assert.equal(isNewerVersion('1.0.0', undefined, true), true);
    assert.equal(isNewerVersion('1.0.0', '1.0.0'), false);
    assert.equal(isNewerVersion('1.1.0', '1.0.9'), true);
  });

  it('builds deterministic release deduplication keys', () => {
    assert.equal(sanitizeVersionKey('v1.2.3-Beta.1'), '1_2_3-beta_1');
    const a = buildReleaseDedupeId('ramti-autosync', 'stable', 'v2.4.0');
    const b = buildReleaseDedupeId('ramti-autosync', 'stable', '2.4.0');
    assert.equal(a, b);
    assert.match(a, /^[a-zA-Z0-9_-]{1,128}$/);
    assert.notEqual(
      buildReleaseDedupeId('ramti-autosync', 'beta', '2.4.0'),
      a,
    );
  });

  it('verifies GitHub HMAC SHA-256 webhook signatures strictly', () => {
    const secret = 'test-webhook-secret-123';
    const body = Buffer.from(JSON.stringify({ action: 'published' }));
    const validSig = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');

    assert.equal(verifyGitHubSignature(body, validSig, secret), true);
    assert.equal(verifyGitHubSignature(body, validSig, 'wrong-secret'), false);
    assert.equal(verifyGitHubSignature(body, 'sha256=deadbeef', secret), false);
    assert.equal(verifyGitHubSignature(body, undefined, secret), false);
    assert.equal(verifyGitHubSignature(body, validSig, ''), false);
  });

  it('filters out non-release GitHub events and drafts', () => {
    assert.equal(parseGitHubReleasePayload('push', { ref: 'refs/heads/main' }).action, 'ignore');
    assert.equal(
      parseGitHubReleasePayload('release', {
        action: 'edited',
        release: { tag_name: 'v1.0.0', draft: false },
        repository: { full_name: 'org/repo' },
      }).action,
      'ignore',
    );
    assert.equal(
      parseGitHubReleasePayload('release', {
        action: 'published',
        release: { tag_name: 'v1.0.0', draft: true },
        repository: { full_name: 'org/repo' },
      }).action,
      'ignore',
    );
  });

  it('normalizes published GitHub release payloads and extracts SHA-256', () => {
    const sha = 'a'.repeat(64);
    const parsed = parseGitHubReleasePayload('release', {
      action: 'published',
      repository: { full_name: 'ramti/autosync' },
      release: {
        tag_name: 'v2.1.0-rc.1',
        draft: false,
        prerelease: true,
        html_url: 'https://github.com/ramti/autosync/releases/tag/v2.1.0-rc.1',
        published_at: '2026-12-29T10:00:00Z',
        body: `Added CAN-FD trace export.\nSHA256: ${sha}`,
        assets: [
          { browser_download_url: 'https://github.com/ramti/autosync/releases/download/v2.1.0-rc.1/app.exe' },
        ],
      },
    });
    assert.equal(parsed.action, 'process');
    assert.equal(parsed.candidate?.version, '2.1.0-rc.1');
    assert.equal(parsed.candidate?.releaseChannel, 'rc');
    assert.equal(parsed.candidate?.checksumSha256, sha);
    assert.equal(parsed.candidate?.repoOwner, 'ramti');
    assert.equal(parsed.candidate?.repoName, 'autosync');
    assert.equal(extractSha256FromText(`Checksum SHA-256: ${sha}`), sha);
    assert.equal(inferChannelFromTag('v1.0.0-beta.2', false), 'beta');
    assert.equal(inferChannelFromTag('v1.0.0', false), 'stable');
  });

  it('validates Google Drive release.json manifests strictly', () => {
    const valid = validateDriveManifest({
      softwareId: 'ramti-autosync',
      version: 'v1.4.2',
      channel: 'stable',
      releaseNotes: 'Faster USB reconnect.',
      assetFileId: '1AbCdEfGhIjKlMnOpQr',
      sha256: 'b'.repeat(64),
    });
    assert.equal(valid.valid, true);
    assert.equal(valid.manifest?.version, '1.4.2');

    const badSha = validateDriveManifest({
      softwareId: 'ramti-autosync',
      version: '1.4.2',
      channel: 'stable',
      sha256: 'not-a-sha',
    });
    assert.equal(badSha.valid, false);

    const badChannel = validateDriveManifest({
      softwareId: 'ramti-autosync',
      version: '1.4.2',
      channel: 'canary',
    });
    assert.equal(badChannel.valid, false);

    const missingId = validateDriveManifest({ version: '1.0.0' });
    assert.equal(missingId.valid, false);
  });

  it('enforces https-only URLs and push endpoints', () => {
    assert.equal(isSafeHttpsUrl('https://github.com/org/repo'), true);
    assert.equal(isSafeHttpsUrl('http://insecure.example.com'), false);
    assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc'), true);
    assert.equal(isValidPushEndpoint('http://localhost/push'), false);
  });

  it('formats concise release notification payloads with safe deep links', () => {
    const payload = buildSoftwareNotificationPayload({
      softwareId: 'ramti-autosync',
      softwareName: 'RAMTi AutoSync',
      releaseId: 'ramti-autosync__stable__2_4_0',
      version: '2.4.0',
      releaseChannel: 'stable',
      releaseNotes: '# Highlights\nImproved CAN-FD buffering.\nMore details here.',
    });
    assert.equal(payload.title, 'RAMTi AutoSync v2.4.0');
    assert.equal(payload.summary, 'Highlights');
    assert.equal(
      payload.targetUrl,
      '/software-updates?software=ramti-autosync&release=ramti-autosync__stable__2_4_0',
    );
  });
});
