import { DateTime } from 'luxon'
import allowCors from '../utils/allow-cors'
import dbConnect from '../utils/db-connect'
import { syncCoversForShowRange } from '../utils/fetch-cover-art'

const MAX_RANGE_DAYS = 31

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

function parseDay (value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const day = DateTime.fromISO(value, { zone: 'utc' })
  return day.isValid && day.toISODate() === value ? day : null
}

function parseRange (fromStr, toStr) {
  const from = parseDay(fromStr)
  const to = parseDay(toStr)
  if (!from || !to || to < from || to.diff(from, 'days').days >= MAX_RANGE_DAYS) return null
  return { from: from.toJSDate(), to: to.plus({ days: 1 }).toJSDate() }
}

export default async function handler (req, res) {
  if (allowCors(req, res)) {
    return
  }

  if (req.method !== 'POST') {
    return res.status(405).send('This endpoint only supports POST method')
  }

  const payload = parseBody(req.body)
  if (!payload) {
    return res.status(400).send('Invalid JSON body')
  }

  const { showId, from, to, force = false } = payload
  if (typeof showId !== 'string' || !/^[0-9a-f]{24}$/i.test(showId)) {
    return res.status(400).send('Invalid showId')
  }

  const range = parseRange(from, to)
  if (!range) {
    return res.status(400).send(`from and to must be YYYY-MM-DD within ${MAX_RANGE_DAYS} days`)
  }

  await dbConnect()

  try {
    const result = await syncCoversForShowRange({
      showId,
      from: range.from,
      to: range.to,
      force: Boolean(force),
    })
    return res.status(200).json(result)
  } catch (err) {
    console.trace('Error syncing show cover art')
    console.error(err)
    return res.status(500).send('Could not sync show cover art')
  }
}
