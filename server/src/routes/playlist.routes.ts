import { Router } from 'express';
import { playlistController } from '../controllers/playlist.controller.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';

export const playlistRouter = Router();

playlistRouter.use(requireAuth);

playlistRouter.get('/', playlistController.list);
playlistRouter.post('/', requireCsrf, playlistController.create);
playlistRouter.get('/:id', playlistController.getById);
playlistRouter.patch('/:id', requireCsrf, playlistController.update);
playlistRouter.delete('/:id', requireCsrf, playlistController.remove);

playlistRouter.post('/:id/songs', requireCsrf, playlistController.addSong);
playlistRouter.delete('/:id/songs/:songId', requireCsrf, playlistController.removeSong);
playlistRouter.patch('/:id/reorder', requireCsrf, playlistController.reorder);
