import type { Environment } from '../config/environment.ts'

export interface SeedOptions {
  readonly reset: boolean
  readonly assumeYes: boolean
  readonly catalogOnly: boolean
}

// Parses command line flags for the seed script and rejects anything unknown to avoid silent typos
export function parseSeedOptions(argv: readonly string[]): SeedOptions {
  const known = new Set(['--reset', '--yes', '--catalog-only'])
  const unknown = argv.filter((arg) => !known.has(arg))
  if (unknown.length > 0) {
    throw new Error(`Unknown seed option(s): ${unknown.join(', ')}. Supported options: --reset, --yes, --catalog-only.`)
  }
  return { reset: argv.includes('--reset'), assumeYes: argv.includes('--yes'), catalogOnly: argv.includes('--catalog-only') }
}

// Demo data is for development only, so seeding it is refused in production
export function assertSeedAllowed(nodeEnv: Environment): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to seed demo data because NODE_ENV is production.')
  }
}
