import {
  ContentDuplicateErrorResponseSchema,
  ContentQuestionInputSchema,
  ContentQuestionNotFoundErrorResponseSchema,
  ContentQuestionResponseSchema,
  ContentReviewDecisionRequestSchema,
  ContentReviewQueueResponseSchema,
  ContentSourceConflictErrorResponseSchema,
  ContentSourceNotFoundErrorResponseSchema,
  ContentSourceResponseSchema,
  ContentStateConflictErrorResponseSchema,
  CreateContentSourceRequestSchema,
  ForbiddenErrorResponseSchema,
  QuestionIdParamsSchema,
  QuestionRevisionIdParamsSchema,
  ValidationErrorResponseSchema,
} from "@smart-education/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { authenticateUserRequest } from "../auth/authenticate-request.js";
import type { AuthVerifier } from "../auth/firebase-auth.js";
import type { ContentStore } from "./content-store.js";

export async function registerContentRoutes(
  app: FastifyInstance,
  contentStore: ContentStore,
  authVerifier: AuthVerifier,
) {
  const authenticateReviewer = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await authenticateUserRequest(request, reply, authVerifier);
    if (!user) {
      return null;
    }
    if (!user.isContentReviewer) {
      reply.code(403).send(
        ForbiddenErrorResponseSchema.parse({
          error: "FORBIDDEN",
          message: "Tài khoản cần quyền content_reviewer để quản lý ngân hàng câu hỏi.",
        }),
      );
      return null;
    }
    return user;
  };

  const writeRouteConfig = {
    config: {
      rateLimit: {
        max: 30,
        timeWindow: "1 minute",
      },
    },
  };

  app.post("/v1/content/sources", writeRouteConfig, async (request, reply) => {
    const reviewer = await authenticateReviewer(request, reply);
    if (!reviewer) {
      return reply;
    }

    const parsedRequest = CreateContentSourceRequestSchema.safeParse(request.body);
    if (!parsedRequest.success) {
      return reply.code(400).send(
        ValidationErrorResponseSchema.parse({
          error: "INVALID_REQUEST",
          issues: parsedRequest.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        }),
      );
    }

    const outcome = await contentStore.createSource(reviewer.userId, parsedRequest.data);
    if (outcome.kind === "conflict") {
      return reply.code(409).send(
        ContentSourceConflictErrorResponseSchema.parse({
          error: "SOURCE_ALREADY_EXISTS",
          message: "Checksum này đã được đăng ký cho một nguồn nội dung khác.",
        }),
      );
    }
    return reply.code(201).send(ContentSourceResponseSchema.parse({ source: outcome.source }));
  });

  app.post("/v1/content/questions", writeRouteConfig, async (request, reply) => {
    const reviewer = await authenticateReviewer(request, reply);
    if (!reviewer) {
      return reply;
    }

    const parsedRequest = ContentQuestionInputSchema.safeParse(request.body);
    if (!parsedRequest.success) {
      return reply.code(400).send(
        ValidationErrorResponseSchema.parse({
          error: "INVALID_REQUEST",
          issues: parsedRequest.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        }),
      );
    }

    const outcome = await contentStore.createQuestion(reviewer.userId, parsedRequest.data);
    if (outcome.kind === "source_not_found") {
      return reply.code(404).send(
        ContentSourceNotFoundErrorResponseSchema.parse({
          error: "SOURCE_NOT_FOUND",
          message: "Không tìm thấy source_id đã đăng ký.",
        }),
      );
    }
    if (outcome.kind === "duplicate") {
      return reply.code(409).send(
        ContentDuplicateErrorResponseSchema.parse({
          error: "DUPLICATE_CONTENT",
          message: "Nội dung câu hỏi trùng với một câu hỏi ổn định khác.",
        }),
      );
    }
    if (outcome.kind !== "created") {
      throw new Error("New question creation returned an impossible state.");
    }
    return reply
      .code(201)
      .send(ContentQuestionResponseSchema.parse({ question: outcome.question }));
  });

  app.post(
    "/v1/content/questions/:question_id/revisions",
    writeRouteConfig,
    async (request, reply) => {
      const reviewer = await authenticateReviewer(request, reply);
      if (!reviewer) {
        return reply;
      }

      const parsedParams = QuestionIdParamsSchema.safeParse(request.params);
      const parsedRequest = ContentQuestionInputSchema.safeParse(request.body);
      if (!parsedParams.success || !parsedRequest.success) {
        const issues = [
          ...(parsedParams.success ? [] : parsedParams.error.issues),
          ...(parsedRequest.success ? [] : parsedRequest.error.issues),
        ];
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }

      const outcome = await contentStore.createRevision(
        reviewer.userId,
        parsedParams.data.question_id,
        parsedRequest.data,
      );
      if (outcome.kind === "source_not_found") {
        return reply.code(404).send(
          ContentSourceNotFoundErrorResponseSchema.parse({
            error: "SOURCE_NOT_FOUND",
            message: "Không tìm thấy source_id đã đăng ký.",
          }),
        );
      }
      if (outcome.kind === "question_not_found") {
        return reply.code(404).send(
          ContentQuestionNotFoundErrorResponseSchema.parse({
            error: "QUESTION_NOT_FOUND",
            message: "Không tìm thấy question_id cần tạo revision.",
          }),
        );
      }
      if (outcome.kind === "duplicate") {
        return reply.code(409).send(
          ContentDuplicateErrorResponseSchema.parse({
            error: "DUPLICATE_CONTENT",
            message: "Nội dung câu hỏi trùng với một câu hỏi ổn định khác.",
          }),
        );
      }
      if (outcome.kind === "state_conflict") {
        return reply.code(409).send(
          ContentStateConflictErrorResponseSchema.parse({
            error: "CONTENT_STATE_CONFLICT",
            message: "Câu hỏi đang có một revision ở trạng thái DRAFT hoặc IN_REVIEW.",
          }),
        );
      }
      return reply
        .code(201)
        .send(ContentQuestionResponseSchema.parse({ question: outcome.question }));
    },
  );

  app.post(
    "/v1/content/question-revisions/:question_revision_id/submit-review",
    writeRouteConfig,
    async (request, reply) => {
      const reviewer = await authenticateReviewer(request, reply);
      if (!reviewer) {
        return reply;
      }

      const parsedParams = QuestionRevisionIdParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: parsedParams.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }

      const outcome = await contentStore.submitForReview(
        reviewer.userId,
        parsedParams.data.question_revision_id,
      );
      if (outcome.kind === "question_not_found") {
        return reply.code(404).send(
          ContentQuestionNotFoundErrorResponseSchema.parse({
            error: "QUESTION_NOT_FOUND",
            message: "Không tìm thấy revision cần gửi duyệt.",
          }),
        );
      }
      if (outcome.kind === "state_conflict") {
        return reply.code(409).send(
          ContentStateConflictErrorResponseSchema.parse({
            error: "CONTENT_STATE_CONFLICT",
            message: "Chỉ revision DRAFT không có conflict mới được gửi duyệt.",
          }),
        );
      }
      return reply.send(ContentQuestionResponseSchema.parse({ question: outcome.question }));
    },
  );

  app.get("/v1/content/review-queue", async (request, reply) => {
    const reviewer = await authenticateReviewer(request, reply);
    if (!reviewer) {
      return reply;
    }
    return reply.send(
      ContentReviewQueueResponseSchema.parse({ items: await contentStore.listReviewQueue() }),
    );
  });

  app.post(
    "/v1/content/question-revisions/:question_revision_id/review",
    writeRouteConfig,
    async (request, reply) => {
      const reviewer = await authenticateReviewer(request, reply);
      if (!reviewer) {
        return reply;
      }

      const parsedParams = QuestionRevisionIdParamsSchema.safeParse(request.params);
      const parsedRequest = ContentReviewDecisionRequestSchema.safeParse(request.body);
      if (!parsedParams.success || !parsedRequest.success) {
        const issues = [
          ...(parsedParams.success ? [] : parsedParams.error.issues),
          ...(parsedRequest.success ? [] : parsedRequest.error.issues),
        ];
        return reply.code(400).send(
          ValidationErrorResponseSchema.parse({
            error: "INVALID_REQUEST",
            issues: issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );
      }

      const outcome = await contentStore.review(
        reviewer.userId,
        parsedParams.data.question_revision_id,
        parsedRequest.data,
      );
      if (outcome.kind === "question_not_found") {
        return reply.code(404).send(
          ContentQuestionNotFoundErrorResponseSchema.parse({
            error: "QUESTION_NOT_FOUND",
            message: "Không tìm thấy revision cần duyệt.",
          }),
        );
      }
      if (outcome.kind === "state_conflict") {
        return reply.code(409).send(
          ContentStateConflictErrorResponseSchema.parse({
            error: "CONTENT_STATE_CONFLICT",
            message: "Chỉ revision IN_REVIEW không có conflict mới được quyết định.",
          }),
        );
      }
      return reply.send(ContentQuestionResponseSchema.parse({ question: outcome.question }));
    },
  );
}
