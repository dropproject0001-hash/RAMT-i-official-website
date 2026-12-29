import React, { useState } from 'react';
import { Plus, Trash2, X, ShieldCheck } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { adminSaveUser, adminDeleteUser } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  SUPER_ADMIN_EMAIL,
  safeId,
  type PermissionRuleRecord,
  type UserAccountRecord,
  type UserRole,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface AdminUsersPermissionsProps {
  users: UserAccountRecord[];
  permissions: PermissionRuleRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminUsersPermissions: React.FC<AdminUsersPermissionsProps> = ({
  users,
  permissions,
  onRefresh,
}) => {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<UserAccountRecord> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserAccountRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.email?.trim() || !editing.displayName?.trim()) return;
    setBusy(true);
    try {
      const email = editing.email.trim().toLowerCase();
      const role = editing.role || 'viewer';
      const userId = editing.id || safeId('usr');

      await adminSaveUser(
        {
          email,
          displayName: editing.displayName.trim(),
          role,
          status: editing.status || 'active',
          notes: editing.notes || '',
        },
        editing.id,
      );

      if (role === 'super_admin') {
        await setDoc(doc(db, 'admins', userId), {
          uid: userId,
          email,
          displayName: editing.displayName.trim().slice(0, 120),
          role: 'super_admin',
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }

      toast.success('Access record and Super Admin authorization saved.');
      setEditing(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminDeleteUser(deleteTarget.id, deleteTarget.email);
      toast.success('User record removed.');
      setDeleteTarget(null);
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
            User & Access Management
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Super Admin authority and role definitions ready for future limited-permission collaborators.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ email: '', displayName: '', role: 'viewer', status: 'active' })}
          className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Account
        </button>
      </div>

      {/* Primary Super Admin Notice */}
      <div className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-[#52A0FF] shrink-0 mt-0.5" />
        <div className="text-sm">
          <div className="font-medium text-[#F1F5FA]">Primary Super Admin</div>
          <p className="mt-1 text-xs text-[#93A0B4]">
            Authorized verified Google account: <span className="font-mono-nums text-[#E8ECF2]">{SUPER_ADMIN_EMAIL}</span>. Database rules strictly block unverified accounts and privilege self-escalation.
          </p>
        </div>
      </div>

      {/* Role Matrix */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Role Permission Matrix</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {permissions.map((perm) => (
            <div key={perm.id} className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-3">
              <div>
                <div className="font-display text-base font-semibold text-[#F1F5FA]">{perm.label}</div>
                <div className="font-mono-nums text-[11px] text-[#52A0FF]">{perm.role}</div>
              </div>
              {perm.description && <p className="text-xs text-[#93A0B4] leading-relaxed">{perm.description}</p>}
              <div className="pt-2 border-t border-[#1F2736] text-[11px] text-[#C2CBD8] font-mono-nums leading-relaxed">
                {perm.capabilities.join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Delegated User Accounts */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Registered Access Directory</h2>
        <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2736]">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-[#93A0B4]">
                    No additional collaborator accounts added yet.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F1F5FA]">{u.displayName}</div>
                      <div className="text-xs text-[#6E7C91]">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-mono-nums text-[#C2CBD8]">{u.role}</td>
                    <td className="px-4 py-3 text-xs text-[#93A0B4] capitalize">{u.status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        className="p-1.5 rounded text-[#93A0B4] hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editing && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">Add Super Admin / Access Record</h2>
              <button type="button" onClick={() => setEditing(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-4 p-3 rounded-lg border border-[#252D3C] bg-[#0B0E14] space-y-2">
              <div className="text-[11px] font-semibold text-[#93A0B4]">Quick Super Admin Presets:</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      displayName: 'Sean Schultz (BMWnerd)',
                      email: 'sean.schultz@bmw.com',
                      role: 'super_admin',
                      status: 'active',
                      notes: 'Co-Owner / Fuse Lab Engineer · Florida Autoelectrical Mechanic & Expert with Italian Cars',
                    })
                  }
                  className="rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-xs text-emerald-400 hover:border-[#2E8BFF]"
                >
                  + Sean Schultz (BMWnerd)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      displayName: 'Elnombre Dan-Ong',
                      email: 'danong@ramt.io',
                      role: 'super_admin',
                      status: 'active',
                      notes: 'Co-Owner / Financial Manager · Foundation Partner · Autoelectrical Technician & ECU Remapping & Repair Expert',
                    })
                  }
                  className="rounded border border-[#252D3C] bg-[#171C26] px-2.5 py-1 text-xs text-[#22D3EE] hover:border-[#2E8BFF]"
                >
                  + Elnombre Dan-Ong
                </button>
              </div>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Display Name *</label>
                <input
                  required
                  value={editing.displayName || ''}
                  onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Google Email *</label>
                <input
                  type="email"
                  required
                  value={editing.email || ''}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Role</label>
                <select
                  value={editing.role || 'viewer'}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value as UserRole })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                >
                  <option value="viewer">Authorized Viewer</option>
                  <option value="editor">Editor (Future)</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white">
                  Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove User Record"
        description={`Remove access record for "${deleteTarget?.email || ''}"?`}
        confirmLabel="Remove"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
