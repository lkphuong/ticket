import { timingSafeEqual } from 'node:crypto'

const BCRYPT_PREFIX = '$2'

// The directory holds both bcrypt hashes and legacy plain pins, so the format decides how to compare
export async function verifyPin(candidate: string, storedPin: string): Promise<boolean> {
  if (!candidate || !storedPin) return false

  if (storedPin.startsWith(BCRYPT_PREFIX)) {
    try {
      return await Bun.password.verify(candidate, storedPin)
    } catch {
      // A malformed hash can never match, and the caller must not learn why
      return false
    }
  }

  return constantTimeEquals(candidate, storedPin)
}

// Compares equal-length digests so response time does not reveal how many leading characters matched
function constantTimeEquals(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left)
  const rightBytes = Buffer.from(right)
  const length = Math.max(leftBytes.length, rightBytes.length)
  const paddedLeft = Buffer.alloc(length)
  const paddedRight = Buffer.alloc(length)
  leftBytes.copy(paddedLeft)
  rightBytes.copy(paddedRight)
  return timingSafeEqual(paddedLeft, paddedRight) && leftBytes.length === rightBytes.length
}
