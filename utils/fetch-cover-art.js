import mongoose from 'mongoose'
import PlayedSong from '../models/PlayedSong.js'
import Song from '../models/Song.js'
import attributePlaysToShows from './attribute-plays-to-shows.js'

const USER_AGENT = 'RadioUTD/1.0 (https://radioutd.com)'
const REQUEST_TIMEOUT_MS = 8000
export const DEFAULT_DELAY_MS = 250
export const MUSICBRAINZ_DELAY_MS = 1100

export function sleep (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Strip common radio/file noise: leading track numbers ("03 "), trailing file extensions (" mp3"),
// parenthetical tags like (Radio Edit), (Clean), [Explicit], and feat. clauses
export function cleanMetadata (value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/^\s*\d{1,2}\s*[-.)]?\s+(?=[a-zA-Z])/, '')
    .replace(/\s*[\(\[][^\)\]]*(edit|clean|explicit|remaster|version|remix|mono|stereo|live|deluxe|bonus|single|album|feat\.?|ft\.?)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+(feat\.?|ft\.?|featuring)\s+.+$/i, '')
    .replace(/(\.|\s+)(mp3|wav|flac|m4a|aac|ogg)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeForMatch (value) {
  return cleanMetadata(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function artistMatches (expectedArtist, candidateArtist) {
  const a = normalizeForMatch(expectedArtist)
  const b = normalizeForMatch(candidateArtist)
  if (!a || !b) return false
  if (a === b || a.includes(b) || b.includes(a)) return true

  // Token overlap fallback for slight formatting differences (e.g. "The Beatles" vs "Beatles")
  const tokensA = new Set(a.split(' ').filter(t => t.length > 2 && t !== 'the'))
  const tokensB = new Set(b.split(' ').filter(t => t.length > 2 && t !== 'the'))
  if (tokensA.size === 0 || tokensB.size === 0) return false
  let shared = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) shared++
  }
  return shared > 0 && shared >= Math.min(tokensA.size, tokensB.size) * 0.5
}

async function fetchWithTimeout (url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function lookupDeezer ({ artist, album, title }) {
  // Try structured quotes first, then looser unquoted queries (still guarded by artistMatches)
  const queries = []
  if (artist && album) {
    queries.push(`artist:"${artist}" album:"${album}"`)
    queries.push(`${artist} ${album}`)
  }
  if (artist && title) {
    queries.push(`artist:"${artist}" track:"${title}"`)
    queries.push(`${artist} ${title}`)
  }
  if (!queries.length && title) queries.push(title)

  const seen = new Set()
  for (const q of queries) {
    if (seen.has(q)) continue
    seen.add(q)
    try {
      const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`
      const res = await fetchWithTimeout(url)
      if (!res.ok) continue
      const data = await res.json()
      const items = Array.isArray(data?.data) ? data.data : []

      const match = items.find(item =>
        item?.album &&
        (item.album.cover_medium || item.album.cover_big) &&
        (!artist || artistMatches(artist, item.artist?.name))
      )

      if (match) {
        return {
          coverUrl: match.album.cover_medium || match.album.cover_big,
          coverSource: 'deezer',
        }
      }
    } catch {
      // Fall through to next query or provider
    }
  }
  return null
}

async function lookupItunes ({ artist, album, title }) {
  const terms = []
  if (artist && album) terms.push({ term: `${artist} ${album}`, entity: 'album' })
  if (artist && title) terms.push({ term: `${artist} ${title}`, entity: 'song' })
  if (!terms.length && title) terms.push({ term: title, entity: 'song' })

  for (const { term, entity } of terms) {
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=${entity}&limit=5`
      const res = await fetchWithTimeout(url)
      if (!res.ok) continue
      const data = await res.json()
      const items = Array.isArray(data?.results) ? data.results : []

      const match = items.find(item =>
        item?.artworkUrl100 &&
        (!artist || artistMatches(artist, item.artistName))
      )

      if (match) {
        const coverUrl = match.artworkUrl100.replace(/100x100bb/i, '300x300bb')
        return {
          coverUrl,
          coverSource: 'itunes',
        }
      }
    } catch {
      // Fall through to next query or provider
    }
  }
  return null
}

async function lookupCoverArtArchive ({ artist, album, title }) {
  if (!artist || (!album && !title)) return null

  const queryParts = [`artist:"${artist}"`]
  if (album) queryParts.push(`release:"${album}"`)
  else queryParts.push(`recording:"${title}"`)

  try {
    const endpoint = album ? 'release' : 'recording'
    const url = `https://musicbrainz.org/ws/2/${endpoint}/?query=${encodeURIComponent(queryParts.join(' AND '))}&fmt=json&limit=3`
    const res = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    const data = await res.json()

    let releaseIds = []
    if (endpoint === 'release' && Array.isArray(data?.releases)) {
      releaseIds = data.releases.map(r => r.id).filter(Boolean)
    } else if (endpoint === 'recording' && Array.isArray(data?.recordings)) {
      for (const rec of data.recordings) {
        if (Array.isArray(rec.releases)) {
          for (const rel of rec.releases) {
            if (rel.id) releaseIds.push(rel.id)
          }
        }
      }
    }

    for (const mbid of releaseIds.slice(0, 3)) {
      const artUrl = `https://coverartarchive.org/release/${mbid}/front-250`
      const check = await fetchWithTimeout(artUrl, {
        method: 'HEAD',
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT },
      })
      if (check.ok) {
        return {
          coverUrl: artUrl,
          coverSource: 'coverartarchive',
          touchedMusicBrainz: true,
        }
      }
    }

    return { coverUrl: null, coverSource: null, touchedMusicBrainz: true }
  } catch {
    return { coverUrl: null, coverSource: null, touchedMusicBrainz: true }
  }
}

// Runs the pure external lookup waterfall: Deezer -> iTunes -> MusicBrainz + Cover Art Archive
export async function lookupCoverWaterfall ({ artist, album, title }) {
  const query = {
    artist: cleanMetadata(artist),
    album: cleanMetadata(album),
    title: cleanMetadata(title),
  }

  let result = await lookupDeezer(query)
  let touchedMusicBrainz = false

  if (!result) {
    result = await lookupItunes(query)
  }

  if (!result) {
    const mb = await lookupCoverArtArchive(query)
    if (mb?.touchedMusicBrainz) touchedMusicBrainz = true
    if (mb?.coverUrl) {
      result = { coverUrl: mb.coverUrl, coverSource: mb.coverSource }
    }
  }

  return {
    coverUrl: result?.coverUrl || null,
    coverSource: result?.coverSource || 'none',
    touchedMusicBrainz,
  }
}

// Resolves a single Song document through: Local DB reuse -> Deezer -> iTunes -> MusicBrainz/Cover Art Archive
export async function resolveSongCover (song, { force = false, albumCache = new Map() } = {}) {
  if (!force && song.coverCheckedAt) {
    return {
      songId: song._id,
      title: song.title,
      artist: song.artist,
      album: song.album,
      coverUrl: song.coverUrl || null,
      coverSource: song.coverSource || 'none',
      skipped: true,
      externalCalled: false,
    }
  }

  const cleanArtist = cleanMetadata(song.artist)
  const cleanAlbum = cleanMetadata(song.album)
  const albumKey = cleanArtist && cleanAlbum ? `${normalizeForMatch(cleanArtist)}::${normalizeForMatch(cleanAlbum)}` : null

  // 1. Reuse already-resolved artwork from the same artist + album (in-memory batch cache or MongoDB)
  if (!force && albumKey) {
    if (albumCache.has(albumKey)) {
      const cachedUrl = albumCache.get(albumKey)
      song.coverUrl = cachedUrl
      song.coverSource = cachedUrl ? 'reused' : 'none'
      song.coverCheckedAt = new Date()
      await song.save()
      return {
        songId: song._id,
        title: song.title,
        artist: song.artist,
        album: song.album,
        coverUrl: song.coverUrl,
        coverSource: song.coverSource,
        skipped: false,
        externalCalled: false,
      }
    }

    if (song.artist && song.album) {
      const existing = await Song.findOne({
        _id: { $ne: song._id },
        artist: song.artist,
        album: song.album,
        coverUrl: { $ne: null },
      }).exec()

      if (existing && existing.coverUrl) {
        albumCache.set(albumKey, existing.coverUrl)
        song.coverUrl = existing.coverUrl
        song.coverSource = 'reused'
        song.coverCheckedAt = new Date()
        await song.save()
        return {
          songId: song._id,
          title: song.title,
          artist: song.artist,
          album: song.album,
          coverUrl: song.coverUrl,
          coverSource: song.coverSource,
          skipped: false,
          externalCalled: false,
        }
      }
    }
  }

  const { coverUrl, coverSource, touchedMusicBrainz } = await lookupCoverWaterfall({
    artist: song.artist,
    album: song.album,
    title: song.title,
  })

  if (albumKey) {
    albumCache.set(albumKey, coverUrl)
  }

  song.coverUrl = coverUrl
  song.coverSource = coverSource
  song.coverCheckedAt = new Date()
  await song.save()

  return {
    songId: song._id,
    title: song.title,
    artist: song.artist,
    album: song.album,
    coverUrl,
    coverSource,
    skipped: false,
    externalCalled: true,
    touchedMusicBrainz,
  }
}

// Sequentially resolves cover art for unique songs played by one show in a date range
export async function syncCoversForShowRange ({ showId, from, to, force = false, limit = 100 }) {
  const playRows = await PlayedSong.aggregate([
    { $match: { date: { $gte: from, $lt: to } } },
    ...attributePlaysToShows(),
    { $match: { attributedShowId: new mongoose.Types.ObjectId(showId) } },
    { $group: { _id: '$songId', firstPlayed: { $min: '$date' } } },
    { $sort: { firstPlayed: 1 } },
    { $limit: limit },
  ])

  const songIds = playRows.map(row => row._id)
  if (songIds.length === 0) {
    return {
      totalUniqueSongs: 0,
      counts: { deezer: 0, itunes: 0, coverartarchive: 0, reused: 0, none: 0, skipped: 0 },
      items: [],
    }
  }

  const songs = await Song.find({ _id: { $in: songIds } }).exec()
  const songsById = new Map(songs.map(s => [String(s._id), s]))
  const orderedSongs = songIds.map(id => songsById.get(String(id))).filter(Boolean)

  const counts = { deezer: 0, itunes: 0, coverartarchive: 0, reused: 0, none: 0, skipped: 0 }
  const items = []
  const albumCache = new Map()

  for (let i = 0; i < orderedSongs.length; i++) {
    const outcome = await resolveSongCover(orderedSongs[i], { force, albumCache })
    items.push(outcome)

    if (outcome.skipped) {
      counts.skipped++
    } else if (counts[outcome.coverSource] != null) {
      counts[outcome.coverSource]++
    }

    // Polite sequential pacing whenever an external API was called
    if (outcome.externalCalled && i < orderedSongs.length - 1) {
      await sleep(outcome.touchedMusicBrainz ? MUSICBRAINZ_DELAY_MS : DEFAULT_DELAY_MS)
    }
  }

  return {
    totalUniqueSongs: orderedSongs.length,
    counts,
    items,
  }
}
