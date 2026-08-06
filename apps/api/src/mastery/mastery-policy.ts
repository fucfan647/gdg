export interface MasteryEvidence {
  probability: number;
  uncertainty: number;
  evidenceCount: number;
}

export interface MasteryUpdate {
  previousProbability: number;
  probability: number;
  uncertainty: number;
  evidenceCount: number;
}

export interface AdaptiveCandidate {
  questionRevisionId: string;
  questionId: string;
  difficulty: number;
  skillId: string;
  attemptCount: number;
  masteryProbability: number | null;
  masteryUncertainty: number | null;
  lastSeenAt: string | null;
}

export type SelectionBucket = "TARGET" | "REVIEW" | "EXPLORE" | "BACKFILL";

export function updateFractionalEloMastery(
  current: MasteryEvidence | null,
  evidenceScore: number,
  skillWeight: number,
): MasteryUpdate {
  const previousProbability = current?.probability ?? 0.5;
  const previousUncertainty = current?.uncertainty ?? 1;
  const learningRate = 0.24 * (0.5 + previousUncertainty / 2) * skillWeight;
  const probability = Math.min(
    0.98,
    Math.max(0.05, previousProbability + learningRate * (evidenceScore - previousProbability)),
  );
  const uncertainty = Math.max(0.05, previousUncertainty * (1 - 0.12 * skillWeight));

  return {
    previousProbability,
    probability: Math.round(probability * 100_000) / 100_000,
    uncertainty: Math.round(uncertainty * 100_000) / 100_000,
    evidenceCount: (current?.evidenceCount ?? 0) + 1,
  };
}

export function selectAdaptiveCandidates<T extends AdaptiveCandidate>(
  candidates: T[],
  requestedCount: number,
  mode: "STANDARD" | "FOUNDATION_ONLY" = "STANDARD",
): Array<T & { selectionBucket: SelectionBucket }> {
  const targetCount = Math.min(requestedCount, candidates.length);
  const reviewQuota = targetCount >= 3 ? Math.max(1, Math.round(targetCount * 0.2)) : 0;
  const exploreQuota =
    mode === "FOUNDATION_ONLY"
      ? 0
      : targetCount >= 2
        ? Math.max(1, Math.round(targetCount * 0.1))
        : 0;
  const targetQuota = targetCount - reviewQuota - exploreQuota;
  const selected = new Map<string, T & { selectionBucket: SelectionBucket }>();

  const targetCandidates = candidates
    .filter((candidate) =>
      mode === "FOUNDATION_ONLY"
        ? candidate.masteryProbability === null || candidate.masteryProbability < 0.7
        : candidate.masteryProbability !== null && candidate.masteryProbability < 0.7,
    )
    .sort((left, right) => {
      const probabilityDifference =
        Number(left.masteryProbability) - Number(right.masteryProbability);
      if (probabilityDifference !== 0) {
        return probabilityDifference;
      }
      const uncertaintyDifference =
        Number(right.masteryUncertainty) - Number(left.masteryUncertainty);
      if (uncertaintyDifference !== 0) {
        return uncertaintyDifference;
      }
      const leftDifficultyGap = Math.abs(
        left.difficulty - (Math.round(Number(left.masteryProbability) * 4) + 1),
      );
      const rightDifficultyGap = Math.abs(
        right.difficulty - (Math.round(Number(right.masteryProbability) * 4) + 1),
      );
      return (
        leftDifficultyGap - rightDifficultyGap ||
        left.attemptCount - right.attemptCount ||
        left.questionId.localeCompare(right.questionId)
      );
    });
  for (const candidate of targetCandidates.slice(0, targetQuota)) {
    selected.set(candidate.questionRevisionId, { ...candidate, selectionBucket: "TARGET" });
  }

  const reviewCandidates = candidates
    .filter(
      (candidate) =>
        candidate.masteryProbability !== null &&
        candidate.masteryProbability >= 0.7 &&
        !selected.has(candidate.questionRevisionId),
    )
    .sort((left, right) => {
      if (left.lastSeenAt !== right.lastSeenAt) {
        return String(left.lastSeenAt).localeCompare(String(right.lastSeenAt));
      }
      return (
        left.attemptCount - right.attemptCount || left.questionId.localeCompare(right.questionId)
      );
    });
  for (const candidate of reviewCandidates.slice(0, reviewQuota)) {
    selected.set(candidate.questionRevisionId, { ...candidate, selectionBucket: "REVIEW" });
  }

  const exploreCandidates = candidates
    .filter(
      (candidate) =>
        candidate.masteryProbability === null && !selected.has(candidate.questionRevisionId),
    )
    .sort(
      (left, right) =>
        left.attemptCount - right.attemptCount ||
        left.difficulty - right.difficulty ||
        left.questionId.localeCompare(right.questionId),
    );
  for (const candidate of exploreCandidates.slice(0, exploreQuota)) {
    selected.set(candidate.questionRevisionId, { ...candidate, selectionBucket: "EXPLORE" });
  }

  const backfillCandidates = candidates
    .filter((candidate) => !selected.has(candidate.questionRevisionId))
    .sort(
      (left, right) =>
        left.attemptCount - right.attemptCount ||
        Number(left.masteryProbability ?? 0.5) - Number(right.masteryProbability ?? 0.5) ||
        left.difficulty - right.difficulty ||
        left.questionId.localeCompare(right.questionId),
    );
  for (const candidate of backfillCandidates) {
    if (selected.size === targetCount) {
      break;
    }
    selected.set(candidate.questionRevisionId, { ...candidate, selectionBucket: "BACKFILL" });
  }

  return [...selected.values()];
}
