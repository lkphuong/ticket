import { Router } from 'express'
import type { Request, Response } from 'express'
import {
  AccountLockedError,
  AccountNoDepartmentError,
  AuthenticationError,
  AuthService,
  ProfileValidationError,
  toUserProfile,
} from '../auth/authService.ts'
import { DirectoryUnavailableError } from '../identity/memberDirectoryService.ts'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts'
import { createRateLimiter, resolveAccountIdentifierKey, resolveClientAddressKey } from '../middleware/rateLimiter.ts'

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000
const MAX_REQUESTS_PER_ADDRESS = 60
const MAX_REQUESTS_PER_ACCOUNT = 10
const ACCOUNT_IDENTIFIER_FIELDS = ['username'] as const

export interface AuthRateLimitOptions {
  readonly windowMs: number
  readonly maxRequestsPerAddress: number
  readonly maxRequestsPerAccount: number
}

const DEFAULT_RATE_LIMITS: AuthRateLimitOptions = {
  windowMs: RATE_LIMIT_WINDOW_MS,
  maxRequestsPerAddress: MAX_REQUESTS_PER_ADDRESS,
  maxRequestsPerAccount: MAX_REQUESTS_PER_ACCOUNT,
}

// Limits sign-in attempts per client address and per account so a pin cannot be brute forced
function createLoginLimiters(scope: string, limits: AuthRateLimitOptions) {
  return [
    createRateLimiter({
      windowMs: limits.windowMs,
      maxRequests: limits.maxRequestsPerAddress,
      resolveKey: resolveClientAddressKey(scope),
    }),
    createRateLimiter({
      windowMs: limits.windowMs,
      maxRequests: limits.maxRequestsPerAccount,
      resolveKey: resolveAccountIdentifierKey(scope, ACCOUNT_IDENTIFIER_FIELDS),
    }),
  ]
}

export function createAuthRouter(
  authService: AuthService,
  authMiddleware: any,
  rateLimits: AuthRateLimitOptions = DEFAULT_RATE_LIMITS,
): Router {
  const router = Router()

  router.post('/login', ...createLoginLimiters('login', rateLimits), async (req: Request, res: Response): Promise<void> => {
    try {
      const { username, password } = req.body ?? {}
      const result = await authService.login(username, password)
      res.status(200).json(result)
    } catch (err) {
      if (err instanceof AccountNoDepartmentError) {
        res.status(403).json({ error: 'AccountNoDepartment', message: err.message })
        return
      }
      if (err instanceof AccountLockedError) {
        res.status(403).json({
          error: 'AccountLocked',
          message: err.message,
        })
        return
      }
      if (err instanceof AuthenticationError) {
        res.status(401).json({
          error: 'Unauthorized',
          message: err.message,
        })
        return
      }
      res.status(500).json({
        error: 'InternalError',
        message: 'An unexpected authentication error occurred.',
      })
    }
  })

  // Exposes the departments known to the app for pickers and filters
  router.get('/departments', authMiddleware, async (_req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json({ departments: await authService.getDepartments() })
    } catch (error) {
      res.status(error instanceof DirectoryUnavailableError ? 503 : 500).json({
        error: error instanceof DirectoryUnavailableError ? 'DirectoryUnavailable' : 'InternalError',
        message: 'Không thể tải danh sách phòng ban.',
      })
    }
  })

  router.get('/me', authMiddleware, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.viewer?.userId) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication required.' })
      return
    }

    const member = req.member
    if (!member) {
      res.status(200).json({
        user: req.viewer,
      })
      return
    }

    res.status(200).json({ user: toUserProfile(member) })
  })

  // Updates the profile picture, or removes it when avatarAttachmentId is null
  router.patch('/profile', authMiddleware, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.viewer?.userId) {
        res.status(401).json({ error: 'Unauthorized', message: 'Authentication required.' })
        return
      }

      const { avatarAttachmentId } = req.body ?? {}
      if (avatarAttachmentId !== null && typeof avatarAttachmentId !== 'string') {
        res.status(400).json({ error: 'ValidationError', message: 'avatarAttachmentId must be an attachment id or null.' })
        return
      }
      const updated = await authService.updateAvatar(req.viewer.userId, avatarAttachmentId)
      res.status(200).json({ user: toUserProfile({ ...updated, name: req.viewer.name, username: req.viewer.username, departments: [...req.viewer.departments], role: req.viewer.role, isDepartmentHead: req.viewer.isDepartmentHead }) })
    } catch (err) {
      if (err instanceof ProfileValidationError) {
        res.status(400).json({
          error: 'ValidationError',
          message: err.message,
        })
        return
      }
      res.status(500).json({
        error: 'InternalError',
        message: 'Unable to update profile.',
      })
    }
  })

  router.post('/logout', authMiddleware, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (req.sessionToken) {
      await authService.logout(req.sessionToken)
    }
    res.status(200).json({
      status: 'ok',
      message: 'Session terminated.',
    })
  })

  return router
}
