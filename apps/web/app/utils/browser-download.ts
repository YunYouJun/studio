/** Starts an attachment download without navigating Studio or depending on popup permission. */
export function startBrowserDownload(
  url: string,
  targetDocument: Document = document,
  scheduleRemoval: (callback: () => void, timeoutMs: number) => unknown = globalThis.setTimeout,
): void {
  const frame = targetDocument.createElement('iframe')
  frame.hidden = true
  frame.src = url
  frame.title = '归档下载'
  targetDocument.body.append(frame)
  scheduleRemoval(() => frame.remove(), 60_000)
}

/**
 * Download a generated file and release its temporary browser resources.
 * @param blob - File bytes prepared by the caller.
 * @param filename - Suggested filename for the browser download.
 */
export function downloadBrowserBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  try {
    link.click()
  }
  finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
