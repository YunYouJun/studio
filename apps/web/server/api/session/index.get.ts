import { defineEventHandler } from 'h3'
import { getStudioUser } from '../../utils/studio-auth'

export default defineEventHandler(event => ({ user: getStudioUser(event) }))
