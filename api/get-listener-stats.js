import { DateTime } from 'luxon'
import allowCors from '../utils/allow-cors'
import dbConnect from '../utils/db-connect'
import { UNATTRIBUTED, getShowListenerStats, getAllShowsListenerStats } from '../utils/get-listener-stats'

const MAX_RANGE_DAYS = 366

function parseDay (value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const day = DateTime.fromISO(value, { zone: 'utc' })
  return day.isValid && day.toISODate() === value ? day : null
}

function parseRange (query) {
  const from = parseDay(query.from)
  const to = parseDay(query.to)
  if (!from || !to || to < from || to.diff(from, 'days').days >= MAX_RANGE_DAYS) return null
  return { from: from.toJSDate(), to: to.plus({ days: 1 }).toJSDate() }
}

function parseShowId (value) {
  if (value === UNATTRIBUTED) return value
  return typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value) ? value : null
}

export default async function handler (req, res) {
  if (allowCors(req, res)) {
    return
  }

  if (req.method !== 'GET') {
    return res.status(405).send('This endpoint only supports GET method')
  }

  const query = req.query || {}
  const range = parseRange(query)
  if (!range) {
    return res.status(400).send(`Dates must be YYYY-MM-DD, with a range of at most ${MAX_RANGE_DAYS} days`)
  }

  const showId = typeof query.showId === 'undefined' ? null : parseShowId(query.showId)
  if (typeof query.showId !== 'undefined' && !showId) {
    return res.status(400).send('Invalid showId')
  }

  await dbConnect()

  try {
    const result = showId
      ? await getShowListenerStats({ ...range, showId })
      : await getAllShowsListenerStats(range)

    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300')
    return res.status(200).json(result)
  } catch (err) {
    console.trace('Error building listener stats')
    console.error(err)
    return res.status(500).send('Could not build listener stats')
  }
}
