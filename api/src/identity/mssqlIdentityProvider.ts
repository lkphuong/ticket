import { Connection, Request, TYPES } from 'tedious'
import type { MssqlConfig } from '../config/environment.ts'
import { ACTIVE_DIRECTORY_STATUS, orderedDepartments } from './identityProvider.ts'
import type { CorporateDirectory, DirectoryAccount, DirectoryDepartment, DirectoryPerson, IIdentityProvider } from './identityProvider.ts'

const CONNECT_TIMEOUT_MS = 15_000
const REQUEST_TIMEOUT_MS = 15_000

type SqlRow = Record<string, unknown>

interface SqlParameter {
  readonly name: string
  readonly value: string
}

const ACTIVE_DEPARTMENT = `d.active = 1 AND d.trangthai = ${ACTIVE_DIRECTORY_STATUS}`
const ACTIVE_MEMBERSHIP = `p.trangthai = ${ACTIVE_DIRECTORY_STATUS} AND ${ACTIVE_DEPARTMENT}`
const DEPARTMENT_QUERY = `
  SELECT 'department' AS kind, d.code, d.name
  FROM dbo.Dept d WHERE ${ACTIVE_DEPARTMENT}`

const ACCOUNT_QUERY = `
  SELECT 'account' AS kind, CONVERT(varchar(36), id) AS id, code, sale, name, email, avatar, pin, active, is_locked, trangthai
  FROM dbo.NhanVien2 WHERE sale = @sale;

  SELECT 'group' AS kind, CONVERT(varchar(36), n.id) AS id, g.code
  FROM dbo.NhanVien2 n
  JOIN dbo.Groups_Managers_IC gm ON gm.manager_id = n.id
  JOIN dbo.Groups_IC g ON g.id = gm.group_id
  WHERE n.sale = @sale AND g.active = 1;

  SELECT 'membership' AS kind, CONVERT(varchar(36), n.id) AS id, d.code, d.name
  FROM dbo.NhanVien2 n
  JOIN dbo.NhanVien_PhongBan p ON p.user_id = n.code
  JOIN dbo.Dept d ON d.code = p.dept_id
  WHERE n.sale = @sale AND ${ACTIVE_MEMBERSHIP};`

const DIRECTORY_QUERY = `${DEPARTMENT_QUERY};
  WITH heads AS (
    SELECT DISTINCT gm.manager_id
    FROM dbo.Groups_Managers_IC gm
    JOIN dbo.Groups_IC g ON g.id = gm.group_id
    WHERE g.active = 1 AND LTRIM(RTRIM(g.code)) COLLATE Latin1_General_100_BIN2 = @headGroupCode
  )
  SELECT 'member' AS kind, CONVERT(varchar(36), n.id) AS id, n.sale, n.name, n.code AS employee_code,
         d.code, d.name AS department, CAST(CASE WHEN h.manager_id IS NULL THEN 0 ELSE 1 END AS bit) AS is_head
  FROM dbo.NhanVien2 n
  JOIN dbo.NhanVien_PhongBan p ON p.user_id = n.code
  JOIN dbo.Dept d ON d.code = p.dept_id
  LEFT JOIN heads h ON h.manager_id = n.id
  WHERE n.active = 1 AND (n.is_locked = 0 OR n.is_locked IS NULL)
    AND n.trangthai = ${ACTIVE_DIRECTORY_STATUS} AND ${ACTIVE_MEMBERSHIP};`

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

// Reads the corporate directory over TDS; the connection is read-only by intent and never written through
export class MssqlIdentityProvider implements IIdentityProvider {
  constructor(private readonly config: MssqlConfig) {}

  async findAccountsBySale(sale: string): Promise<DirectoryAccount[]> {
    const rows = await this.query(ACCOUNT_QUERY, [{ name: 'sale', value: sale }])
    const groups = new Map<string, string[]>()
    const departments = new Map<string, DirectoryDepartment[]>()
    for (const row of rows) {
      const id = asText(row.id)
      if (row.kind === 'group') {
        const codes = groups.get(id) ?? []
        codes.push(asText(row.code))
        groups.set(id, codes)
      } else if (row.kind === 'membership') {
        const memberships = departments.get(id) ?? []
        memberships.push({ code: asText(row.code), name: asText(row.name) })
        departments.set(id, memberships)
      }
    }

    return rows.filter((row) => row.kind === 'account').map((row) => {
      const id = asText(row.id)
      return {
        id, code: asText(row.code), sale: asText(row.sale), name: asText(row.name),
        email: asText(row.email) || undefined,
        avatar: asText(row.avatar) || undefined,
        pin: typeof row.pin === 'string' ? row.pin : '',
        isActive: row.active === true,
        isLocked: row.is_locked === true,
        status: typeof row.trangthai === 'number' ? row.trangthai : 0,
        groupCodes: groups.get(id) ?? [],
        departments: orderedDepartments(departments.get(id) ?? []),
      }
    })
  }

  async listDepartments(): Promise<DirectoryDepartment[]> {
    return this.mapDepartments(await this.query(DEPARTMENT_QUERY, []))
  }

  async readDirectory(headGroupCode: string): Promise<CorporateDirectory> {
    const rows = await this.query(DIRECTORY_QUERY, [{ name: 'headGroupCode', value: headGroupCode }])
    const staff = new Map<string, { person: Omit<DirectoryPerson, 'departments'>; departments: DirectoryDepartment[] }>()
    for (const row of rows) {
      if (row.kind !== 'member') continue
      const id = asText(row.id)
      const username = asText(row.sale).toLowerCase()
      const name = asText(row.name)
      if (!id || !username || !name) continue
      const entry = staff.get(id) ?? { person: { id, employeeCode: asText(row.employee_code) || undefined, username, name, isDepartmentHead: row.is_head === true }, departments: [] }
      entry.departments.push({ code: asText(row.code), name: asText(row.department) })
      staff.set(id, entry)
    }
    const people = Array.from(staff.values()).flatMap(({ person, departments }) => {
      const names = orderedDepartments(departments).map(({ name }) => name)
      return names.length ? [{ ...person, departments: names }] : []
    }).sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.id.localeCompare(b.id))
    return { people, departments: this.mapDepartments(rows.filter((row) => row.kind === 'department')) }
  }

  private mapDepartments(rows: SqlRow[]): DirectoryDepartment[] {
    return orderedDepartments(rows.map((row) => ({ code: asText(row.code), name: asText(row.name) })))
  }

  private async query(sql: string, parameters: readonly SqlParameter[]): Promise<SqlRow[]> {
    const connection = await this.connect()
    try {
      return await this.execute(connection, sql, parameters)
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
