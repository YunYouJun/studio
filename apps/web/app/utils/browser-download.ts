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
