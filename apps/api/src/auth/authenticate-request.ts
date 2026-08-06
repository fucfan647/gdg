import { AuthenticationErrorResponseSchema } from "@smart-education/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";

import type { AuthVerifier } from "./firebase-auth.js";

export async function authenticateRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  authVerifier: AuthVerifier,
) {
  const authenticatedUser = await authenticateUserRequest(request, reply, authVerifier);
  return authenticatedUser?.userId ?? null;
}

export async function authenticateUserRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  authVerifier: AuthVerifier,
) {
  const authorization = request.headers.authorization;
  const [scheme, idToken, extraPart] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !idToken || extraPart) {
    reply.code(401).send(
      AuthenticationErrorResponseSchema.parse({
        error: "UNAUTHENTICATED",
        message: "Yêu cầu cần Firebase ID token hợp lệ.",
      }),
    );
    return null;
  }

  try {
    return await authVerifier.verifyIdToken(idToken);
  } catch {
    reply.code(401).send(
      AuthenticationErrorResponseSchema.parse({
        error: "UNAUTHENTICATED",
        message: "Firebase ID token không hợp lệ hoặc đã hết hạn.",
      }),
    );
    return null;
  }
}
