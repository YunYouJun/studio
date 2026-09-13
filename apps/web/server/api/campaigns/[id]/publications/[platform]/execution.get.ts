import { defineEventHandler, setResponseHeader } from 'h3'
import { readPublicationExecution } from '../../../../../utils/publication-execution'

export default defineEventHandler(async (event) => {
  const { archive, campaign, publication } = await readPublicationExecution(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return {
    archiveId: archive.archiveId,
    campaignRevision: campaign.revision,
    attemptId: publication.dispatch!.attemptId,
    state: publication.dispatch!.state,
    submissionAllowed: publication.dispatch!.state === 'in_progress',
  }
})
