export function createCoverEditorUrl(editorOrigin: string, projectRef?: string): string {
  const url = new URL('/cover', editorOrigin)
  const normalizedProjectRef = projectRef?.trim()
  if (normalizedProjectRef)
    url.searchParams.set('projectRef', normalizedProjectRef)

  return url.toString()
}
