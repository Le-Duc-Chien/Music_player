import { Router } from 'express';
import { historyController } from '../controllers/history.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';

export const historyRouter = Router();

historyRouter.use(requireAuth);

historyRouter.get('/', historyController.list);
historyRouter.post('/', requireCsrf, historyController.record);
historyRouter.delete('/', requireCsrf, historyController.clearAll);
historyRouter.delete('/:id', requireCsrf, historyController.removeOne);
