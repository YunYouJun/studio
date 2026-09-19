export interface FeishuRecord {
  record_id: string
  fields: Record<string, unknown>
}

export interface FeishuCreativeConfig {
  appId: string
  appSecret: string
  appToken: string
  projectsTableId: string
  topicsTableId: string
}

export interface FeishuCreativeTransport {
  list: (tableId: string) => Promise<FeishuRecord[]>
  get: (tableId: string, recordId: string) => Promise<FeishuRecord>
  // Writes acknowledge an ID; only a subsequent read confirms persisted cells.
  create: (tableId: string, fields: Record<string, unknown>) => Promise<Pick<FeishuRecord, 'record_id'>>
  update: (tableId: string, recordId: string, fields: Record<string, unknown>) => Promise<Pick<FeishuRecord, 'record_id'>>
}
