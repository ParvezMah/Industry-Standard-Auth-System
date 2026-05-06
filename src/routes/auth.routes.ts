import { FastifyInstance } from 'fastify';
import {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
} from '../controllers/auth.controller';
import { authenticate } from '../middlewares/authenticate';
import { validate } from '../middlewares/validate';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  verifyEmailSchema,
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  ChangePasswordInput,
} from '../validators/auth.validators';

export async function authRoutes(fastify: FastifyInstance) {
  // Public routes
  fastify.post<{ Body: RegisterInput }>('/register', { preHandler: [validate(registerSchema)] }, register);
  fastify.post<{ Body: LoginInput }>('/login', { preHandler: [validate(loginSchema)] }, login);
  fastify.post('/refresh-token', refreshToken);
  fastify.post<{ Body: { token: string } }>('/verify-email', { preHandler: [validate(verifyEmailSchema)] }, verifyEmail);
  fastify.post<{ Body: ForgotPasswordInput }>('/forgot-password', { preHandler: [validate(forgotPasswordSchema)] }, forgotPassword);
  fastify.post<{ Body: ResetPasswordInput }>('/reset-password', { preHandler: [validate(resetPasswordSchema)] }, resetPassword);

  // Protected routes
  fastify.post('/logout', { preHandler: [authenticate] }, logout);
  fastify.post('/logout-all', { preHandler: [authenticate] }, logoutAll);
  fastify.post('/resend-verification', { preHandler: [authenticate] }, resendVerification);
  fastify.post<{ Body: ChangePasswordInput }>('/change-password', {
    preHandler: [authenticate, validate(changePasswordSchema)],
  }, changePassword);
}
