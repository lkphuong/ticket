import type { Db } from 'mongodb'
import { ensureMongoIndexes } from './indexes.ts'
import { COLLECTION_NAMES } from './schema.ts'

// Members used to carry a single department; wrap it into the list so the old index and field are no longer needed
async function migrateMemberDepartmentsToList(db: Db): Promise<string> {
  const members = db.collection(COLLECTION_NAMES.MEMBERS)
  await members.updateMany({ departments: { $exists: false }, department: { $type: 'string' } }, [
    { $set: { departments: ['$department'] } },
    { $unset: 'department' },
  ])
  // The previous single-field index would be rebuilt for nothing, so it is dropped when it still exists
  const membersExist = await db.listCollections({ name: COLLECTION_NAMES.MEMBERS }, { nameOnly: true }).hasNext()
  if (membersExist && (await members.indexExists('department_1'))) await members.dropIndex('department_1')
  if (membersExist) {
    const indexes = await members.indexes()
    if (indexes.some((index) => index.name === 'username_1' && index.unique)) {
      try {
        await members.dropIndex('username_1')
      } catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 27)) throw error
      }
    }
  }
  return 'migrate:members.departments'
}

// Brings stored data to the current shape, then ensures every collection index exists; reports what was processed
export async function runMigrations(db: Db): Promise<string[]> {
  const applied = [await migrateMemberDepartmentsToList(db)]
  return [...applied, ...(await ensureMongoIndexes(db))]
}
