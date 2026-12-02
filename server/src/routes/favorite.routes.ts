import { Router } from 'express';
import { favoriteController } from '../controllers/favorite.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';

export const favoriteRouter = Router();

favoriteRouter.use(requireAuth);

favoriteRouter.get('/', favoriteController.list);
favoriteRouter.post('/:songId', requireCsrf, favoriteController.add);
favoriteRouter.delete('/:songId', requireCsrf, favoriteController.remove);
