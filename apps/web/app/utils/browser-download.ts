/** Starts an attachment download without navigating the Studio workbench away. */
export function startBrowserDownload(url: string, targetDocument: Document = document): void {
  const anchor = targetDocument.createElement('a')
  anchor.href = url
  anchor.download = ''
  anchor.rel = 'noopener noreferrer'
  anchor.target = '_blank'
  targetDocument.body.append(anchor)
  anchor.click()
  anchor.remove()
}
