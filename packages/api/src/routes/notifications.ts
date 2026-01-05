/**
 * Notification routes for Dirmegle API
 * Handles notification CRUD operations
 */

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { v4 as uuid } from 'uuid';
import { getDb } from '../db/index.js';

// Schema validation
const getNotificationsSchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(20),
  offset: z.coerce.number().min(0).default(0),
  read: z.enum(['all', 'true', 'false']).default('all'),
  type: z.string().optional(),
});

// Type definitions
interface JwtPayload {
  userId: string;
  email: string;
  username: string;
}

interface DbNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  metadata: string | null;
  read: number;
  created_at: string;
}

// Helper to create notifications (exported for use in other modules)
export function createNotification(
  userId: string,
  type: string,
  title: string,
  message: string,
  metadata?: Record<string, unknown>
): string {
  const db = getDb();
  const id = uuid();

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, metadata, read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
  `).run(id, userId, type, title, message, metadata ? JSON.stringify(metadata) : null);

  return id;
}

export default async function notificationRoutes(fastify: FastifyInstance) {
  // GET /api/notifications - List notifications with pagination
  fastify.get(
    '/api/notifications',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const query = getNotificationsSchema.parse(request.query);
      const db = getDb();

      let whereClause = 'WHERE user_id = ?';
      const params: (string | number)[] = [user.userId];

      if (query.read !== 'all') {
        whereClause += ' AND read = ?';
        params.push(query.read === 'true' ? 1 : 0);
      }

      if (query.type) {
        whereClause += ' AND type = ?';
        params.push(query.type);
      }

      // Get total count
      const countResult = db.prepare(`
        SELECT COUNT(*) as total FROM notifications ${whereClause}
      `).get(...params) as { total: number };

      // Get paginated results
      const notifications = db.prepare(`
        SELECT * FROM notifications
        ${whereClause}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `).all(...params, query.limit, query.offset) as DbNotification[];

      const formattedNotifications = notifications.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        metadata: n.metadata ? JSON.parse(n.metadata) : null,
        read: n.read === 1,
        createdAt: n.created_at,
      }));

      return reply.send({
        success: true,
        data: {
          notifications: formattedNotifications,
          total: countResult.total,
          limit: query.limit,
          offset: query.offset,
          hasMore: query.offset + notifications.length < countResult.total,
        },
      });
    }
  );

  // GET /api/notifications/unread-count - Get unread count
  fastify.get(
    '/api/notifications/unread-count',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const db = getDb();

      const result = db.prepare(`
        SELECT COUNT(*) as count FROM notifications
        WHERE user_id = ? AND read = 0
      `).get(user.userId) as { count: number };

      return reply.send({
        success: true,
        data: { count: result.count },
      });
    }
  );

  // PATCH /api/notifications/:id/read - Mark single notification as read
  fastify.patch(
    '/api/notifications/:id/read',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const { id } = request.params;
      const db = getDb();

      const result = db.prepare(`
        UPDATE notifications SET read = 1
        WHERE id = ? AND user_id = ?
      `).run(id, user.userId);

      if (result.changes === 0) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Notification not found' },
        });
      }

      return reply.send({ success: true, data: { id, read: true } });
    }
  );

  // PATCH /api/notifications/read-all - Mark all as read
  fastify.patch(
    '/api/notifications/read-all',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const db = getDb();

      const result = db.prepare(`
        UPDATE notifications SET read = 1
        WHERE user_id = ? AND read = 0
      `).run(user.userId);

      return reply.send({
        success: true,
        data: { updated: result.changes },
      });
    }
  );

  // DELETE /api/notifications/:id - Delete single notification
  fastify.delete(
    '/api/notifications/:id',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const { id } = request.params;
      const db = getDb();

      const result = db.prepare(`
        DELETE FROM notifications WHERE id = ? AND user_id = ?
      `).run(id, user.userId);

      if (result.changes === 0) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Notification not found' },
        });
      }

      return reply.send({ success: true, data: { deleted: true } });
    }
  );

  // DELETE /api/notifications/clear - Clear all notifications
  fastify.delete(
    '/api/notifications/clear',
    { preHandler: [fastify.verifyJWT] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const user = request.user as JwtPayload;
      const db = getDb();

      const result = db.prepare(`
        DELETE FROM notifications WHERE user_id = ?
      `).run(user.userId);

      return reply.send({
        success: true,
        data: { deleted: result.changes },
      });
    }
  );
}
