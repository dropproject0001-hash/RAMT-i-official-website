import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendUniqueMessage,
  canAccessChannel,
  canUseChatHub,
  DEFAULT_SUBSCRIPTION_PLANS,
  deriveRoleFromPlan,
  formatCurrencyCents,
  getChatRoleLabel,
  getVerificationDisplayState,
  isPricingPending,
  isValidReceiptFormat,
  PANEL_DIRECTORY_PROFILES,
  partitionOnlineRoster,
  sanitizeRegisteredName,
} from './chatAndSubscriptions.ts';

test('formatCurrencyCents formats USD and PHP pricing cleanly', () => {
  assert.equal(formatCurrencyCents(0), 'Free');
  assert.equal(formatCurrencyCents(1500, 'USD'), '$15');
  assert.equal(formatCurrencyCents(2900, 'USD'), '$29');
  assert.equal(formatCurrencyCents(49900, 'PHP'), '₱499');
});

test('canUseChatHub enforces active chat subscription or staff/admin status', () => {
  assert.equal(canUseChatHub(null, false), false);
  assert.equal(canUseChatHub(null, true), true);
  assert.equal(
    canUseChatHub({ status: 'active', chatEnabled: false, memberRole: 'member' }, false),
    false,
  );
  assert.equal(
    canUseChatHub({ status: 'pending', chatEnabled: true, memberRole: 'pro_member' }, false),
    false,
  );
  assert.equal(
    canUseChatHub({ status: 'suspended', chatEnabled: true, memberRole: 'pro_member' }, false),
    false,
  );
  assert.equal(
    canUseChatHub({ status: 'active', chatEnabled: true, memberRole: 'donator' }, false),
    true,
  );
  assert.equal(
    canUseChatHub({ status: 'active', chatEnabled: false, memberRole: 'pioneer_technician' }, false),
    true,
  );
});

test('canAccessChannel enforces room access levels cleanly', () => {
  const proMember = {
    status: 'active' as const,
    chatEnabled: true,
    memberRole: 'pro_member' as const,
    planKey: 'pro_software' as const,
  };
  const basicSubscriber = {
    status: 'active' as const,
    chatEnabled: true,
    memberRole: 'subscriber' as const,
    planKey: 'free_updates' as const,
  };
  assert.equal(canAccessChannel('all_subscribers', proMember, false), true);
  assert.equal(canAccessChannel('pro_and_donators', proMember, false), true);
  assert.equal(canAccessChannel('team_and_pioneers', proMember, false), false);
  assert.equal(canAccessChannel('team_and_pioneers', proMember, true), true);
  assert.equal(canAccessChannel('pro_and_donators', basicSubscriber, false), false);
});

test('appendUniqueMessage deduplicates idempotent WebSocket + Firestore echoes', () => {
  const first = appendUniqueMessage([], {
    id: 'm1',
    clientTempId: 'tmp-1',
    channelId: 'c1',
    senderUid: 'u1',
    senderDisplayName: 'TechBench-01',
    senderRole: 'pro_member',
    body: 'Hello bench',
  });
  const duplicate = appendUniqueMessage(first, {
    id: 'm1',
    clientTempId: 'tmp-1',
    channelId: 'c1',
    senderUid: 'u1',
    senderDisplayName: 'TechBench-01',
    senderRole: 'pro_member',
    body: 'Hello bench',
  });
  assert.equal(duplicate.length, 1);
});

test('deriveRoleFromPlan, sanitizeRegisteredName, receipt validation, and roster grouping', () => {
  assert.equal(deriveRoleFromPlan('supporter'), 'donator');
  assert.equal(deriveRoleFromPlan('pro_software'), 'pro_member');
  assert.equal(sanitizeRegisteredName('  '), 'RAMTi Member');
  assert.equal(sanitizeRegisteredName('  Shop Bay 04  '), 'Shop Bay 04');
  assert.equal(isValidReceiptFormat('ramti_sub_918273abcdef_01'), true);
  assert.equal(isValidReceiptFormat('invalid'), false);
  assert.equal(getChatRoleLabel('ai_assistant'), 'RAMT AI');

  const grouped = partitionOnlineRoster([
    {
      uid: 'u1',
      registeredDisplayName: 'Sean Schultz (BMW Nerd)',
      memberRole: 'pioneer_technician',
      badgeLabel: 'PIONEER TECH',
      channelId: 'c1',
    },
    {
      uid: 'u2',
      registeredDisplayName: 'Alex Remap Pro',
      memberRole: 'pro_member',
      badgeLabel: 'PRO SOFTWARE',
      channelId: 'c1',
    },
  ]);
  assert.equal(grouped.leadershipAndPioneers.length, 1);
  assert.equal(grouped.subscribersAndMembers.length, 1);
});

test('Leadership roster, pending approval pricing, and verification status display', () => {
  const names = PANEL_DIRECTORY_PROFILES.map((p) => p.name);
  assert.deepEqual(names, [
    'Ruben Llego',
    'Dan Ong (Mine Ong)',
    'Sean Schultz (BMW Nerd)',
  ]);

  const freePlan = DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.tierKey === 'free_updates')!;
  const proPlan = DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.tierKey === 'pro_software')!;
  assert.equal(isPricingPending(freePlan), false);
  assert.equal(isPricingPending(proPlan), true);
  assert.equal(
    isPricingPending({ tierKey: 'pro_software', pricingStatus: 'approved', amountCents: 2900 }),
    false,
  );

  assert.equal(getVerificationDisplayState(null, true).kind, 'owner_verified');
  assert.equal(getVerificationDisplayState(null, false).kind, 'unverified');
  assert.equal(
    getVerificationDisplayState(
      {
        status: 'pending',
        chatEnabled: false,
        memberRole: 'pro_member',
        planKey: 'pro_software',
        registeredDisplayName: 'Marco Workshop',
        softwareLicenseRef: 'AELP-101',
      },
      false,
    ).kind,
    'pending_review',
  );
  assert.equal(
    getVerificationDisplayState(
      {
        status: 'active',
        chatEnabled: true,
        memberRole: 'pro_member',
        planKey: 'pro_software',
        registeredDisplayName: 'Marco Workshop',
      },
      false,
    ).canLiveChat,
    true,
  );
});
