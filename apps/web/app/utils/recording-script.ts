/** Extract only explicitly labelled author beats, without rewriting the script. */
export function extractAuthorBeats(markdown: string): { title: string, text: string }[] {
  const beats: { title: string, text: string }[] = []
  let current: { title: string, lines: string[] } | undefined
  const flush = () => {
    if (current) {
      const text = current.lines.join('\n').trim()
      if (text)
        beats.push({ title: current.title, text })
    }
    current = undefined
  }
  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    if (/^#{1,3}\s/u.test(line)) {
      flush()
      if (/^###\s+(?:\S.*|[\t\v\f \xA0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF])[/／]\s*作者\s*$/u.test(line))
        current = { title: line.replace(/^###\s+/u, ''), lines: [] }
    }
    else {
      current?.lines.push(line)
    }
  }
  flush()
  return beats
}
