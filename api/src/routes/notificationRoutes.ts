import { Router } from 'express'
import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts'
import type { DeadlineService } from '../notifications/deadlineService.ts'
import type { NotificationService } from '../notifications/notificationService.ts'

export function createNotificationRouter(
  notificationService: NotificationService,
  authMiddleware: any,
  deadlineService?: DeadlineService,
): Router {
  const router = Router()

  router.use(authMiddleware)

  // Retrieves personal notification feed and unread counter
  router.get('/', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { username, userId } = req.viewer!
      const notifications = await notificationService.listNotifications(username, userId)
      const unreadCount = notifications.reduce((count, notification) => count + Number(!notification.isRead), 0)

      res.status(200).json({
        notifications,
        unreadCount,
      })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to retrieve notifications.',
      })
    }
  })

  // Marks all notifications of current user as read
  router.patch('/read-all', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const username = req.viewer!.username
      await notificationService.markAllAsRead(username, req.viewer!.userId)
      res.status(200).json({ success: true })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to mark all notifications as read.',
      })
    }
  })

  // Marks a specific notification as read
  router.patch('/:id/read', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      await notificationService.markAsRead(req.params.id, req.viewer!.username, req.viewer!.userId)
      res.status(200).json({ success: true })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to mark notification as read.',
      })
    }
  })

  // Registers a device push token for the authenticated user
  router.post('/devices', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const { token } = req.body ?? {}
      if (!token || typeof token !== 'string' || token.trim() === '') {
        res.status(400).json({
          error: 'ValidationError',
          message: 'Device token is required.',
        })
        return
      }

      await notificationService.registerDeviceToken(req.viewer!.username, token.trim(), req.viewer!.userId)
      res.status(200).json({
        status: 'ok',
        message: 'Device token registered successfully.',
      })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to register device token.',
      })
    }
  })

  // Unregisters a device push token
  router.delete('/devices/:token', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const token = req.params.token
      if (!token || typeof token !== 'string' || token.trim() === '') {
        res.status(400).json({
          error: 'ValidationError',
          message: 'Device token is required.',
        })
        return
      }

      await notificationService.unregisterDeviceToken(token.trim(), req.viewer!.userId)
      res.status(200).json({
        status: 'ok',
        message: 'Device token unregistered successfully.',
      })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to unregister device token.',
      })
    }
  })

  // Triggers immediate deadline inspection across active tickets
  router.post('/check-deadlines', async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!deadlineService) {
        res.status(400).json({
          error: 'NotConfigured',
          message: 'Deadline monitoring service is not configured.',
        })
        return
      }

      const result = await deadlineService.checkDeadlines()
      res.status(200).json({
        status: 'ok',
        ...result,
      })
    } catch (err: any) {
      res.status(500).json({
        error: 'InternalError',
        message: err.message || 'Unable to execute deadline check.',
      })
    }
  })

  return router
}
