import React, { useState } from 'react';
import { Plus, Edit3, Trash2, ArrowUp, ArrowDown, X, FolderOpen } from 'lucide-react';
import { adminSaveCategory, adminDeleteCategory } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import {
  slugify,
  type CategoryRecord,
  type MediaAssetRecord,
  type PhotoRecord,
  type ProjectRecord,
} from '../../lib/types';
import { useToast } from '../../contexts/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ProjectEmblem } from '../../components/SafeImage';
import { MediaPickerModal } from '../../components/MediaPickerModal';

interface AdminCategoriesProps {
  categories: CategoryRecord[];
  mediaAssets: MediaAssetRecord[];
  photos: PhotoRecord[];
  projects: ProjectRecord[];
  onRefresh: () => Promise<void>;
}

export const AdminCategories: React.FC<AdminCategoriesProps> = ({
  categories,
  mediaAssets,
  photos,
  projects,
  onRefresh,
}) => {
  const toast = useToast();
  const [editing, setEditing] = useState<Partial<CategoryRecord> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerField, setPickerField] = useState<'logoUrl' | 'coverUrl' | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim()) {
      toast.error('Category name is required.');
      return;
    }
    setSaving(true);
    try {
      await adminSaveCategory(
        {
          name: editing.name.trim(),
          slug: slugify(editing.slug || editing.name),
          description: editing.description || '',
          coverUrl: editing.coverUrl || '',
          logoUrl: editing.logoUrl || '',
          order: typeof editing.order === 'number' ? editing.order : categories.length + 1,
        },
        editing.id,
      );
      toast.success(editing.id ? 'Category updated.' : 'Category created.');
      setEditing(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (index: number, delta: number) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= categories.length) return;
    const current = categories[index];
    const swap = categories[targetIndex];
    try {
      await Promise.all([
        adminSaveCategory({ ...current, order: swap.order }, current.id),
        adminSaveCategory({ ...swap, order: current.order }, swap.id),
      ]);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await adminDeleteCategory(deleteTarget.id, deleteTarget.name);
      toast.success(`Removed category "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(formatUserFacingError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5FA]">
            Category Management
          </h1>
          <p className="mt-1 text-sm text-[#93A0B4]">
            Add, rename, reorder, or remove project categories dynamically.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ name: '', slug: '', description: '', order: categories.length + 1 })}
          className="inline-flex items-center gap-2 rounded-md bg-[#2E8BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#52A0FF] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Category
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#252D3C] bg-[#11151D]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#252D3C] bg-[#0B0E14] text-xs font-medium text-[#93A0B4]">
            <tr>
              <th className="px-4 py-3 w-20">Order</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 hidden md:table-cell">Slug</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2736]">
            {categories.map((cat, idx) => (
              <tr key={cat.id} className="hover:bg-[#171C26]/70">
                <td className="px-4 py-3">
                  <div className="inline-flex items-center gap-1">
                    <span className="font-mono-nums text-xs text-[#93A0B4] w-5">{idx + 1}</span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleReorder(idx, -1)}
                      className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1}
                      onClick={() => void handleReorder(idx, 1)}
                      className="p-1 text-[#93A0B4] hover:text-white disabled:opacity-30"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ProjectEmblem logoUrl={cat.logoUrl} title={cat.name} size="sm" />
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F5FA]">{cat.name}</div>
                      {cat.description && (
                        <div className="text-xs text-[#93A0B4] truncate max-w-md">{cat.description}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono-nums text-xs text-[#6E7C91] hidden md:table-cell">
                  {cat.slug}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditing(cat)}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-white hover:bg-[#252D3C]"
                    aria-label="Edit category"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    className="p-1.5 rounded text-[#93A0B4] hover:text-red-400 hover:bg-[#252D3C]"
                    aria-label="Delete category"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-xl border border-[#252D3C] bg-[#11151D] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-lg font-semibold text-[#F1F5FA]">
                {editing.id ? 'Edit Category' : 'Add Category'}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="text-[#93A0B4] hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Name *</label>
                <input
                  required
                  value={editing.name || ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      name: e.target.value,
                      slug: editing.id ? editing.slug : slugify(e.target.value),
                    })
                  }
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Slug *</label>
                <input
                  required
                  value={editing.slug || ''}
                  onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 font-mono-nums text-sm text-[#E8ECF2]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#93A0B4] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-sm text-[#E8ECF2]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#93A0B4]">Logo URL</label>
                  <input
                    value={editing.logoUrl || ''}
                    onChange={(e) => setEditing({ ...editing, logoUrl: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerField('logoUrl')}
                    className="inline-flex items-center gap-1.5 text-xs text-[#52A0FF] hover:text-white"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Browse Media
                  </button>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#93A0B4]">Cover Image URL</label>
                  <input
                    value={editing.coverUrl || ''}
                    onChange={(e) => setEditing({ ...editing, coverUrl: e.target.value })}
                    className="w-full rounded-md border border-[#252D3C] bg-[#0B0E14] px-3 py-2 text-xs text-[#E8ECF2]"
                  />
                  <button
                    type="button"
                    onClick={() => setPickerField('coverUrl')}
                    className="inline-flex items-center gap-1.5 text-xs text-[#52A0FF] hover:text-white"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Browse Media
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-[#252D3C] bg-[#171C26] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-[#2E8BFF] px-5 py-2 text-xs font-semibold text-white">
                  {saving ? 'Saving…' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Category"
        description={`Remove "${deleteTarget?.name || ''}" from the category list? Projects assigned to it will remain intact.`}
        confirmLabel="Remove"
        destructive
        busy={saving}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <MediaPickerModal
        open={Boolean(pickerField)}
        title={pickerField === 'logoUrl' ? 'Select Category Logo' : 'Select Category Cover'}
        mediaAssets={mediaAssets}
        photos={photos}
        projects={projects}
        defaultKind={pickerField === 'logoUrl' ? 'Logo' : 'Banner'}
        onSelect={(url) => {
          if (!pickerField) return;
          setEditing((prev) => (prev ? { ...prev, [pickerField]: url } : prev));
        }}
        onClose={() => setPickerField(null)}
        onAssetsUpdated={onRefresh}
      />
    </div>
  );
};
