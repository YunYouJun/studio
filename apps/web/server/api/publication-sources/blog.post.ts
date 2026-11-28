import { defineEventHandler } from 'h3'
import { useRuntimeConfig } from '#imports'
import { readBlogMarkdownSource } from '../../utils/blog-markdown-source'
import { assertStudioSameOrigin, requireStudioUser } from '../../utils/studio-auth'
import { importBlogMarkdownSchema } from '../../utils/studio-schemas'
import { readStudioBody } from '../../utils/studio-validation'

export default defineEventHandler(async (event) => {
  assertStudioSameOrigin(event)
  await requireStudioUser(event)
  const input = await readStudioBody(event, importBlogMarkdownSchema)
  const config = useRuntimeConfig(event)

  return readBlogMarkdownSource(input, {
    cloudStackOrigin: String(config.public.cloudStackOrigin),
    githubToken: String(config.studioGithubToken || ''),
  })
})
