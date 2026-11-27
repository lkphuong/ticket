import { describe, expect, it } from 'bun:test'
import { InMemoryTicketStore } from '../repositories/inMemoryTicketStore.ts'
import { DepartmentSyncService, resolveCodePrefix } from './departmentSyncService.ts'
import { InMemoryIdentityProvider } from './inMemoryIdentityProvider.ts'

describe('resolveCodePrefix', () => {
  it('should_replace_directory_d_stroke_when_code_contains_it', () => {
    expect(resolveCodePrefix({ code: 'ÐT', name: 'Đào tạo' })).toBe('DT')
  })

  it('should_keep_numeric_code_when_code_is_digits', () => {
    expect(resolveCodePrefix({ code: '01', name: 'Phòng một' })).toBe('01')
  })

  it('should_fall_back_to_name_initials_when_code_is_unusable', () => {
    expect(resolveCodePrefix({ code: '-', name: 'Kinh doanh' })).toMatch(/^[A-Z0-9]{2,8}$/)
  })
})

describe('DepartmentSyncService', () => {
  function setup(departments: { code: string; name: string }[]) {
    const store = new InMemoryTicketStore()
    const service = new DepartmentSyncService(store.departments, new InMemoryIdentityProvider([], departments))
    return { store, service }
  }

  it('should_add_numeric_tail_when_prefix_is_already_taken', async () => {
    const { store, service } = setup([])
    await service.ensureDepartment({ code: 'KD', name: 'Kinh doanh' })
    await service.ensureDepartment({ code: 'KD', name: 'Khai dau' })

    const prefixes = (await store.departments.findAllWithPrefix()).map((entry) => entry.codePrefix)

    expect(prefixes).toEqual(['KD', 'KD2'])
  })

  it('should_not_duplicate_department_when_name_already_exists', async () => {
    const { store, service } = setup([])
    await service.ensureDepartment({ code: 'KD', name: 'Kinh doanh' })
    await service.ensureDepartment({ code: 'KD', name: 'Kinh doanh' })

    expect(await store.departments.findAll()).toEqual(['Kinh doanh'])
  })

  it('should_copy_every_directory_department_when_syncing_all', async () => {
    const { store, service } = setup([
      { code: 'KD', name: 'Kinh doanh' },
      { code: 'KT', name: 'Kế toán' },
    ])

    await service.syncAll()

    expect((await store.departments.findAll()).sort()).toEqual(['Kinh doanh', 'Kế toán'].sort())
  })
})
