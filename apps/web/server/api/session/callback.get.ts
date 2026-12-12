import { defineEventHandler, sendRedirect, setHeader } from 'h3'
import { finishStudioAccountLogin } from '../../utils/studio-account'

export default defineEventHandler(async (event) => {
  setHeader(event, 'referrer-policy', 'no-referrer')
  return sendRedirect(event, await finishStudioAccountLogin(event), 303)
})
