import React, { useState } from 'react';
import { Trash2, Mail } from 'lucide-react';
import { adminUpdateInquiryStatus, adminDeleteInquiry } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import { formatTimestamp, type InquiryRecord, type InquiryStatus } from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface AdminInquiriesProps {
  inquiries: InquiryRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminInquiries: React.FC<AdminInquiriesProps> = ({ inquiries, onRefresh }) => {
  const toast = useToast();
  const [deleteTarget, setDeleteTarget] = useState<InquiryRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const changeStatus = async (id: string, status: InquiryStatus) => {
    try {
      await adminUpdateInquiryStatus(id, status);
      toast.success(`Inquiry marked as ${status}.`);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await adminDeleteInquiry(deleteTarget.id);
      toast.success('Inquiry deleted.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
          Contact Inquiries Inbox
        </h1>
        <p className="mt-1 text-sm text-[#93A0B4]">
          Private messages submitted from the Public Innovation Hub Contact page.
        </p>
      </div>

      {inquiries.length === 0 ? (
        <div className="rounded-xl border border-[#252D3C] bg-[#11151D] p-12 text-center text-sm text-[#93A0B4]">
          No visitor inquiries have been submitted yet.
        </div>
      ) : (
        <div className="space-y-4">
          {inquiries.map((inq) => (
            <div key={inq.id} className="rounded-lg border border-[#252D3C] bg-[#11151D] p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#93A0B4]">
                    <span className={inq.status === 'new' ? 'text-[#52A0FF] font-semibold' : ''}>
                      {inq.status.toUpperCase()}
                    </span>
                    <span className="mx-2 text-[#3F4D63]">·</span>
                    <span className="font-mono-nums">{formatTimestamp(inq.createdAt)}</span>
                    {inq.projectRef && (
                      <>
                        <span className="mx-2 text-[#3F4D63]">·</span>
                        <span>{inq.projectRef}</span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 font-display text-lg font-semibold text-[#F1F5FA]">
                    {inq.subject}
                  </h2>
                  <div className="text-xs text-[#C2CBD8] mt-0.5">
                    {inq.name} ·{' '}
                    <a href={`mailto:${inq.email}`} className="text-[#52A0FF] hover:underline">
                      {inq.email}
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={inq.status}
                    onChange={(e) => void changeStatus(inq.id, e.target.value as InquiryStatus)}
                    className="rounded-md border border-[#252D3C] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-[#E8ECF2]"
                  >
                    <option value="new">New</option>
                    <option value="read">Read</option>
                    <option value="replied">Replied</option>
                    <option value="archived">Archived</option>
                  </select>
                  <a
                    href={`mailto:${inq.email}?subject=${encodeURIComponent(`Re: ${inq.subject}`)}`}
                    className="p-1.5 rounded border border-[#252D3C] bg-[#171C26] text-[#E8ECF2] hover:border-[#2E8BFF]/60"
                    title="Reply by Email"
                  >
                    <Mail className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(inq)}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-red-400"
                    title="Delete inquiry"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-[#C2CBD8] whitespace-pre-line border-t border-[#1F2736] pt-3 leading-relaxed">
                {inq.message}
              </p>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Inquiry"
        description={`Delete inquiry "${deleteTarget?.subject || ''}" permanently?`}
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
