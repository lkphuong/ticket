import { describe, expect, it } from 'bun:test'
import { verifyPin } from './pinVerifier.ts'

const BCRYPT_TEST_COST = 4

describe('verifyPin', () => {
  it('should_accept_when_plain_pin_matches', async () => {
    expect(await verifyPin('1234', '1234')).toBe(true)
  })

  it('should_reject_when_plain_pin_differs_or_has_different_length', async () => {
    expect(await verifyPin('1234', '12345')).toBe(false)
    expect(await verifyPin('1235', '1234')).toBe(false)
  })

  it('should_accept_when_bcrypt_hash_matches', async () => {
    const hash = await Bun.password.hash('1234', { algorithm: 'bcrypt', cost: BCRYPT_TEST_COST })
    expect(await verifyPin('1234', hash)).toBe(true)
    expect(await verifyPin('9999', hash)).toBe(false)
  })

  it('should_reject_when_bcrypt_hash_is_malformed', async () => {
    expect(await verifyPin('1234', '$2b$not-a-hash')).toBe(false)
  })

  it('should_reject_when_candidate_or_stored_pin_is_empty', async () => {
    expect(await verifyPin('', '1234')).toBe(false)
    expect(await verifyPin('1234', '')).toBe(false)
  })
})
