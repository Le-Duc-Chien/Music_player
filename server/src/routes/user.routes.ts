import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { userController } from '../controllers/user.controller.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js';
import {
  adminCreateUserSchema,
  listUsersQuerySchema,
  updateMeSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  uuidParamSchema,
} from '../validators/user.validator.js';

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get('/me', userController.getMe);
userRouter.patch('/me', requireCsrf, validateBody(updateMeSchema), userController.updateMe);

// Admin-only user management
userRouter.get(
  '/',
  requireRole(UserRole.ADMIN),
  validateQuery(listUsersQuerySchema),
  userController.listUsers
);
userRouter.post(
  '/',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateBody(adminCreateUserSchema),
  userController.createUser
);
userRouter.patch(
  '/:id/role',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(updateUserRoleSchema),
  userController.updateRole
);
userRouter.patch(
  '/:id/status',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateParams(uuidParamSchema),
  validateBody(updateUserStatusSchema),
  userController.updateStatus
);
userRouter.delete(
  '/:id',
  requireRole(UserRole.ADMIN),
  requireCsrf,
  validateParams(uuidParamSchema),
  userController.deleteUser
);
