// Environment configuration loader with runtime validation

export type Environment = 'development' | 'staging' | 'production'

export interface AppConfig {
  readonly nodeEnv: Environment
  readonly port: number
  readonly mongodbUri?: string
  readonly mongodbDbName: string
  readonly uploadDir: string
  // Corporate directory that owns identities; development may omit it and use the in-memory demo directory
  readonly mssql?: MssqlConfig
  readonly headGroupCode: string
}

export interface MssqlConfig {
  readonly host: string
  readonly port: number
  readonly database: string
  readonly user: string
  readonly password: string
  readonly encrypt: boolean
}

const DEFAULT_PORT = 3001
const DEFAULT_DATABASE_NAME = 'ticket'
const DEFAULT_UPLOAD_DIR = './uploads'
const MAX_NETWORK_PORT = 65535
const DEFAULT_MSSQL_PORT = 1433
const DEFAULT_HEAD_GROUP_CODE = 'TTNV_TBP'
const MSSQL_REQUIRED_VARIABLES = ['MSSQL_HOST', 'MSSQL_DATABASE', 'MSSQL_USER', 'MSSQL_PASSWORD'] as const

// Parses and validates port value to ensure bounded numeric network port
function parsePort(value: string | undefined, defaultPort: number): number {
  if (!value) return defaultPort
  const parsed = parseInt(value, 10)
  if (Number.isNaN(parsed) || parsed <= 0 || parsed > MAX_NETWORK_PORT) {
    throw new Error(`Invalid PORT environment variable: ${value}`)
  }
  return parsed
}

// Validates deployment environment name to prevent configuration drift
function parseEnvironment(value: string | undefined): Environment {
  if (!value) return 'development'
  const normalized = value.trim().toLowerCase()
  if (normalized === 'development' || normalized === 'staging' || normalized === 'production') {
    return normalized
  }
  throw new Error(`Invalid NODE_ENV environment variable: ${value}. Expected development, staging, or production.`)
}

// Production must sign users in against the corporate directory, so its connection settings are mandatory
function assertProductionVariables(env: Record<string, string | undefined>): void {
  const missing = MSSQL_REQUIRED_VARIABLES.filter((name) => !env[name]?.trim())
  if (missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(', ')}.`)
  }
}

// Builds the directory settings only when every required variable is present
function parseMssqlConfig(env: Record<string, string | undefined>): MssqlConfig | undefined {
  if (MSSQL_REQUIRED_VARIABLES.some((name) => !env[name]?.trim())) return undefined
  return {
    host: env.MSSQL_HOST!.trim(),
    port: parsePort(env.MSSQL_PORT, DEFAULT_MSSQL_PORT),
    database: env.MSSQL_DATABASE!.trim(),
    user: env.MSSQL_USER!.trim(),
    password: env.MSSQL_PASSWORD!,
    encrypt: env.MSSQL_ENCRYPT?.trim().toLowerCase() === 'true',
  }
}

// Pure factory function constructing validated immutable application config
export function loadEnvironmentConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const nodeEnv = parseEnvironment(env.NODE_ENV)
  if (nodeEnv === 'production') assertProductionVariables(env)

  return {
    nodeEnv,
    port: parsePort(env.PORT, DEFAULT_PORT),
    mongodbUri: env.MONGODB_URI?.trim() || undefined,
    mongodbDbName: env.MONGODB_DB_NAME?.trim() || DEFAULT_DATABASE_NAME,
    uploadDir: env.UPLOAD_DIR?.trim() || DEFAULT_UPLOAD_DIR,
    mssql: parseMssqlConfig(env),
    headGroupCode: env.TICKET_HEAD_GROUP_CODE?.trim() || DEFAULT_HEAD_GROUP_CODE,
  }
}

// Returns the configured MongoDB connection string or fails fast with an actionable message
export function requireMongoUri(config: AppConfig): string {
  if (!config.mongodbUri) {
    throw new Error('MONGODB_URI environment variable is required to start the API. Set it in api/.env.')
  }
  return config.mongodbUri
}
