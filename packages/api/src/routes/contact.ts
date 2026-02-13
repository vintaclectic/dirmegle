/**
 * Contact Routes
 * Handles contact form submissions
 */

import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { getDatabase } from '../db/index.js';

// Categories for contact form
const VALID_CATEGORIES = ['general', 'support', 'report', 'feedback', 'business', 'legal'];

/**
 * Register contact routes
 */
export async function contactRoutes(fastify: FastifyInstance): Promise<void> {
  // Register multipart plugin for file uploads
  await fastify.register(import('@fastify/multipart'), {
    limits: {
      fileSize: 10 * 1024 * 1024, // 10MB max total
      files: 5, // Max 5 files
    },
  });

  /**
   * POST /api/contact
   * Submit a contact form
   */
  fastify.post(
    '/api/contact',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        // Parse multipart form data
        const parts = request.parts();

        const formData: Record<string, string> = {};
        const attachments: Array<{ filename: string; mimetype: string; size: number }> = [];

        for await (const part of parts) {
          if (part.type === 'file') {
            // Handle file upload - for now just log metadata
            // In production, you would save to disk or cloud storage
            const buffer = await part.toBuffer();
            attachments.push({
              filename: part.filename,
              mimetype: part.mimetype,
              size: buffer.length,
            });
          } else {
            // Handle regular field
            formData[part.fieldname] = part.value as string;
          }
        }

        // Validate required fields
        const { name, email, subject, category, message } = formData;

        if (!name?.trim()) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'MISSING_NAME',
              message: 'Name is required',
            },
          });
        }

        if (!email?.trim()) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'MISSING_EMAIL',
              message: 'Email is required',
            },
          });
        }

        // Basic email validation
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'INVALID_EMAIL',
              message: 'Invalid email address',
            },
          });
        }

        if (!subject?.trim()) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'MISSING_SUBJECT',
              message: 'Subject is required',
            },
          });
        }

        if (!message?.trim()) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'MISSING_MESSAGE',
              message: 'Message is required',
            },
          });
        }

        if (message.trim().length < 20) {
          return reply.status(400).send({
            success: false,
            error: {
              code: 'MESSAGE_TOO_SHORT',
              message: 'Message must be at least 20 characters',
            },
          });
        }

        // Validate category
        const validCategory = VALID_CATEGORIES.includes(category || 'general')
          ? (category || 'general')
          : 'general';

        // Create contact submission in database
        const db = getDatabase();
        const id = randomUUID();

        // Create contact_submissions table if it doesn't exist
        db.exec(`
          CREATE TABLE IF NOT EXISTS contact_submissions (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            subject TEXT NOT NULL,
            category TEXT NOT NULL,
            message TEXT NOT NULL,
            attachments TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL DEFAULT 'pending',
            ip_address TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `);

        // Insert submission
        const stmt = db.prepare(`
          INSERT INTO contact_submissions (id, name, email, subject, category, message, attachments, ip_address)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        stmt.run(
          id,
          name.trim(),
          email.trim().toLowerCase(),
          subject.trim(),
          validCategory,
          message.trim(),
          JSON.stringify(attachments),
          request.ip
        );

        console.log(`[Contact] New submission from ${email}: ${subject} (ID: ${id})`);

        return reply.status(201).send({
          success: true,
          data: {
            id,
            message: 'Your message has been received. We will respond within 24-48 hours.',
          },
        });
      } catch (error) {
        console.error('[Contact] Error processing submission:', error);
        return reply.status(500).send({
          success: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Failed to process contact form',
          },
        });
      }
    }
  );
}

export default contactRoutes;
