import mongoose from 'mongoose'
import ListenerSession from '../models/ListenerSession'

export const UNATTRIBUTED = 'unattributed'

const sessionCalendarDate = { $dateToString: { format: '%Y-%m-%d', date: '$startedAt' } }

function matchDates (from, to) {
  return { $match: { startedAt: { $gte: from, $lt: to } } }
}

function matchShow (showId) {
  return { $match: { showId: showId === UNATTRIBUTED ? null : new mongoose.Types.ObjectId(showId) } }
}

export async function getShowListenerStats ({ from, to, showId }) {
  const [result] = await ListenerSession.aggregate([
    matchDates(from, to),
    matchShow(showId),
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              tuneIns: { $sum: 1 },
              clients: { $addToSet: '$clientId' },
            },
          },
          {
            $project: {
              _id: 0,
              tuneIns: 1,
              uniqueListeners: { $size: '$clients' },
            },
          },
        ],
        byDay: [
          {
            $group: {
              _id: sessionCalendarDate,
              tuneIns: { $sum: 1 },
              clients: { $addToSet: '$clientId' },
            },
          },
          { $sort: { _id: -1 } },
          {
            $project: {
              _id: 0,
              date: '$_id',
              tuneIns: 1,
              uniqueListeners: { $size: '$clients' },
            },
          },
        ],
      },
    },
  ])

  const totals = result?.totals?.[0] || { tuneIns: 0, uniqueListeners: 0 }

  return {
    showId,
    tuneIns: totals.tuneIns,
    uniqueListeners: totals.uniqueListeners,
    byDay: result?.byDay || [],
  }
}

export async function getAllShowsListenerStats ({ from, to }) {
  const rows = await ListenerSession.aggregate([
    matchDates(from, to),
    {
      $group: {
        _id: '$showId',
        tuneIns: { $sum: 1 },
        clients: { $addToSet: '$clientId' },
      },
    },
    {
      $project: {
        _id: 0,
        showId: '$_id',
        tuneIns: 1,
        uniqueListeners: { $size: '$clients' },
      },
    },
  ])

  const byShow = {}
  let offSchedule = { tuneIns: 0, uniqueListeners: 0 }

  for (const row of rows) {
    if (!row.showId) {
      offSchedule = { tuneIns: row.tuneIns, uniqueListeners: row.uniqueListeners }
    } else {
      byShow[String(row.showId)] = {
        tuneIns: row.tuneIns,
        uniqueListeners: row.uniqueListeners,
      }
    }
  }

  return { byShow, offSchedule }
}
