# Security Specification — Personal Innovation Hub

## 1. Core Data Invariants
1. **Strict Two-Environment Isolation**: Unauthenticated visitors and non-admin accounts may only read `projects`, `updates`, and `announcements` where `publicationStatus == 'published'`, `albums` and `photos` where `publicationStatus == 'published' && visibility == 'public'`, and `site_settings/public`.
2. **Verified Super Admin Authority**: Every administrative write, delete, draft read, inquiry read, user/permission edit, or audit log read requires `request.auth != null`, `request.auth.token.email_verified == true`, and either `request.auth.token.email == 'dropproject0001@gmail.com'` or an existing `/admins/{uid}` document.
3. **Private & Restricted Document Vault**: Documents marked `private` are readable only by the Super Admin. Documents marked `restricted` are readable only by the Super Admin or a verified signed-in account whose email appears in `allowedEmails`.
4. **Append-Only Inquiries & Audit Logs**: Visitors may create bounded `inquiries` strictly with `status == 'new'`. Nobody except the Super Admin may read, update, or delete inquiries. Activity logs are append-only for Super Admin and immutable once written.
5. **Private Media Asset Index**: Standalone records in `media_assets` are strictly Super Admin only (`get`, `list`, `create`, `update`, `delete`).
6. **Temporal & Structural Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`. All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). Shadow fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read of draft project `{ publicationStatus: "draft" }` → DENIED.
2. Unauthenticated list of `/projects` without `publicationStatus == 'published'` → DENIED.
3. Spoofed admin email with `email_verified: false` writing to `/projects` → DENIED.
4. Ordinary signed-in user self-assigning `{ role: "super_admin" }` on `/users/{uid}` → DENIED.
5. Shadow field injection `{ ...validProject, isAdminOverride: true }` on create → DENIED.
6. ID poisoning attack `/projects/AAA...(200 chars)` → DENIED.
7. Public read of private document `{ visibility: "private", publicationStatus: "published" }` → DENIED.
8. Unverified email reading restricted document listed in `allowedEmails` → DENIED.
9. Public visitor attempting `status: "replied"` when creating an inquiry → DENIED.
10. Public visitor listing `/inquiries` or `/media_assets` → DENIED.
11. Client-forged timestamp `{ createdAt: "2020-01-01T00:00:00Z" }` on create → DENIED.
12. Modifying immutable `actorUid` or deleting entries in `/activity_logs` → DENIED.

## 3. Project Hub & AI Routing Extension Invariants
1. **Binary & Restricted Asset Protection**: Non-admin members cannot force `classificationStatus == 'auto_attached'` when `isBinaryProtected == true`, nor auto-publish `public` album entries for restricted PDFs/documents.
2. **Admin-Only AI Governance**: `/ai_model_registry`, `/ai_routing_logs`, and `/ai_routing_settings` are strictly readable and writable by verified Super Admins (`isSuperAdmin()`), never ordinary members.
3. **Immutable Version Lineage**: `/project_file_versions` cannot be updated after creation (`allow update: if false`), and permanent deletes on files, versions, albums, or approvals require `isSuperAdmin()`.
4. **Parent Project Referential Integrity**: Creating a `project_files`, `project_file_versions`, `project_album_entries`, or `project_timeline_events` record requires an existing `/projects/{projectId}` document.
5. **PII Isolation**: Project repository files, versions, timeline events, routing logs, and queue jobs never store user email addresses in readable shared fields.
