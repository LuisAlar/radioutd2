import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import PlayedSong from '../models/PlayedSong.js'
import Song from '../models/Song.js'
import {
  DEFAULT_DELAY_MS,
  MUSICBRAINZ_DELAY_MS,
  lookupCoverWaterfall,
  sleep,
} from '../utils/fetch-cover-art.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')

function loadEnvFiles () {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(projectRoot, filename)
    if (!fs.existsSync(filePath)) continue
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/)
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eq = trimmed.indexOf('=')
      if (eq === -1) continue
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (process.env[key] === undefined) process.env[key] = val
    }
  }
}

function parseArgs (argv) {
  const defaultSince = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const opts = {
    since: defaultSince,
    all: false,
    limit: 100,
    chunk: 25,
    dryRun: false,
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--all') opts.all = true
    else if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--since' && argv[i + 1]) opts.since = argv[++i]
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Math.max(1, parseInt(argv[++i], 10) || 100)
    else if (arg === '--chunk' && argv[i + 1]) opts.chunk = Math.max(1, parseInt(argv[++i], 10) || 25)
  }

  return opts
}

// Single-query aggregation:
// 1. Scans PlayedSong via its { date: 1 } index for active/recent plays
// 2. Collapses duplicate plays across all DJ shows into unique songIds with play counts
// 3. Joins Song and keeps only unchecked records (coverCheckedAt: null)
// 4. Deduplicates into album buckets (artist + album) or single buckets (blank album)
// 5. Sorts by totalPlays descending so highest-visibility songs get covers first
async function fetchCandidateBuckets ({ since, all, limit }) {
  if (all) {
    return Song.aggregate([
      { $match: { coverCheckedAt: null } },
      {
        $group: {
          _id: {
            $cond: [
              { $gt: [{ $strLenCP: { $ifNull: ['$album', ''] } }, 0] },
              { kind: 'album', artist: { $toLower: { $ifNull: ['$artist', ''] } }, album: { $toLower: '$album' } },
              { kind: 'single', songId: '$_id' },
            ],
          },
          totalPlays: { $sum: 1 },
          sampleSong: { $first: '$$ROOT' },
          songIds: { $push: '$_id' },
          albumVariants: { $addToSet: { artist: '$artist', album: '$album' } },
        },
      },
      { $sort: { totalPlays: -1 } },
      { $limit: limit },
    ])
  }

  const sinceDate = new Date(`${since}T00:00:00Z`)
  if (Number.isNaN(sinceDate.getTime())) {
    throw new Error(`Invalid --since date: ${since} (expected YYYY-MM-DD)`)
  }

  return PlayedSong.aggregate([
    { $match: { date: { $gte: sinceDate } } },
    { $group: { _id: '$songId', plays: { $sum: 1 } } },
    { $lookup: { from: Song.collection.name, localField: '_id', foreignField: '_id', as: 'song' } },
    { $unwind: '$song' },
    { $match: { 'song.coverCheckedAt': null } },
    {
      $group: {
        _id: {
          $cond: [
            { $gt: [{ $strLenCP: { $ifNull: ['$song.album', ''] } }, 0] },
            { kind: 'album', artist: { $toLower: { $ifNull: ['$song.artist', ''] } }, album: { $toLower: '$song.album' } },
            { kind: 'single', songId: '$song._id' },
          ],
        },
        totalPlays: { $sum: '$plays' },
        sampleSong: { $first: '$song' },
        songIds: { $push: '$song._id' },
        albumVariants: { $addToSet: { artist: '$song.artist', album: '$song.album' } },
      },
    },
    { $sort: { totalPlays: -1 } },
    { $limit: limit },
  ])
}

async function flushBulkOps (pendingOps, stats) {
  if (pendingOps.length === 0) return
  const res = await Song.bulkWrite(pendingOps, { ordered: false })
  stats.bulkWrites++
  stats.songsModified += res.modifiedCount || 0
  pendingOps.length = 0
}

async function main () {
  loadEnvFiles()
  const opts = parseArgs(process.argv.slice(2))

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in .env or environment')
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
    useFindAndModify: false,
    useCreateIndex: true,
  })

  const startedAt = Date.now()
  let stopping = false
  process.on('SIGINT', () => {
    console.log('\nStopping cleanly after flushing current batch...')
    stopping = true
  })

  const buckets = await fetchCandidateBuckets(opts)
  const albumBuckets = buckets.filter(b => b._id.kind === 'album').length
  const singleBuckets = buckets.length - albumBuckets
  const directBucketSongs = buckets.reduce((sum, b) => sum + b.songIds.length, 0)

  console.log(`Scope: ${opts.all ? 'full catalog' : `played since ${opts.since}`} | limit=${opts.limit} | chunk=${opts.chunk}`)
  console.log(`Aggregation returned ${buckets.length} buckets (${albumBuckets} albums, ${singleBuckets} singles) covering ${directBucketSongs} played songs.`)

  if (opts.dryRun || buckets.length === 0) {
    for (const b of buckets.slice(0, 10)) {
      const s = b.sampleSong
      console.log(`  [${b._id.kind}] plays=${b.totalPlays} | songs=${b.songIds.length} | ${s.artist} - ${s.album || s.title}`)
    }
    await mongoose.disconnect()
    return
  }

  const stats = {
    processed: 0,
    bulkWrites: 0,
    songsModified: 0,
    sources: { deezer: 0, itunes: 0, coverartarchive: 0, reused: 0, none: 0 },
  }

  const pendingOps = []

  try {
    for (let i = 0; i < buckets.length; i++) {
      if (stopping) break

      const bucket = buckets[i]
      const sample = bucket.sampleSong
      const isAlbum = bucket._id.kind === 'album'
      let coverUrl = null
      let coverSource = 'none'
      let externalCalled = false
      let touchedMusicBrainz = false

      // Check if another Song from the same (artist, album) already has a resolved cover in MongoDB
      if (isAlbum && sample.artist && sample.album) {
        const existing = await Song.findOne({
          artist: sample.artist,
          album: sample.album,
          coverUrl: { $ne: null },
        }).lean().exec()

        if (existing?.coverUrl) {
          coverUrl = existing.coverUrl
          coverSource = 'reused'
        }
      }

      if (coverSource !== 'reused') {
        externalCalled = true
        const found = await lookupCoverWaterfall({
          artist: sample.artist,
          album: sample.album,
          title: sample.title,
        })
        coverUrl = found.coverUrl
        coverSource = found.coverSource
        touchedMusicBrainz = found.touchedMusicBrainz
      }

      const checkedAt = new Date()
      if (isAlbum) {
        // Fan out to every unchecked track on this album across the entire Song catalog via { artist: 1, album: 1 } index
        for (const variant of bucket.albumVariants) {
          pendingOps.push({
            updateMany: {
              filter: {
                artist: variant.artist,
                album: variant.album,
                coverCheckedAt: null,
              },
              update: {
                $set: { coverUrl, coverSource, coverCheckedAt: checkedAt },
              },
            },
          })
        }
      } else {
        pendingOps.push({
          updateOne: {
            filter: { _id: sample._id, coverCheckedAt: null },
            update: {
              $set: { coverUrl, coverSource, coverCheckedAt: checkedAt },
            },
          },
        })
      }

      stats.processed++
      stats.sources[coverSource] = (stats.sources[coverSource] || 0) + 1

      if (stats.processed % opts.chunk === 0) {
        await flushBulkOps(pendingOps, stats)
        console.log(`  Flushed ${stats.processed}/${buckets.length} buckets (${stats.songsModified} catalog songs updated so far)`)
      }

      if (externalCalled && i < buckets.length - 1 && !stopping) {
        await sleep(touchedMusicBrainz ? MUSICBRAINZ_DELAY_MS : DEFAULT_DELAY_MS)
      }
    }
  } finally {
    await flushBulkOps(pendingOps, stats)
    await mongoose.disconnect()
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
  const hits = stats.sources.deezer + stats.sources.itunes + stats.sources.coverartarchive + stats.sources.reused
  const hitRate = stats.processed > 0 ? ((hits / stats.processed) * 100).toFixed(1) : '0.0'

  console.log('\n--- Backfill Summary ---')
  console.log(`Elapsed:           ${elapsedSec}s`)
  console.log(`Buckets processed: ${stats.processed} (${hitRate}% matched)`)
  console.log(`Catalog songs set: ${stats.songsModified} (via ${stats.bulkWrites} bulkWrite call${stats.bulkWrites === 1 ? '' : 's'})`)
  console.log(`Sources:           ${JSON.stringify(stats.sources)}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
