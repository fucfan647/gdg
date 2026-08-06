import type {
  AgentRecommendationOutput,
  DailyPlan,
  MasteryState,
  StudentProfile,
} from "@smart-education/contracts";

import { AgentInvalidOutputError } from "./agent-provider.js";

export function validateAgentRecommendation(
  output: AgentRecommendationOutput,
  profile: StudentProfile,
  plan: DailyPlan,
  mastery: MasteryState[],
) {
  const subjectCodes = new Set(
    profile.admissions_goal.subject_goals.map((goal) => goal.subject_code),
  );
  const planSubjectCodes = new Set(plan.blocks.map((block) => block.subject_code));
  const masteryBySkill = new Map(mastery.map((state) => [state.skill_id, state]));
  const topicKeys = new Set<string>();

  for (const [index, topic] of output.focus_topics.entries()) {
    if (!subjectCodes.has(topic.subject_code)) {
      throw new AgentInvalidOutputError(`focus_topics[${index}] dùng subject_code ngoài hồ sơ.`);
    }

    const topicKey = `${topic.subject_code}:${topic.skill_id ?? "NONE"}`;
    if (topicKeys.has(topicKey)) {
      throw new AgentInvalidOutputError("Gemini trả về focus topic bị lặp.");
    }
    topicKeys.add(topicKey);

    const previousTopic = output.focus_topics[index - 1];
    if (previousTopic && previousTopic.priority_score < topic.priority_score) {
      throw new AgentInvalidOutputError("focus_topics chưa được xếp theo priority_score giảm dần.");
    }

    if (topic.skill_id) {
      const masteryState = masteryBySkill.get(topic.skill_id);
      if (!masteryState || masteryState.subject_code !== topic.subject_code) {
        throw new AgentInvalidOutputError(`focus_topics[${index}] dùng skill_id ngoài mastery.`);
      }
    }

    if (topic.evidence_basis === "MASTERY" && !topic.skill_id) {
      throw new AgentInvalidOutputError("Khuyến nghị dựa trên mastery phải nêu skill_id.");
    }

    if (topic.evidence_basis === "PLAN" && !planSubjectCodes.has(topic.subject_code)) {
      throw new AgentInvalidOutputError("Khuyến nghị dựa trên kế hoạch phải thuộc môn có block.");
    }
  }

  const blockIds = new Set(plan.blocks.map((block) => block.block_id));
  const commentedBlockIds = new Set<string>();
  for (const [index, commentary] of output.plan_commentary.entries()) {
    if (!blockIds.has(commentary.block_id)) {
      throw new AgentInvalidOutputError(
        `plan_commentary[${index}] dùng block_id ngoài kế hoạch hiện hành.`,
      );
    }
    if (commentedBlockIds.has(commentary.block_id)) {
      throw new AgentInvalidOutputError("Gemini trả về plan commentary bị lặp.");
    }
    commentedBlockIds.add(commentary.block_id);
  }
}
