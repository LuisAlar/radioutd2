import allowCors from '../utils/allow-cors'
import dbConnect from '../utils/db-connect'
import newCentralTimezoneDate from '../utils/new-central-timezone-date'
import Show from '../models/Show'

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

function cleanString (value) {
  return typeof value === 'string' ? value.trim() : ''
}

export default async function handler (req, res) {
  if (allowCors(req, res)) {
    return
  }

  if (req.method !== 'POST') {
    return res.status(405).send('This endpoint only supports POST method')
  }

  // Note: authentication is intentionally deferred for now (see documentation/Plan.DJPlatform.md).
  const payload = parseBody(req.body)
  if (!payload) {
    return res.status(400).send('Invalid JSON body')
  }

  const title = cleanString(payload.title)
  const host = cleanString(payload.host)
  const description = cleanString(payload.description)
  const iconUrl = cleanString(payload.iconUrl)
  const bgHorizontalUrl = cleanString(payload.bgHorizontalUrl)
  const bgVerticalUrl = cleanString(payload.bgVerticalUrl)
  const colorLight = cleanString(payload.colorLight)
  const colorDark = cleanString(payload.colorDark)

  const day = Number(payload.day)
  const startHour = Number(payload.startHour)
  const endHour = Number(payload.endHour)

  if (!title || !host || !description) {
    return res.status(400).send('Title, host, and description are required')
  }

  if (
    !Number.isInteger(day) || day < 0 || day > 6 ||
    !Number.isInteger(startHour) || startHour < 0 || startHour > 23 ||
    !Number.isInteger(endHour) || endHour < 1 || endHour > 24 ||
    endHour <= startHour
  ) {
    return res.status(400).send('Invalid day or schedule hours (endHour must be after startHour, 24 for midnight)')
  }

  await dbConnect()

  try {
    const show = new Show({
      title,
      host,
      description,
      iconUrl,
      bgHorizontalUrl,
      bgVerticalUrl,
      colorLight,
      colorDark,
      day,
      startHour,
      endHour,
      effectiveFrom: newCentralTimezoneDate(),
      effectiveTo: null,
    })

    await show.save()
    return res.status(201).json(show)
  } catch (err) {
    console.trace('Error creating show')
    console.error(err)
    return res.status(500).send('Could not create show')
  }
}
