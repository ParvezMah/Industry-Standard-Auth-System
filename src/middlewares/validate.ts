import { FastifyRequest, FastifyReply } from 'fastify';
import { ZodSchema, ZodError } from 'zod';

type RequestPart = 'body' | 'params' | 'query';

export function validate(schema: ZodSchema, part: RequestPart = 'body') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const data = request[part];
      const parsed = schema.parse(data);
      // Mutate request with parsed/sanitized data
      const req = request as unknown as Record<string, unknown>;
      req[part] = parsed;
    } catch (err) {
      if (err instanceof ZodError) {
        return reply.code(422).send({
          success: false,
          message: 'Validation failed',
          errors: err.flatten().fieldErrors,
        });
      }
      throw err;
    }
  };
}
