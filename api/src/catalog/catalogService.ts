import type { DbDefaultSla, DbRequestTemplate, ITicketStore } from '../repositories/interfaces.ts'

// Read-only access to the request templates and default SLAs that ticket creation relies on
export class CatalogService {
  constructor(private readonly store: ITicketStore) {}

  async listTemplates(targetDepartment?: string): Promise<DbRequestTemplate[]> {
    const all = targetDepartment
      ? await this.store.templates.findByDepartment(targetDepartment)
      : await this.store.templates.findAll()
    return all.filter((template) => template.isActive)
  }

  async listDefaultSlas(): Promise<DbDefaultSla[]> {
    return this.store.slas.findAll()
  }
}
