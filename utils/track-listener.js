import ListenerSession from '../models/ListenerSession'
import getCurrentShow from './get-current-show'
import newCentralTimezoneDate from './new-central-timezone-date'

const SESSION_TTL_DAYS = 365
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000

export default async function trackListener ({ sessionId, clientId, action, source = 'snow-tuner' }) {
  const now = newCentralTimezoneDate()
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  const curShow = await getCurrentShow()
  const showId = curShow ? curShow._id : null

  // Close any open session from an earlier show if the listener stayed tuned in past an hour boundary
  const previousOpen = await ListenerSession.findOne({
    sessionId,
    endedAt: null,
    showId: { $ne: showId },
  }).exec()

  if (previousOpen) {
    previousOpen.lastSeenAt = now
    previousOpen.endedAt = now
    previousOpen.durationSec = Math.max(0, Math.round((now - previousOpen.startedAt) / 1000))
    previousOpen.expiresAt = expiresAt
    await previousOpen.save()
  }

  let session = await ListenerSession.findOne({ sessionId, showId }).exec()

  if (!session) {
    session = new ListenerSession({
      sessionId,
      clientId,
      showId,
      startedAt: now,
      lastSeenAt: now,
      endedAt: action === 'end' ? now : null,
      durationSec: 0,
      source,
      expiresAt,
    })
  } else {
    session.lastSeenAt = now
    session.durationSec = Math.max(0, Math.round((now - session.startedAt) / 1000))
    session.expiresAt = expiresAt
    if (action === 'end') {
      session.endedAt = now
    }
  }

  try {
    await session.save()
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await ListenerSession.findOne({ sessionId, showId }).exec()
      if (existing) {
        existing.lastSeenAt = now
        existing.durationSec = Math.max(0, Math.round((now - existing.startedAt) / 1000))
        existing.expiresAt = expiresAt
        if (action === 'end') existing.endedAt = now
        await existing.save()
        session = existing
      } else {
        throw err
      }
    } else {
      throw err
    }
  }

  return {
    sessionId: session.sessionId,
    showId: session.showId,
    durationSec: session.durationSec,
  }
}
