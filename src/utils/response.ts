import { FastifyReply } from 'fastify';
import { ApiResponse } from '../types';

export function sendSuccess<T>(
  reply: FastifyReply,
  data: T,
  message = 'Success',
  statusCode = 200,
): FastifyReply {
  const response: ApiResponse<T> = { success: true, message, data };
  return reply.code(statusCode).send(response);
}

export function sendError(
  reply: FastifyReply,
  message: string,
  statusCode = 400,
  errors?: unknown,
): FastifyReply {
  const response: ApiResponse = { success: false, message };
  if (errors !== undefined) {
    response.errors = errors;
  }
  return reply.code(statusCode).send(response);
}

export function sendCreated<T>(
  reply: FastifyReply,
  data: T,
  message = 'Created successfully',
): FastifyReply {
  return sendSuccess(reply, data, message, 201);
}

export function sendUnauthorized(reply: FastifyReply, message = 'Unauthorized'): FastifyReply {
  return sendError(reply, message, 401);
}

export function sendForbidden(reply: FastifyReply, message = 'Forbidden'): FastifyReply {
  return sendError(reply, message, 403);
}

export function sendNotFound(reply: FastifyReply, message = 'Not found'): FastifyReply {
  return sendError(reply, message, 404);
}

export function sendTooManyRequests(reply: FastifyReply, message = 'Too many requests'): FastifyReply {
  return sendError(reply, message, 429);
}
