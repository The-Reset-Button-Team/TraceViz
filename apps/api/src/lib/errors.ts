import type { FastifyReply } from "fastify";
import type { ErrorCode, ErrorEnvelope } from "../schemas/error.js";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;

  constructor(statusCode: number, code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function buildErrorEnvelope(
  code: ErrorCode,
  message: string,
  requestId: string,
): ErrorEnvelope {
  return {
    error: {
      code,
      message,
      requestId,
    },
  };
}

export function sendError(
  reply: FastifyReply,
  statusCode: number,
  code: ErrorCode,
  message: string,
  requestId: string,
): FastifyReply {
  return reply
    .status(statusCode)
    .send(buildErrorEnvelope(code, message, requestId));
}
