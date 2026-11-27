import { Connection, Request, TYPES } from 'tedious'
import type { MssqlConfig } from '../config/environment.ts'
import { ACTIVE_DIRECTORY_STATUS } from './identityProvider.ts'
import type { DirectoryAccount, DirectoryDepartment, IIdentityProvider } from './identityProvider.ts'

const CONNECT_TIMEOUT_MS = 15_000
const REQUEST_TIMEOUT_MS = 15_000

type SqlRow = Record<string, unknown>

interface SqlParameter {
  readonly name: string
  readonly value: string
}

const ACCOUNT_QUERY = `
  SELECT CONVERT(varchar(36), id) AS id, code, sale, name, email, avatar, pin, active, is_locked, trangthai
  FROM dbo.NhanVien2
  WHERE sale = @sale`

const DEPARTMENT_QUERY = `
  SELECT code, name
  FROM dbo.Dept
  WHERE active = 1 AND trangthai = ${ACTIVE_DIRECTORY_STATUS}`

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

// Reads the corporate directory over TDS; the connection is read-only by intent and never written through
export class MssqlIdentityProvider implements IIdentityProvider {
  constructor(private readonly config: MssqlConfig) {}

  async findAccountsBySale(sale: string): Promise<DirectoryAccount[]> {
    const rows = await this.runQueries([{ sql: ACCOUNT_QUERY, parameters: [{ name: 'sale', value: sale }] }])
    const accountRows = rows[0]
    if (accountRows.length === 0) return []

    const ids = accountRows.map((row) => asText(row.id))
    const codes = accountRows.map((row) => asText(row.code))
    const [groupRows, departmentRows] = await this.runQueries([
      this.buildGroupQuery(ids),
      this.buildMembershipQuery(codes),
    ])

    return accountRows.map((row) => this.toAccount(row, groupRows, departmentRows))
  }

  async listDepartments(): Promise<DirectoryDepartment[]> {
    const [rows] = await this.runQueries([{ sql: DEPARTMENT_QUERY, parameters: [] }])
    return rows.map((row) => ({ code: asText(row.code), name: asText(row.name) })).filter((department) => department.code && department.name)
  }

  private toAccount(row: SqlRow, groupRows: SqlRow[], departmentRows: SqlRow[]): DirectoryAccount {
    const id = asText(row.id)
    const code = asText(row.code)
    const email = asText(row.email)
    const avatar = asText(row.avatar)
    return {
      id,
      code,
      sale: asText(row.sale),
      name: asText(row.name),
      email: email || undefined,
      avatar: avatar || undefined,
      pin: typeof row.pin === 'string' ? row.pin : '',
      isActive: row.active === true,
      isLocked: row.is_locked === true,
      status: typeof row.trangthai === 'number' ? row.trangthai : 0,
      groupCodes: groupRows.filter((group) => asText(group.account_id).toLowerCase() === id.toLowerCase()).map((group) => asText(group.code)),
      departments: departmentRows
        .filter((department) => asText(department.user_id) === code)
        .map((department) => ({ code: asText(department.code), name: asText(department.name) })),
    }
  }

  // Groups are keyed by the employee guid; inactive groups grant nothing
  private buildGroupQuery(ids: readonly string[]) {
    const parameters = ids.map((value, index) => ({ name: `id${index}`, value }))
    const placeholders = parameters.map((parameter) => `@${parameter.name}`).join(', ')
    const sql = `
      SELECT CONVERT(varchar(36), gm.manager_id) AS account_id, gi.code
      FROM dbo.Groups_Managers_IC gm
      JOIN dbo.Groups_IC gi ON gi.id = gm.group_id
      WHERE gi.active = 1 AND CONVERT(varchar(36), gm.manager_id) IN (${placeholders})`
    return { sql, parameters }
  }

  // Department membership is keyed by the employee code, and only in-service rows count
  private buildMembershipQuery(codes: readonly string[]) {
    const parameters = codes.map((value, index) => ({ name: `code${index}`, value }))
    const placeholders = parameters.map((parameter) => `@${parameter.name}`).join(', ')
    const sql = `
      SELECT p.user_id, d.code, d.name
      FROM dbo.NhanVien_PhongBan p
      JOIN dbo.Dept d ON d.code = p.dept_id
      WHERE p.trangthai = ${ACTIVE_DIRECTORY_STATUS} AND d.active = 1 AND d.trangthai = ${ACTIVE_DIRECTORY_STATUS}
        AND p.user_id IN (${placeholders})`
    return { sql, parameters }
  }

  // Opens one connection, runs the statements in order and always closes it
  private async runQueries(statements: ReadonlyArray<{ sql: string; parameters: readonly SqlParameter[] }>): Promise<SqlRow[][]> {
    const connection = await this.connect()
    try {
      const results: SqlRow[][] = []
      for (const statement of statements) {
        results.push(await this.execute(connection, statement.sql, statement.parameters))
      }
      return results
    } finally {
      connection.close()
    }
  }

  private connect(): Promise<Connection> {
    return new Promise((resolve, reject) => {
      const connection = new Connection({
        server: this.config.host,
        authentication: { type: 'default', options: { userName: this.config.user, password: this.config.password } },
        options: {
          port: this.config.port,
          database: this.config.database,
          encrypt: this.config.encrypt,
          trustServerCertificate: true,
          connectTimeout: CONNECT_TIMEOUT_MS,
          requestTimeout: REQUEST_TIMEOUT_MS,
          readOnlyIntent: true,
          rowCollectionOnRequestCompletion: true,
        },
      })
      connection.on('connect', (error) => {
        if (error) reject(new Error(`Directory connection failed: ${error.message}`))
        else resolve(connection)
      })
      connection.connect()
    })
  }

  private execute(connection: Connection, sql: string, parameters: readonly SqlParameter[]): Promise<SqlRow[]> {
    return new Promise((resolve, reject) => {
      const request = new Request(sql, (error, _rowCount, rows) => {
        if (error) {
          reject(new Error(`Directory query failed: ${error.message}`))
          return
        }
        resolve(
          (rows as Array<Array<{ metadata: { colName: string }; value: unknown }>>).map((columns) =>
            Object.fromEntries(columns.map((column) => [column.metadata.colName, column.value])),
          ),
        )
      })
      for (const parameter of parameters) {
        request.addParameter(parameter.name, TYPES.NVarChar, parameter.value)
      }
      connection.execSql(request)
    })
  }
}
