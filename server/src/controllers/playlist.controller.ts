import type { NextFunction, Request, Response } from 'express';
import { playlistService } from '../services/playlist.service.js';
import { sendSuccess } from '../utils/response.js';
import {
  addSongToPlaylistSchema,
  createPlaylistSchema,
  listPlaylistsQuerySchema,
  reorderPlaylistSongsSchema,
  updatePlaylistSchema,
} from '../validators/playlist.validator.js';

export const playlistController = {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listPlaylistsQuerySchema.parse(req.query);
      const result = await playlistService.list(req.user!, query);
      return sendSuccess(res, result.items, 200, result.meta);
    } catch (err) {
      return next(err);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const playlist = await playlistService.getById(req.user!, String(req.params.id));
      return sendSuccess(res, playlist);
    } catch (err) {
      return next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createPlaylistSchema.parse(req.body);
      const created = await playlistService.create(req.user!, input);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const input = updatePlaylistSchema.parse(req.body);
      const updated = await playlistService.update(req.user!, String(req.params.id), input);
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await playlistService.remove(req.user!, String(req.params.id));
      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  },

  async addSong(req: Request, res: Response, next: NextFunction) {
    try {
      const input = addSongToPlaylistSchema.parse(req.body);
      const updated = await playlistService.addSong(
        req.user!,
        String(req.params.id),
        input.songId
      );
      return sendSuccess(res, updated, 201);
    } catch (err) {
      return next(err);
    }
  },

  async removeSong(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await playlistService.removeSong(
        req.user!,
        String(req.params.id),
        String(req.params.songId)
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },

  async reorder(req: Request, res: Response, next: NextFunction) {
    try {
      const input = reorderPlaylistSongsSchema.parse(req.body);
      const updated = await playlistService.reorderSongs(
        req.user!,
        String(req.params.id),
        input.songIds
      );
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  },
};
