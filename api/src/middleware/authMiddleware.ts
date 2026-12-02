import type { NextFunction, Request, Response } from 'express'
import type { SessionData, ISessionService } from '../auth/sessionService.ts'
import { DirectoryUnavailableError, type MemberDirectoryService } from '../identity/memberDirectoryService.ts'
import type { DbMember, IMemberRepository } from '../repositories/interfaces.ts'

export interface AuthenticatedRequest extends Request {
  viewer?: SessionData
  sessionToken?: string
  member?: DbMember
}

// Extracts session token from headers
function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim()
  }
  const customHeader = req.headers['x-session-token']
  if (typeof customHeader === 'string' && customHeader.length > 0) {
    return customHeader.trim()
  }
  return null
}

// Factory constructing authentication verification middleware
export function createAuthMiddleware(sessionService: ISessionService, memberRepo: IMemberRepository, directory?: MemberDirectoryService) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    const token = extractToken(req)
    if (!token) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication token required.',
      })
      return
    }

    try {
      const session = await sessionService.getSession(token)
      if (!session) {
        res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired session token.' })
        return
      }

      const local = await memberRepo.findById(session.userId)
      if (!local?.isActive) {
        res.status(403).json({ error: 'Forbidden', message: 'Account is deactivated or does not exist.' })
        return
      }
      const snapshot = await directory?.snapshot()
      const person = snapshot?.byId.get(session.userId)
      if (snapshot && !person) {
        res.status(403).json({ error: 'Forbidden', message: 'Account is deactivated or does not exist.' })
        return
      }
      const member: DbMember = person ? {
        ...local, ...person, departments: [...person.departments], role: person.isDepartmentHead ? 'head' : 'staff',
      } : local
      req.member = member
      req.viewer = {
        ...session,
        username: member.username,
        name: member.name,
        departments: member.departments,
        role: member.role,
        isDepartmentHead: member.isDepartmentHead,
      }
      req.sessionToken = token
      next()
    } catch (error) {
      if (error instanceof DirectoryUnavailableError) {
        res.status(503).json({ error: 'DirectoryUnavailable', message: error.message })
      } else {
        next(error)
      }
    }
  }
}

// Role-based access control guard
export function requireRoles(...allowedRoles: Array<'staff' | 'head'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.viewer) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      })
      return
    }

    if (!allowedRoles.includes(req.viewer.role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Access denied: insufficient role privileges.',
      })
      return
    }

    next()
  }
}

// Department head access guard
export function requireDepartmentHead() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.viewer) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      })
      return
    }

    if (!req.viewer.isDepartmentHead) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Access denied: requires Department Head.',
      })
      return
    }

    next()
  }
}
