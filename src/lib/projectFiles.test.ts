import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canUserViewVisibility,
  computeBytesSha256,
  findDuplicateBySha256,
  isBinaryProtectedFile,
  isVisualAlbumCandidate,
  searchProjectWorkspace,
  validateProjectUploadFile,
} from './projectFiles.ts';
import type {
  ProjectAlbumEntryRecord,
  ProjectFileRecord,
  ProjectFileVersionRecord,
  ProjectRecord,
  ProjectTimelineEventRecord,
} from './types.ts';

test('computeBytesSha256 produces canonical lowercase hex digest and detects duplicates', async () => {
  const bytesA = new TextEncoder().encode('RAMTI_ECU_BIN_HEADER_V1');
  const bytesB = new TextEncoder().encode('RAMTI_ECU_BIN_HEADER_V1');
  const bytesC = new TextEncoder().encode('RAMTI_ECU_BIN_HEADER_V2');

  const shaA = await computeBytesSha256(bytesA);
  const shaB = await computeBytesSha256(bytesB);
  const shaC = await computeBytesSha256(bytesC);

  assert.equal(shaA.length, 64);
  assert.equal(shaA, shaB);
  assert.notEqual(shaA, shaC);

  const dup = findDuplicateBySha256(shaB, [
    {
      fileId: 'pfile-1',
      projectId: 'proj-remap',
      checksumSha256: shaA,
      originalFilename: 'BMW_MS43_Stage1.bin',
    },
  ]);
  assert.ok(dup);
  assert.equal(dup.fileId, 'pfile-1');
  assert.equal(dup.originalFilename, 'BMW_MS43_Stage1.bin');
});

test('protected binary extensions and upload file validation preserve original artifacts', () => {
  assert.equal(isBinaryProtectedFile('N55_DME_Tune.bin'), true);
  assert.equal(isBinaryProtectedFile('calibration.HEX'), true);
  assert.equal(isBinaryProtectedFile('harness_pack.zip'), true);
  assert.equal(isBinaryProtectedFile('bench_photo.png'), false);

  assert.equal(isVisualAlbumCandidate('N55_DME_Tune.bin', 'application/octet-stream', 'binary_ecu'), false);
  assert.equal(isVisualAlbumCandidate('harness_pack.zip', 'application/zip', 'archive'), false);
  assert.equal(isVisualAlbumCandidate('pcb_bench.png', 'image/png', 'media_screenshot'), true);

  const emptyCheck = validateProjectUploadFile({ name: 'empty.bin', size: 0 });
  assert.equal(emptyCheck.ok, false);

  const validBin = validateProjectUploadFile({ name: 'OEM_Original_Map.dat', size: 1024 });
  assert.equal(validBin.ok, true);
  assert.equal(validBin.isBinaryProtected, true);
  assert.equal(validBin.extension, 'dat');
});

test('searchProjectWorkspace enforces RBAC visibility and filters across metadata', () => {
  const projects: ProjectRecord[] = [
    {
      id: 'proj-1',
      title: 'AutoElectro Lab Pro Remastered',
      slug: 'autoelectro-lab-pro',
      shortDescription: 'Automotive oscilloscope and ECU analyzer',
      categoryId: 'cat-1',
      categoryName: 'Diagnostics',
      developmentStatus: 'Active',
      publicationStatus: 'published',
      featured: true,
      innovationHighlight: true,
      order: 1,
      createdBy: 'admin',
      updatedBy: 'admin',
    },
  ];

  const files: ProjectFileRecord[] = [
    {
      id: 'f1',
      fileId: 'f1',
      originalFilename: 'BMW_Oscilloscope_Capture.png',
      fileExtension: 'png',
      fileType: 'image/png',
      fileSize: 20480,
      uploaderId: 'member-2',
      uploaderName: 'Sean Schultz',
      projectId: 'proj-1',
      projectTitle: 'AutoElectro Lab Pro Remastered',
      category: 'media_screenshot',
      storageProvider: 'google_drive',
      storageRef: 'gdrive://123',
      checksumSha256: 'a'.repeat(64),
      versionNumber: 1,
      versionId: 'v1',
      classificationStatus: 'auto_attached',
      confidenceScore: 95,
      visibility: 'member',
      isBinaryProtected: false,
      createdBy: 'member-2',
      updatedBy: 'member-2',
    },
    {
      id: 'f2',
      fileId: 'f2',
      originalFilename: 'Restricted_DME_Dump.bin',
      fileExtension: 'bin',
      fileType: 'application/octet-stream',
      fileSize: 524288,
      uploaderId: 'admin-1',
      uploaderName: 'Ruben Llego',
      projectId: 'proj-1',
      projectTitle: 'AutoElectro Lab Pro Remastered',
      category: 'binary_ecu',
      storageProvider: 'google_drive',
      storageRef: 'gdrive://456',
      checksumSha256: 'b'.repeat(64),
      versionNumber: 1,
      versionId: 'v2',
      classificationStatus: 'approved',
      confidenceScore: 99,
      visibility: 'restricted',
      isBinaryProtected: true,
      createdBy: 'admin-1',
      updatedBy: 'admin-1',
    },
  ];

  const albums: ProjectAlbumEntryRecord[] = [
    {
      id: 'alb-1',
      projectId: 'proj-1',
      title: 'Bench Scope Update',
      mediaType: 'screenshot',
      developmentStage: 'Prototype',
      visibility: 'member',
      publicationStatus: 'published',
      uploadedBy: 'member-2',
      uploadedByName: 'Sean Schultz',
    },
  ];
  const timeline: ProjectTimelineEventRecord[] = [];
  const versions: ProjectFileVersionRecord[] = [];

  const memberAccess = {
    uid: 'member-99',
    isSuperAdmin: false,
    hasActiveChatOrProSub: true,
    isProMember: false,
  };

  assert.equal(canUserViewVisibility('restricted', 'admin-1', memberAccess), false);
  assert.equal(canUserViewVisibility('member', 'member-2', memberAccess), true);

  const memberResults = searchProjectWorkspace(
    { projects, files, albumEntries: albums, timelineEvents: timeline, versions },
    { query: 'dme' },
    memberAccess,
  );
  assert.equal(memberResults.files.length, 0);

  const adminResults = searchProjectWorkspace(
    { projects, files, albumEntries: albums, timelineEvents: timeline, versions },
    { query: 'dme', fileExtension: '.bin' },
    { uid: 'admin-1', isSuperAdmin: true, hasActiveChatOrProSub: true, isProMember: true },
  );
  assert.equal(adminResults.files.length, 1);
  assert.equal(adminResults.files[0].originalFilename, 'Restricted_DME_Dump.bin');
});
