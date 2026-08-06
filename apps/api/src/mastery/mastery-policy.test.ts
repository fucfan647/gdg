import { describe, expect, it } from "vitest";

import {
  type AdaptiveCandidate,
  selectAdaptiveCandidates,
  updateFractionalEloMastery,
} from "./mastery-policy.js";

function candidate(
  index: number,
  masteryProbability: number | null,
  masteryUncertainty = 0.5,
): AdaptiveCandidate {
  return {
    questionRevisionId: `qrv-${index}`,
    questionId: `que-${index}`,
    difficulty: (index % 5) + 1,
    skillId: `SKILL_${index}`,
    attemptCount: index,
    masteryProbability,
    masteryUncertainty: masteryProbability === null ? null : masteryUncertainty,
    lastSeenAt:
      masteryProbability === null
        ? null
        : `2026-08-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
  };
}

describe("fractional Elo mastery", () => {
  it("moves an unseen skill up or down and reduces uncertainty", () => {
    expect(updateFractionalEloMastery(null, 1, 1)).toEqual({
      previousProbability: 0.5,
      probability: 0.62,
      uncertainty: 0.88,
      evidenceCount: 1,
    });
    expect(updateFractionalEloMastery(null, 0, 1).probability).toBe(0.38);
  });

  it("accepts partial evidence and respects skill weight", () => {
    const update = updateFractionalEloMastery(
      { probability: 0.4, uncertainty: 0.8, evidenceCount: 3 },
      0.5,
      0.5,
    );
    expect(update.probability).toBe(0.4108);
    expect(update.uncertainty).toBe(0.752);
    expect(update.evidenceCount).toBe(4);
  });
});

describe("adaptive 70/20/10 selection", () => {
  it("allocates exact target, review, and explore quotas for ten questions", () => {
    const selected = selectAdaptiveCandidates(
      [
        ...Array.from({ length: 7 }, (_, index) => candidate(index, 0.2 + index * 0.05, 0.9)),
        candidate(7, 0.8),
        candidate(8, 0.9),
        candidate(9, null),
      ],
      10,
    );

    expect(selected.filter((item) => item.selectionBucket === "TARGET")).toHaveLength(7);
    expect(selected.filter((item) => item.selectionBucket === "REVIEW")).toHaveLength(2);
    expect(selected.filter((item) => item.selectionBucket === "EXPLORE")).toHaveLength(1);
  });

  it("keeps all three policy buckets for a five-question assessment", () => {
    const selected = selectAdaptiveCandidates(
      [
        candidate(0, 0.2),
        candidate(1, 0.3),
        candidate(2, 0.4),
        candidate(3, 0.8),
        candidate(4, null),
      ],
      5,
    );
    expect(selected.map((item) => item.selectionBucket).sort()).toEqual([
      "EXPLORE",
      "REVIEW",
      "TARGET",
      "TARGET",
      "TARGET",
    ]);
  });

  it("backfills from approved questions when a policy bucket has no candidates", () => {
    const selected = selectAdaptiveCandidates(
      Array.from({ length: 5 }, (_, index) => candidate(index, null)),
      5,
    );
    expect(selected).toHaveLength(5);
    expect(selected.filter((item) => item.selectionBucket === "EXPLORE")).toHaveLength(1);
    expect(selected.filter((item) => item.selectionBucket === "BACKFILL")).toHaveLength(4);
  });

  it("uses 80 percent foundation, 20 percent review, and no explore under HIGH wellness", () => {
    const selected = selectAdaptiveCandidates(
      [
        ...Array.from({ length: 8 }, (_, index) => candidate(index, 0.2 + index * 0.05)),
        candidate(8, 0.8),
        candidate(9, 0.9),
      ],
      10,
      "FOUNDATION_ONLY",
    );
    expect(selected.filter((item) => item.selectionBucket === "TARGET")).toHaveLength(8);
    expect(selected.filter((item) => item.selectionBucket === "REVIEW")).toHaveLength(2);
    expect(selected.filter((item) => item.selectionBucket === "EXPLORE")).toHaveLength(0);
  });
});
