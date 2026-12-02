import { Router, type NextFunction } from 'express'
import { DirectoryUnavailableError, type MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import type { Response } from 'express'
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts'
import type { IMemberRepository } from '../repositories/interfaces.ts'

// Read-only directory of active members for pickers and filters, safe for every authenticated role
export function createMemberDirectoryRouter(members: IMemberRepository, authMiddleware: any, directory?: MemberDirectoryService): Router {
  const router = Router()
  router.use(authMiddleware)

  router.get('/directory', async (_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (directory) {
        res.status(200).json({ members: await directory.list() })
        return
      }
      const all = await members.findAll()
      res.status(200).json({
        members: all
          .filter((member) => member.isActive)
          .map((member) => ({
            id: member.id,
            username: member.username,
            name: member.name,
            departments: member.departments,
            role: member.role,
            isDepartmentHead: member.isDepartmentHead,
            avatarAttachmentId: member.avatarAttachmentId,
          })),
      })
    } catch (error) {
      if (error instanceof DirectoryUnavailableError) {
        res.status(503).json({ error: 'DirectoryUnavailable', message: error.message })
      } else {
        next(error)
      }
    }
  })

  return router
}
