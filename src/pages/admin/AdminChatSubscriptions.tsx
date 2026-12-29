import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  adminDeleteChatChannel,
  adminDeleteMemberSubscription,
  adminSaveChatChannel,
  adminSaveMemberSubscription,
  adminSaveSubscriptionPlan,
  adminSeedChatAndSubscriptionDefaults,
} from '../../lib/repository';
import {
  formatCurrencyCents,
  getChatRoleLabel,
  isPricingPending,
  RAMTI_SOFTWARE_PRODUCTS,
} from '../../lib/chatAndSubscriptions';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import type {
  ChatChannelAccess,
  ChatChannelRecord,
  ChatMemberRole,
  MemberSubscriptionRecord,
  PricingApprovalStatus,
  SubscriptionPlanRecord,
  SubscriptionTierKey,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface AdminChatSubscriptionsProps {
  plans: SubscriptionPlanRecord[];
  members: MemberSubscriptionRecord[];
  channels: ChatChannelRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminChatSubscriptions: React.FC<AdminChatSubscriptionsProps> = ({
  plans,
  members,
  channels,
  onRefresh,
}) => {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  // Member edit modal
  const [editingMember, setEditingMember] = useState<Partial<MemberSubscriptionRecord> | null>(null);
  const [isExistingMember, setIsExistingMember] = useState(false);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<MemberSubscriptionRecord | null>(null);

  // Plan edit modal
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanRecord | null>(null);

  // Channel edit modal
  const [editingChannel, setEditingChannel] = useState<Partial<ChatChannelRecord> | null>(null);
  const [deleteChannelTarget, setDeleteChannelTarget] = useState<ChatChannelRecord | null>(null);

  const handleSeedDefaults = async () => {
    setBusy(true);
    try {
      const res = await adminSeedChatAndSubscriptionDefaults();
      toast.success(`Synced ${res.plans} plans and ${res.channels} chat channels to Firestore.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember?.uid?.trim() || !editingMember.email?.trim() || !editingMember.registeredDisplayName?.trim()) {
      return;
    }
    setBusy(true);
    try {
      await adminSaveMemberSubscription(
        {
          uid: editingMember.uid.trim(),
          email: editingMember.email.trim().toLowerCase(),
          registeredDisplayName: editingMember.registeredDisplayName.trim(),
          softwareProduct: editingMember.softwareProduct || RAMTI_SOFTWARE_PRODUCTS[0],
          softwareLicenseRef: editingMember.softwareLicenseRef || '',
          specialty: editingMember.specialty || '',
          planKey: (editingMember.planKey || 'pro_software') as SubscriptionTierKey,
          memberRole: (editingMember.memberRole || 'pioneer_technician') as ChatMemberRole,
          status: editingMember.status || 'active',
          amountPaidCents: editingMember.amountPaidCents ?? 0,
          currency: editingMember.currency || 'USD',
          chatEnabled: editingMember.chatEnabled !== false,
          prototypeAccess: editingMember.prototypeAccess !== false,
          freeTierUpdatesOptIn: editingMember.freeTierUpdatesOptIn !== false,
          receiptRef: editingMember.receiptRef,
        },
        isExistingMember,
      );
      toast.success('Member role & subscription updated.');
      setEditingMember(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    setBusy(true);
    try {
      await adminSaveSubscriptionPlan(editingPlan, editingPlan.id);
      toast.success(`Updated pricing tier "${editingPlan.name}".`);
      setEditingPlan(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatusUpdate = async (
    member: MemberSubscriptionRecord,
    nextStatus: 'active' | 'pending',
  ) => {
    setBusy(true);
    try {
      await adminSaveMemberSubscription(
        {
          uid: member.uid,
          email: member.email,
          registeredDisplayName: member.registeredDisplayName,
          softwareProduct: member.softwareProduct || RAMTI_SOFTWARE_PRODUCTS[0],
          softwareLicenseRef: member.softwareLicenseRef || '',
          specialty: member.specialty || '',
          planKey: member.planKey,
          memberRole: member.memberRole,
          status: nextStatus,
          amountPaidCents: member.amountPaidCents ?? 0,
          currency: member.currency || 'USD',
          chatEnabled: nextStatus === 'active',
          prototypeAccess: nextStatus === 'active',
          freeTierUpdatesOptIn: member.freeTierUpdatesOptIn !== false,
          receiptRef: member.receiptRef,
        },
        true,
      );
      toast.success(
        nextStatus === 'active'
          ? `Approved "${member.registeredDisplayName}" — live Chat Hub unlocked.`
          : `Set "${member.registeredDisplayName}" back to Pending Review.`,
      );
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingChannel?.name?.trim()) return;
    setBusy(true);
    try {
      await adminSaveChatChannel(
        {
          slug: editingChannel.slug || editingChannel.name,
          name: editingChannel.name.trim(),
          description: editingChannel.description || '',
          accessLevel: (editingChannel.accessLevel || 'all_subscribers') as ChatChannelAccess,
          order: editingChannel.order ?? channels.length + 1,
        },
        editingChannel.id,
      );
      toast.success('Chat channel saved.');
      setEditingChannel(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            RAMTi Chat Hub &amp; Subscriptions
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Manage subscription tier amounts, assign Pioneer Technician / Panel Team badges, bind registered software licenses, and moderate channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSeedDefaults()}
            className="inline-flex items-center gap-2 rounded-md border border-[#252D3C] bg-[#11151D] px-3.5 py-2 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#52A0FF] ${busy ? 'animate-spin' : ''}`} />
            Sync Default Plans &amp; Rooms
          </button>
          <Link
            to="/chat-hub"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Open Live Chat Hub
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Pricing Tiers */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA] flex items-center gap-2">
          <Crown className="h-4 w-4 text-amber-400" />
          Active Subscription Tiers
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const pendingPricing = isPricingPending(plan);
            return (
              <div key={plan.id} className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-nums text-[11px] text-[#52A0FF]">{plan.tierKey}</span>
                  <button
                    type="button"
                    onClick={() => setEditingPlan({ ...plan })}
                    className="text-xs text-[#93A0B4] hover:text-white underline"
                  >
                    Edit
                  </button>
                </div>
                <div className="font-display text-base font-semibold text-[#F1F5FA]">{plan.name}</div>
                {pendingPricing ? (
                  <div className="font-mono-nums text-xs font-semibold text-amber-300">
                    Pending Management Approval
                  </div>
                ) : (
                  <div className="font-mono-nums text-lg font-bold text-[#22D3EE]">
                    {formatCurrencyCents(plan.amountCents, plan.currency)}{' '}
                    <span className="text-xs font-normal text-[#93A0B4]">{plan.billingInterval}</span>
                  </div>
                )}
                <p className="text-xs text-[#93A0B4] leading-relaxed">{plan.tagline}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Registered Members, Pioneer Technicians & Subscribers */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA] flex items-center gap-2">
            <Users className="h-4 w-4 text-[#52A0FF]" />
            Subscribed Members, Pro Licenses &amp; Pioneer Techs ({members.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setIsExistingMember(false);
              setEditingMember({
                uid: '',
                email: '',
                registeredDisplayName: '',
                softwareProduct: RAMTI_SOFTWARE_PRODUCTS[0],
                planKey: 'pro_software',
                memberRole: 'pioneer_technician',
                status: 'active',
                amountPaidCents: 0,
                currency: 'USD',
                chatEnabled: true,
                prototypeAccess: true,
                freeTierUpdatesOptIn: true,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2E8BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF]"
          >
            <Plus className="h-3.5 w-3.5" /> Assign Pioneer / Pro Member
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
              <tr>
                <th className="px-4 py-3">Registered Name &amp; Email</th>
                <th className="px-4 py-3">Software / License</th>
                <th className="px-4 py-3">Role Badge</th>
                <th className="px-4 py-3">Plan &amp; Paid</th>
                <th className="px-4 py-3">Chat</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2736]">
              {members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#93A0B4]">
                    No subscribers or registered Pioneer Technicians recorded yet.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.uid}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F1F5FA]">{m.registeredDisplayName}</div>
                      <div className="text-xs text-[#6E7C91]">{m.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#C2CBD8]">
                      <div>{m.softwareProduct || '—'}</div>
                      {m.softwareLicenseRef && (
                        <div className="font-mono-nums text-[11px] text-[#6E7C91]">{m.softwareLicenseRef}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono-nums text-xs text-[#22D3EE]">
                      {getChatRoleLabel(m.memberRole)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#C2CBD8] font-mono-nums">
                      {m.planKey} · {formatCurrencyCents(m.amountPaidCents, m.currency)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={
                          m.status === 'pending'
                            ? 'text-amber-300 font-semibold'
                            : m.chatEnabled && m.status === 'active'
                              ? 'text-emerald-400'
                              : 'text-[#6E7C91]'
                        }
                      >
                        {m.status === 'pending'
                          ? 'Pending Review'
                          : m.status !== 'active'
                            ? m.status
                            : m.chatEnabled
                              ? 'Unlocked'
                              : 'Alerts Only'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {m.status === 'pending' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleQuickStatusUpdate(m, 'active')}
                          className="text-xs font-semibold text-emerald-400 hover:underline disabled:opacity-50"
                        >
                          Approve
                        </button>
                      ) : (
                        m.memberRole !== 'owner' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleQuickStatusUpdate(m, 'pending')}
                            className="text-xs text-amber-300 hover:underline disabled:opacity-50"
                          >
                            Set Pending
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsExistingMember(true);
                          setEditingMember({ ...m });
                        }}
                        className="text-xs text-[#52A0FF] hover:underline"
                      >
                        Edit Role
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteMemberTarget(m)}
                        className="p-1 text-[#93A0B4] hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Channels Management */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#F1F5FA] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Chat Hub Channels ({channels.length})
          </h2>
          <button
            type="button"
            onClick={() =>
              setEditingChannel({
                name: '',
                slug: '',
                description: '',
                accessLevel: 'all_subscribers',
                order: channels.length + 1,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[#252D3C] bg-[#11151D] px-3 py-1.5 text-xs font-medium text-[#E8ECF2] hover:border-[#2E8BFF]/60"
          >
            <Plus className="h-3.5 w-3.5" /> Add Channel
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {channels.map((ch) => (
            <div key={ch.id} className="rounded-lg border border-[#252D3C] bg-[#11151D] p-4 flex items-start justify-between gap-3">
              <div>
                <div className="font-display text-base font-semibold text-[#F1F5FA]"># {ch.name}</div>
                <div className="font-mono-nums text-[11px] text-[#52A0FF] mt-0.5">{ch.accessLevel}</div>
                {ch.description && <p className="mt-1.5 text-xs text-[#93A0B4]">{ch.description}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingChannel({ ...ch })}
                  className="text-xs text-[#93A0B4] hover:text-white"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteChannelTarget(ch)}
                  className="p-1 text-[#93A0B4] hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Member Role Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {isExistingMember ? 'Update Member Designation' : 'Assign Pioneer / Pro Member'}
              </h2>
              <button type="button" onClick={() => setEditingMember(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveMember(e)} className="space-y-3.5">
              {!isExistingMember && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#93A0B4]">Quick Role Presets:</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMember((prev) => ({
                          ...prev,
                          registeredDisplayName: 'Elnombre Dan-Ong',
                          memberRole: 'team_panel',
                          planKey: 'workshop_sponsor',
                          specialty: 'Co-Owner / Financial Manager · Foundation Partner · Autoelectrical Technician & ECU Remapping and Repair Expert',
                          status: 'active',
                          chatEnabled: true,
                          prototypeAccess: true,
                        }))
                      }
                      className="rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1 text-[11px] text-[#22D3EE] hover:border-[#2E8BFF]"
                    >
                      Elnombre Dan-Ong (Co-Owner)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMember((prev) => ({
                          ...prev,
                          registeredDisplayName: 'Sean Schultz (BMWnerd)',
                          memberRole: 'pioneer_technician',
                          planKey: 'workshop_sponsor',
                          specialty: 'Co-Owner / Fuse Lab Engineer · Florida Autoelectrical Mechanic & Expert with Italian Cars',
                          status: 'active',
                          chatEnabled: true,
                          prototypeAccess: true,
                        }))
                      }
                      className="rounded border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1 text-[11px] text-emerald-400 hover:border-[#2E8BFF]"
                    >
                      Sean Schultz (BMWnerd)
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs text-[#93A0B4] mb-1">Firebase User UID *</label>
                    <input
                      required
                      value={editingMember.uid || ''}
                      onChange={(e) => setEditingMember({ ...editingMember, uid: e.target.value })}
                      placeholder="Paste user UID from Firebase Auth"
                      className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2] font-mono-nums"
                    />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Registered Display Name *</label>
                  <input
                    required
                    value={editingMember.registeredDisplayName || ''}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, registeredDisplayName: e.target.value })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Email *</label>
                  <input
                    required
                    type="email"
                    value={editingMember.email || ''}
                    onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Chat Hub Role</label>
                  <select
                    value={editingMember.memberRole || 'pioneer_technician'}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, memberRole: e.target.value as ChatMemberRole })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="owner">Owner</option>
                    <option value="team_panel">Panel Team Member</option>
                    <option value="pioneer_technician">Pioneer Technician</option>
                    <option value="pro_member">Pro Software User</option>
                    <option value="donator">Website Donator</option>
                    <option value="subscriber">Subscriber</option>
                    <option value="member">Member (Alerts Only)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Status</label>
                  <select
                    value={editingMember.status || 'active'}
                    onChange={(e) =>
                      setEditingMember({
                        ...editingMember,
                        status: e.target.value as MemberSubscriptionRecord['status'],
                      })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Registered Software Product</label>
                  <input
                    value={editingMember.softwareProduct || ''}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, softwareProduct: e.target.value })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">License Key Ref</label>
                  <input
                    value={editingMember.softwareLicenseRef || ''}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, softwareLicenseRef: e.target.value })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2] font-mono-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#E8ECF2]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingMember.chatEnabled !== false}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, chatEnabled: e.target.checked })
                    }
                  />
                  Chat Hub Enabled
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editingMember.prototypeAccess !== false}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, prototypeAccess: e.target.checked })
                    }
                  />
                  Early Prototype Updates
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white"
                >
                  Save Member
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Edit Subscription Plan</h2>
              <button type="button" onClick={() => setEditingPlan(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSavePlan(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Plan Title</label>
                <input
                  required
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Amount (Cents)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingPlan.amountCents}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, amountCents: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2] font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#93A0B4] mb-1">Currency</label>
                  <select
                    value={editingPlan.currency}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, currency: e.target.value as 'USD' | 'PHP' })
                    }
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  >
                    <option value="USD">USD</option>
                    <option value="PHP">PHP</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Pricing Approval Status</label>
                <select
                  value={editingPlan.pricingStatus || 'pending_approval'}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      pricingStatus: e.target.value as PricingApprovalStatus,
                    })
                  }
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                >
                  <option value="pending_approval">Pending Management Approval</option>
                  <option value="approved">Approved Pricing</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Tagline</label>
                <textarea
                  rows={2}
                  value={editingPlan.tagline || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, tagline: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white"
                >
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Channel Modal */}
      {editingChannel && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Chat Channel</h2>
              <button type="button" onClick={() => setEditingChannel(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveChannel(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Channel Name *</label>
                <input
                  required
                  value={editingChannel.name || ''}
                  onChange={(e) => setEditingChannel({ ...editingChannel, name: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Access Requirement</label>
                <select
                  value={editingChannel.accessLevel || 'all_subscribers'}
                  onChange={(e) =>
                    setEditingChannel({
                      ...editingChannel,
                      accessLevel: e.target.value as ChatChannelAccess,
                    })
                  }
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                >
                  <option value="all_subscribers">All Subscribers, Donators &amp; Pro</option>
                  <option value="pro_and_donators">Pro Software &amp; Donators Only</option>
                  <option value="team_and_pioneers">Owners, Panel &amp; Pioneer Techs Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#93A0B4] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingChannel.description || ''}
                  onChange={(e) => setEditingChannel({ ...editingChannel, description: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingChannel(null)}
                  className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white"
                >
                  Save Channel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteMemberTarget)}
        title="Remove Member Subscription"
        description={`Remove "${deleteMemberTarget?.registeredDisplayName || ''}" from the RAMTi Chat Hub roster?`}
        confirmLabel="Remove"
        destructive
        busy={busy}
        onConfirm={async () => {
          if (!deleteMemberTarget) return;
          setBusy(true);
          try {
            await adminDeleteMemberSubscription(
              deleteMemberTarget.uid,
              deleteMemberTarget.registeredDisplayName,
            );
            toast.success('Member record removed.');
            setDeleteMemberTarget(null);
            await onRefresh();
          } catch (err) {
            toast.error(formatUserFacingError(err));
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteMemberTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteChannelTarget)}
        title="Delete Chat Channel"
        description={`Delete chat channel "${deleteChannelTarget?.name || ''}"?`}
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={async () => {
          if (!deleteChannelTarget) return;
          setBusy(true);
          try {
            await adminDeleteChatChannel(deleteChannelTarget.id, deleteChannelTarget.name);
            toast.success('Chat channel deleted.');
            setDeleteChannelTarget(null);
            await onRefresh();
          } catch (err) {
            toast.error(formatUserFacingError(err));
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setDeleteChannelTarget(null)}
      />
    </div>
  );
};
