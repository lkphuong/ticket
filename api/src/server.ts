import { createApp } from './app.ts'
import { MongoSessionService } from './auth/mongoSessionService.ts'
import { loadEnvironmentConfig, requireMongoUri } from './config/environment.ts'
import { createDatabaseConnection } from './db/connection.ts'
import { runMigrations } from './db/migrator.ts'
import { DepartmentSyncService } from './identity/departmentSyncService.ts'
import { MemberDirectoryService } from './identity/memberDirectoryService.ts'
import { MssqlIdentityProvider } from './identity/mssqlIdentityProvider.ts'
import { DeadlineService } from './notifications/deadlineService.ts'
import { NotificationService } from './notifications/notificationService.ts'
import { FirebasePushGateway } from './notifications/pushGateway.ts'
import { MongoTicketStore } from './repositories/mongoTicketStore.ts'

// Entrypoint executing HTTP listener
const config = loadEnvironmentConfig()

// Fail fast when MongoDB is not configured instead of silently falling back to memory
const connection = createDatabaseConnection(requireMongoUri(config), config.mongodbDbName)
await runMigrations(connection.db)
const store = new MongoTicketStore(connection.db)
const pushGateway = new FirebasePushGateway()

// The corporate directory owns identities and departments; mirror departments before serving requests
if (!config.mssql) throw new Error('MSSQL_HOST, MSSQL_DATABASE, MSSQL_USER and MSSQL_PASSWORD must be set to start the API.')
const identityProvider = new MssqlIdentityProvider(config.mssql)
await new DepartmentSyncService(store.departments, identityProvider).syncAll()
const memberDirectory = new MemberDirectoryService(identityProvider, store.members, config.headGroupCode)
const notificationService = new NotificationService(store, undefined, () => new Date(), pushGateway, memberDirectory)
const deadlineService = new DeadlineService(store, notificationService)

// Activate hourly periodic scan in production process
deadlineService.startHourlySchedule()

const app = createApp(config, {
  store,
  notificationService,
  deadlineService,
  pushGateway,
  identityProvider,
  memberDirectory,
  sessionService: new MongoSessionService(connection.db),
})

const server = app.listen(config.port, () => {
  // Output technical operational state
  console.log(`API server listening on port ${config.port} [env=${config.nodeEnv}]`)
})

// Graceful termination handling
function terminate(signal: string): void {
  console.log(`Received ${signal}, shutting down server gracefully...`)
  deadlineService.stopHourlySchedule()
  server.close(() => {
    connection.close().finally(() => process.exit(0))
  })
}

process.on('SIGINT', () => terminate('SIGINT'))
process.on('SIGTERM', () => terminate('SIGTERM'))
