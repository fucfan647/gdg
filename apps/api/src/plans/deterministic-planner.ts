import type {
  DailyPlan,
  DailyPlanBlock,
  GenerateDailyPlanRequest,
  StudentProfile,
  WellnessCheckIn,
} from "@smart-education/contracts";

export interface DailyPlanDraft {
  date: string;
  timezone: string;
  plan_status: DailyPlan["plan_status"];
  total_study_minutes: number;
  load_change_percent: number;
  assumptions: string[];
  blocks: Array<Omit<DailyPlanBlock, "block_id">>;
  algorithm_version: DailyPlan["algorithm_version"];
  source_wellness_check_in_id: string | null;
  wellness_policy_version: "wellness-rules-v1" | null;
  source_profile_updated_at: string;
}

interface StudySegment {
  start: number;
  end: number;
}

function timeToMinutes(value: string) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}

function minutesToTime(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function breakMinutesAfterBlock(blockNumber: number) {
  return blockNumber % 2 === 0 ? 15 : 10;
}

function getMaximumSegmentAllocation(length: number, blockOffset: number, blocksAvailable: number) {
  let maximumStudyMinutes = 0;

  for (let blockCount = 1; blockCount <= blocksAvailable; blockCount += 1) {
    let breakMinutes = 0;
    for (let index = 0; index < blockCount - 1; index += 1) {
      breakMinutes += breakMinutesAfterBlock(blockOffset + index + 1);
    }

    const studyMinutes = Math.min(blockCount * 50, length - breakMinutes);
    if (studyMinutes >= blockCount * 25) {
      maximumStudyMinutes = Math.max(maximumStudyMinutes, studyMinutes);
    }
  }

  return maximumStudyMinutes;
}

export function createDeterministicDailyPlan(
  profile: StudentProfile,
  input: GenerateDailyPlanRequest,
  wellnessCheckIn: WellnessCheckIn | null = null,
): DailyPlanDraft {
  if (wellnessCheckIn?.policy.risk_level === "URGENT") {
    return {
      date: input.date,
      timezone: profile.timezone,
      plan_status: "URGENT_SAFETY",
      total_study_minutes: 0,
      load_change_percent: -100,
      assumptions: [
        "Tạm dừng toàn bộ lịch học vì check-in hiện tại cần ưu tiên an toàn.",
        wellnessCheckIn.policy.guidance_message,
      ],
      blocks: [],
      algorithm_version: "deterministic-wellness-v2",
      source_wellness_check_in_id: wellnessCheckIn.check_in_id,
      wellness_policy_version: wellnessCheckIn.policy.policy_version,
      source_profile_updated_at: profile.updated_at,
    };
  }

  const sleepStart = timeToMinutes(profile.target_sleep_window.start);
  const sleepEnd = timeToMinutes(profile.target_sleep_window.end);
  const sleepSegments: StudySegment[] =
    sleepStart < sleepEnd
      ? [{ start: sleepStart, end: sleepEnd }]
      : [
          { start: 0, end: sleepEnd },
          { start: sleepStart, end: 24 * 60 },
        ];
  let removedSleepOverlap = false;
  const studySegments = profile.available_time_windows
    .flatMap((window) => {
      let segments = [{ start: timeToMinutes(window.start), end: timeToMinutes(window.end) }];

      for (const sleepSegment of sleepSegments) {
        segments = segments.flatMap((segment) => {
          if (sleepSegment.end <= segment.start || sleepSegment.start >= segment.end) {
            return [segment];
          }

          removedSleepOverlap = true;
          const remainingSegments: StudySegment[] = [];
          if (sleepSegment.start > segment.start) {
            remainingSegments.push({ start: segment.start, end: sleepSegment.start });
          }
          if (sleepSegment.end < segment.end) {
            remainingSegments.push({ start: sleepSegment.end, end: segment.end });
          }
          return remainingSegments;
        });
      }

      return segments;
    })
    .filter((segment) => segment.end - segment.start >= 25)
    .sort((left, right) => left.start - right.start);

  const requestedStudyMinutes = input.available_minutes ?? 720;
  const scheduledBlocks: Array<{
    start: number;
    end: number;
    breakAfterMinutes: number;
    studyMinutes: number;
  }> = [];
  let remainingStudyMinutes = requestedStudyMinutes;

  for (const [segmentIndex, segment] of studySegments.entries()) {
    if (remainingStudyMinutes < 25 || scheduledBlocks.length >= 12) {
      break;
    }

    const blocksAvailable = 12 - scheduledBlocks.length;
    const maximumAllocation = getMaximumSegmentAllocation(
      segment.end - segment.start,
      scheduledBlocks.length,
      blocksAvailable,
    );
    let segmentAllocation = Math.min(remainingStudyMinutes, maximumAllocation);
    const remainingAfterSegment = remainingStudyMinutes - segmentAllocation;
    const hasFutureSegment = studySegments
      .slice(segmentIndex + 1)
      .some((futureSegment) => futureSegment.end - futureSegment.start >= 25);

    if (
      remainingAfterSegment > 0 &&
      remainingAfterSegment < 25 &&
      hasFutureSegment &&
      segmentAllocation - (25 - remainingAfterSegment) >= 25
    ) {
      segmentAllocation -= 25 - remainingAfterSegment;
    }

    if (segmentAllocation < 25) {
      continue;
    }

    const blockCount = Math.ceil(segmentAllocation / 50);
    const baseBlockMinutes = Math.floor(segmentAllocation / blockCount);
    let extraMinutes = segmentAllocation % blockCount;
    let cursor = segment.start;

    for (let index = 0; index < blockCount; index += 1) {
      const studyMinutes = baseBlockMinutes + (extraMinutes > 0 ? 1 : 0);
      extraMinutes = Math.max(0, extraMinutes - 1);
      const isLastBlockInSegment = index === blockCount - 1;
      const breakAfterMinutes = isLastBlockInSegment
        ? 0
        : breakMinutesAfterBlock(scheduledBlocks.length + 1);

      scheduledBlocks.push({
        start: cursor,
        end: cursor + studyMinutes,
        breakAfterMinutes,
        studyMinutes,
      });
      cursor += studyMinutes + breakAfterMinutes;
    }

    remainingStudyMinutes -= segmentAllocation;
  }

  if (scheduledBlocks.length > 1) {
    for (const block of scheduledBlocks) {
      const otherStudyMinutes = scheduledBlocks.reduce(
        (total, candidate) => total + (candidate === block ? 0 : candidate.studyMinutes),
        0,
      );
      const maximumBlockMinutes = Math.floor((otherStudyMinutes * 0.55) / 0.45);
      if (block.studyMinutes > maximumBlockMinutes && maximumBlockMinutes >= 25) {
        block.studyMinutes = maximumBlockMinutes;
        block.end = block.start + maximumBlockMinutes;
      }
    }
  }

  const baselineStudyMinutes = scheduledBlocks.reduce(
    (total, block) => total + block.studyMinutes,
    0,
  );
  const loadCapPercent = wellnessCheckIn?.policy.load_cap_percent ?? 100;
  const cappedStudyMinutes = Math.floor((baselineStudyMinutes * loadCapPercent) / 100);
  if (cappedStudyMinutes < baselineStudyMinutes) {
    let blockCount = Math.min(
      scheduledBlocks.length,
      Math.floor(cappedStudyMinutes / 15),
      Math.ceil(cappedStudyMinutes / 50),
    );
    if (
      wellnessCheckIn?.policy.risk_level === "HIGH" &&
      cappedStudyMinutes > 25 &&
      scheduledBlocks.length > 1
    ) {
      blockCount = Math.min(
        scheduledBlocks.length,
        Math.floor(cappedStudyMinutes / 15),
        Math.ceil(cappedStudyMinutes / 25),
      );
    }
    const retainedBlocks = scheduledBlocks.slice(0, blockCount);
    if (blockCount > 0) {
      const baseBlockMinutes = Math.floor(cappedStudyMinutes / blockCount);
      let extraMinutes = cappedStudyMinutes % blockCount;
      for (const block of retainedBlocks) {
        block.studyMinutes = baseBlockMinutes + (extraMinutes > 0 ? 1 : 0);
        extraMinutes = Math.max(0, extraMinutes - 1);
      }
      for (const block of retainedBlocks) {
        block.end = block.start + block.studyMinutes;
      }
      for (let index = 1; index < retainedBlocks.length; index += 1) {
        const previousBlock = retainedBlocks[index - 1];
        const block = retainedBlocks[index];
        if (previousBlock && block) {
          block.start = Math.max(block.start, previousBlock.end + previousBlock.breakAfterMinutes);
          block.end = block.start + block.studyMinutes;
        }
      }
      const finalRetainedBlock = retainedBlocks.at(-1);
      if (finalRetainedBlock) finalRetainedBlock.breakAfterMinutes = 0;
    }
    scheduledBlocks.splice(0, scheduledBlocks.length, ...retainedBlocks);
  }

  const totalStudyMinutes = scheduledBlocks.reduce((total, block) => total + block.studyMinutes, 0);
  const subjectPriorities = profile.admissions_goal.subject_goals.map((goal) => ({
    ...goal,
    gap: Math.max(0, goal.target_score - goal.current_score),
    weight: Math.max(0.25, goal.target_score - goal.current_score),
    share: 0,
  }));
  let remainingShare = 1;
  const unassignedPriorities = new Set(subjectPriorities.map((_, index) => index));

  while (unassignedPriorities.size > 0) {
    const totalWeight = [...unassignedPriorities].reduce(
      (total, index) => total + (subjectPriorities[index]?.weight ?? 0),
      0,
    );
    const cappedIndex = [...unassignedPriorities].find((index) => {
      const priority = subjectPriorities[index];
      return priority ? (remainingShare * priority.weight) / totalWeight > 0.55 : false;
    });

    if (cappedIndex === undefined) {
      for (const index of unassignedPriorities) {
        const priority = subjectPriorities[index];
        if (priority) {
          priority.share = (remainingShare * priority.weight) / totalWeight;
        }
      }
      break;
    }

    const cappedPriority = subjectPriorities[cappedIndex];
    if (cappedPriority) {
      cappedPriority.share = 0.55;
    }
    remainingShare -= 0.55;
    unassignedPriorities.delete(cappedIndex);
  }

  const allocatedMinutes = new Map(subjectPriorities.map((priority) => [priority.subject_code, 0]));
  const maxGap = Math.max(...subjectPriorities.map((priority) => priority.gap), 0.1);
  let reviewMinutes = 0;
  const reviewBlockIndexes = new Set<number>();
  for (let index = scheduledBlocks.length - 1; index >= 0; index -= 1) {
    const block = scheduledBlocks[index];
    if (!block) {
      continue;
    }
    reviewBlockIndexes.add(index);
    reviewMinutes += block.studyMinutes;
    if (reviewMinutes / totalStudyMinutes >= 0.1) {
      break;
    }
  }

  const blocks = scheduledBlocks.map((block, index) => {
    const rankedPriorities = [...subjectPriorities].sort((left, right) => {
      const leftDeficit =
        left.share * totalStudyMinutes - (allocatedMinutes.get(left.subject_code) ?? 0);
      const rightDeficit =
        right.share * totalStudyMinutes - (allocatedMinutes.get(right.subject_code) ?? 0);
      return rightDeficit - leftDeficit;
    });
    const selectedPriority =
      rankedPriorities.find(
        (priority) =>
          scheduledBlocks.length === 1 ||
          ((allocatedMinutes.get(priority.subject_code) ?? 0) + block.studyMinutes) /
            totalStudyMinutes <=
            0.55,
      ) ?? rankedPriorities[0];

    if (!selectedPriority) {
      throw new Error("Student profile must include subject goals before planning.");
    }

    allocatedMinutes.set(
      selectedPriority.subject_code,
      (allocatedMinutes.get(selectedPriority.subject_code) ?? 0) + block.studyMinutes,
    );
    const isRecovery = wellnessCheckIn?.policy.risk_level === "HIGH";
    const isReducedLoadReview =
      wellnessCheckIn?.policy.risk_level === "MEDIUM" && index === scheduledBlocks.length - 1;
    const isReview = isRecovery || isReducedLoadReview || reviewBlockIndexes.has(index);
    const priorityScore = selectedPriority.gap / maxGap;

    return {
      start_time: minutesToTime(block.start),
      end_time: minutesToTime(block.end),
      subject_code: selectedPriority.subject_code as "MATH" | "PHYSICS" | "CHEMISTRY",
      subject: selectedPriority.subject_name,
      topic: isReview
        ? "Ôn lặp lại kiến thức đã học"
        : `Củng cố khoảng cách điểm ${selectedPriority.current_score.toFixed(1)} → ${selectedPriority.target_score.toFixed(1)}`,
      activity: isRecovery
        ? `Ôn nhẹ một phần quen thuộc của ${selectedPriority.subject_name}, dừng khi thấy mệt`
        : isReview
          ? `Ôn nhẹ và ghi lỗi trọng tâm của ${selectedPriority.subject_name}`
          : `Active recall phần kiến thức cần củng cố của ${selectedPriority.subject_name}`,
      method: isReview ? ("LIGHT_REVIEW" as const) : ("ACTIVE_RECALL" as const),
      expected_outcome: isReview
        ? "Ghi lại ít nhất 3 lỗi hoặc điểm chưa chắc để kiểm tra lại."
        : `Hoàn thành ${Math.max(5, Math.floor(block.studyMinutes / 5))} lượt active recall và đạt ít nhất 80% tự kiểm tra.`,
      intensity:
        isRecovery || isReview
          ? ("LOW" as const)
          : priorityScore >= 0.67
            ? ("HIGH" as const)
            : priorityScore >= 0.34
              ? ("MEDIUM" as const)
              : ("LOW" as const),
      break_after_minutes: block.breakAfterMinutes,
      study_minutes: block.studyMinutes,
    };
  });

  const assumptions = [
    "Dùng khung giờ rảnh lặp lại từ hồ sơ; chưa có lịch học cố định theo ngày.",
    "Ưu tiên môn dựa trên khoảng cách giữa điểm hiện tại và điểm mục tiêu.",
  ];
  if (removedSleepOverlap) {
    assumptions.push("Đã loại trừ phần khung giờ rảnh trùng với khung giờ ngủ.");
  }
  if (totalStudyMinutes < requestedStudyMinutes) {
    assumptions.push("Tổng thời gian được giới hạn bởi khung giờ khả dụng và tối đa 12 block.");
  }
  if (blocks.length === 0) {
    assumptions.push("Không có khung giờ hợp lệ tối thiểu 25 phút để tạo block học.");
  }
  if (wellnessCheckIn?.policy.risk_level === "MEDIUM") {
    assumptions.push("Đã giảm tải khoảng 20% và đổi block cuối thành ôn nhẹ theo check-in.");
  }
  if (wellnessCheckIn?.policy.risk_level === "HIGH") {
    assumptions.push("Đã giới hạn 50% tải và chỉ giữ hoạt động ôn nhẹ để ưu tiên phục hồi.");
  }

  return {
    date: input.date,
    timezone: profile.timezone,
    plan_status: wellnessCheckIn?.policy.plan_status ?? "NORMAL",
    total_study_minutes: totalStudyMinutes,
    load_change_percent:
      baselineStudyMinutes === 0
        ? 0
        : Math.round((totalStudyMinutes / baselineStudyMinutes - 1) * 100),
    assumptions,
    blocks,
    algorithm_version: "deterministic-wellness-v2",
    source_wellness_check_in_id: wellnessCheckIn?.check_in_id ?? null,
    wellness_policy_version: wellnessCheckIn?.policy.policy_version ?? null,
    source_profile_updated_at: profile.updated_at,
  };
}
