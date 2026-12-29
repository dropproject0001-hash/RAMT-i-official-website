export type AiConfidenceLevel = 'high' | 'medium' | 'low';

export interface NormalizedAiConfidence {
  level: AiConfidenceLevel;
  score: number; // 0..100
}

export interface DuplicateCandidate {
  sha256?: string;
  label: string;
  source: 'queue' | 'gallery' | 'library';
}

export interface DuplicateMatch {
  label: string;
  source: 'queue' | 'gallery' | 'library';
}

export interface ConcurrentQueueOptions<T> {
  concurrency?: number;
  isPaused?: () => boolean;
  isCanceled?: () => boolean;
  pausePollMs?: number;
  worker: (item: T, index: number) => Promise<void>;
}

export interface ConcurrentQueueResult {
  total: number;
  completed: number;
  failed: number;
  canceled: number;
}

/**
 * Pure helper: normalizes AI confidence labels and numeric scores (0..1 or 0..100).
 */
export function normalizeAiConfidence(
  rawScore?: unknown,
  rawLabel?: unknown,
): NormalizedAiConfidence {
  let score = 0;
  let hasScore = false;

  if (typeof rawScore === 'number' && Number.isFinite(rawScore)) {
    score = rawScore <= 1 && rawScore >= 0 ? Math.round(rawScore * 100) : Math.round(rawScore);
    score = Math.max(0, Math.min(100, score));
    hasScore = true;
  }

  const labelStr = typeof rawLabel === 'string' ? rawLabel.trim().toLowerCase() : '';
  if (!hasScore) {
    if (labelStr === 'high') return { level: 'high', score: 90 };
    if (labelStr === 'medium' || labelStr === 'med') return { level: 'medium', score: 65 };
    if (labelStr === 'low') return { level: 'low', score: 35 };
    return { level: 'medium', score: 60 };
  }

  if (labelStr === 'high' || score >= 80) return { level: 'high', score };
  if (labelStr === 'low' || score < 50) return { level: 'low', score };
  return { level: 'medium', score };
}

/**
 * Pure helper: matches a lowercase SHA-256 digest against existing queue, gallery, or library records.
 */
export function findDuplicateMediaBySha256(
  sha256: string | undefined,
  candidates: DuplicateCandidate[],
): DuplicateMatch | null {
  const target = (sha256 || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(target)) return null;
  for (const item of candidates) {
    const candidateHash = (item.sha256 || '').trim().toLowerCase();
    if (candidateHash && candidateHash === target) {
      return {
        label: item.label,
        source: item.source,
      };
    }
  }
  return null;
}

/**
 * Pure bounded-concurrency queue engine supporting pause/resume and cancel.
 */
export async function runConcurrentQueue<T>(
  items: T[],
  options: ConcurrentQueueOptions<T>,
): Promise<ConcurrentQueueResult> {
  const total = items.length;
  if (total === 0) {
    return { total: 0, completed: 0, failed: 0, canceled: 0 };
  }

  const concurrency = Math.max(1, Math.min(6, Math.round(options.concurrency ?? 3)));
  const pausePollMs = Math.max(25, options.pausePollMs ?? 120);
  let cursor = 0;
  let completed = 0;
  let failed = 0;
  let canceled = 0;

  const waitWhilePaused = async () => {
    while (options.isPaused?.() && !options.isCanceled?.()) {
      await new Promise((resolve) => setTimeout(resolve, pausePollMs));
    }
  };

  const runWorker = async () => {
    while (true) {
      if (options.isCanceled?.()) return;
      await waitWhilePaused();
      if (options.isCanceled?.()) return;

      const idx = cursor;
      cursor += 1;
      if (idx >= total) return;

      try {
        await options.worker(items[idx], idx);
        completed += 1;
      } catch {
        failed += 1;
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => runWorker());
  await Promise.all(workers);

  canceled = Math.max(0, total - completed - failed);
  return { total, completed, failed, canceled };
}
