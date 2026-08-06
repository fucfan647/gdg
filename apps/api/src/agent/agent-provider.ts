import type { GoogleGenAI } from "@google/genai";
import {
  type AgentRecommendationOutput,
  AgentRecommendationOutputJsonSchema,
  AgentRecommendationOutputSchema,
  type AgentTokenUsage,
} from "@smart-education/contracts";

import { AGENT_SYSTEM_PROMPT } from "./agent-prompt.js";

export interface AgentAcademicContext {
  date: string;
  learning_goal: string;
  profile: {
    grade: 12;
    timezone: string;
    exam_year: number;
    subject_goals: Array<{
      subject_code: string;
      subject_name: string;
      current_score: number;
      target_score: number;
    }>;
  };
  plan: {
    plan_id: string;
    version: number;
    plan_status: string;
    total_study_minutes: number;
    blocks: Array<{
      block_id: string;
      subject_code: string;
      subject: string;
      topic: string;
      activity: string;
      method: string;
      expected_outcome: string;
      intensity: string;
      study_minutes: number;
    }>;
  };
  mastery: Array<{
    skill_id: string;
    subject_code: string;
    probability: number;
    uncertainty: number;
    evidence_count: number;
  }>;
}

export interface AgentProviderResult {
  output: AgentRecommendationOutput;
  modelId: string;
  modelVersion: string;
  tokenUsage: AgentTokenUsage;
}

export interface AgentProvider {
  generateRecommendation(context: AgentAcademicContext): Promise<AgentProviderResult>;
}

export class AgentProviderError extends Error {
  constructor() {
    super("Gemini không thể tạo khuyến nghị lúc này.");
    this.name = "AgentProviderError";
  }
}

export class AgentInvalidOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentInvalidOutputError";
  }
}

export function createGeminiAgentProvider(
  ai: Pick<GoogleGenAI, "models">,
  modelId: string,
): AgentProvider {
  return {
    async generateRecommendation(context) {
      let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
      try {
        response = await ai.models.generateContent({
          model: modelId,
          contents: JSON.stringify(context),
          config: {
            systemInstruction: AGENT_SYSTEM_PROMPT,
            maxOutputTokens: 1_600,
            responseMimeType: "application/json",
            responseJsonSchema: AgentRecommendationOutputJsonSchema,
          },
        });
      } catch {
        throw new AgentProviderError();
      }

      if (!response.text) {
        throw new AgentInvalidOutputError("Gemini không trả về nội dung JSON.");
      }

      let json: unknown;
      try {
        json = JSON.parse(response.text);
      } catch {
        throw new AgentInvalidOutputError("Gemini trả về JSON không hợp lệ.");
      }

      const parsedOutput = AgentRecommendationOutputSchema.safeParse(json);
      if (!parsedOutput.success) {
        throw new AgentInvalidOutputError("Gemini trả về dữ liệu không đúng contract.");
      }

      return {
        output: parsedOutput.data,
        modelId,
        modelVersion: response.modelVersion ?? modelId,
        tokenUsage: {
          prompt_tokens: response.usageMetadata?.promptTokenCount ?? null,
          candidate_tokens: response.usageMetadata?.candidatesTokenCount ?? null,
          total_tokens: response.usageMetadata?.totalTokenCount ?? null,
        },
      };
    },
  };
}
