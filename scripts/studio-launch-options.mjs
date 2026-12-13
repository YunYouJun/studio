/** Resolve the entry route without starting a server or touching local content. */
export function resolveStudioLaunchPath(options) {
  if (options.project !== undefined && (!options.project.trim() || options.campaign !== undefined || options.recording))
    throw new Error('--project requires a non-empty project ID or name and cannot be combined with --campaign or --recording.')
  if (options.campaign !== undefined && !/^[a-z0-9][a-z0-9-]{0,95}$/u.test(options.campaign))
    throw new Error('Provide a valid --campaign <id>.')
  if (options.campaign)
    return options.recording ? `/recordings/${encodeURIComponent(options.campaign)}` : `/?campaign=${encodeURIComponent(options.campaign)}`
  if (options.recording)
    return '/recordings'
  if (options.project)
    return `/projects/${encodeURIComponent(options.project.trim())}`
  return '/review'
}
