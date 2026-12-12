import { lstat, mkdir, realpath } from 'node:fs/promises'
import { isAbsolute, join, relative, sep } from 'node:path'

export function isToolChild(root: string, path: string): boolean {
  const rel = relative(root, path)
  return !!rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

// Walk from a canonical root, checking each component before creating the next.
export async function ensureToolDirectory(root: string, ...parts: string[]): Promise<string> {
  let dir = await realpath(root)
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || /[\\/\0]/.test(part))
      throw new Error('Invalid tool directory')
    dir = join(dir, part)
    try {
      await mkdir(dir)
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
        throw error
    }
    if (!(await lstat(dir)).isDirectory())
      throw new Error('Expected a local directory without symbolic links')
  }
  return dir
}
