export function getApiErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message)
    return error.message
  return '操作未完成，请检查输入后重试。'
}
