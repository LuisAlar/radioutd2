import allowCors from '../utils/allow-cors'
import dbConnect from '../utils/db-connect'
import trackListener from '../utils/track-listener'

const VALID_ACTIONS = new Set(['start', 'heartbeat', 'end'])

function parseBody (body) {
  if (!body) return null
  if (typeof body === 'object') return body
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch {
      return null
    }
  }
  return null
}

function isNonEmptyId (value, maxLen = 128) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen
}

export default async function handler (req, res) {
  if (allowCors(req, res)) {
    return
  }

  // Reflect Origin when present so cross-origin navigator.sendBeacon (which includes credentials) succeeds
  if (req.headers && req.headers.origin) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    res.setHeader('Vary', 'Origin')
  }

  if (req.method !== 'POST') {
    return res.status(405).send('This endpoint only supports POST method')
  }

  const payload = parseBody(req.body)
  if (!payload) {
    return res.status(400).send('Invalid JSON body')
  }

  const { sessionId, clientId, action, source } = payload

  if (!isNonEmptyId(sessionId) || !isNonEmptyId(clientId) || !VALID_ACTIONS.has(action)) {
    return res.status(400).send('Required fields: sessionId, clientId, and action (start | heartbeat | end)')
  }

  const cleanSource = isNonEmptyId(source, 64) ? source.trim() : 'snow-tuner'

  await dbConnect()

  try {
    const result = await trackListener({
      sessionId: sessionId.trim(),
      clientId: clientId.trim(),
      action,
      source: cleanSource,
    })
    return res.status(200).json({ ok: true, ...result })
  } catch (err) {
    console.trace('Error tracking listener session')
    console.error(err)
    return res.status(500).send('Could not record listener event')
  }
}
