# Enriching a Media Catalog With Zero Binary Storage

An engineering case study on using a single-query MongoDB aggregation, multi-provider API waterfall, and `bulkWrite` fan-out updates to backfill external album artwork URLs efficiently at low compute cost.

## Overview

A web application displaying music playlists for a college radio station needed album cover artwork next to every song. The system runs on a constrained serverless tier (Vercel) backed by MongoDB, holding **34,266 songs** logged over time from radio broadcast automation software.

Rather than storing image files on disk or in object storage, the goal was to resolve and reference externally hosted CDN image URLs while keeping database reads, database writes, serverless compute, and third-party API calls as small as possible.

## Constraints

- **Zero image storage**: Never save or proxy image binaries (JPG/PNG) on the application server or database—store only lightweight CDN URL strings and let browsers load images directly from upstream CDNs.
- **Zero render-time lookups**: Opening a playlist page must never trigger external API calls; reads should come strictly from our own database.
- **Third-party rate limits**: Public music metadata APIs enforce strict throttling (ranging from 1 request/second on open-source archives to 20–50 requests per window on commercial catalogs).
- **Serverless compute budget**: Keeping function invocations, origin transfer, and Active CPU low is critical to stay within free hosting limits.
- **Noisy broadcast tags**: Automated radio logs frequently include extra text such as leading track numbers (`03 Song`), parenthetical tags (`(Clean)`, `(Radio Edit)`), or trailing file extensions (`mp3`).

## Why Naive Approaches Fail

| Naive Approach | Bottleneck |
| --- | --- |
| **Fetching covers during page rendering** | Every visitor triggers dozens of live external API calls, causing slow loads, `429` rate-limit errors, and high serverless CPU usage. |
| **Scanning the entire catalog** | Querying all 34,266 songs requires ~24,800 lookups—spending ~94% of the work on archived tracks nobody is currently viewing. |
| **Looping show-by-show** | Re-scanning play logs per show repeats expensive joins and re-checks shared artists and albums played across multiple shows. |
| **Saving one record per song (`song.save()`)** | Updating 345 songs requires 345 separate network round-trips to the database and misses sibling tracks from the same album. |

## Architecture

Separating **offline enrichment** (a resumable local CLI batch script) from **online serving** (a read-only API + browser CDN loading) keeps runtime latency and serverless compute near zero.

```mermaid
flowchart LR
  subgraph Batch["Offline Resumable Batch Job (0 Serverless Compute)"]
    Agg["1. Single-Query Aggregation (Played Events -> Unchecked Album Buckets)"] --> Waterfall["2. Multi-Provider Waterfall (DB Reuse -> Deezer -> iTunes -> Cover Art Archive)"]
    Waterfall --> Bulk["3. Chunked bulkWrite Fan-Out (updateMany by Artist + Album)"]
  end

  Bulk --> DB[("MongoDB: Song + PlayedSong")]

  subgraph Runtime["Online Read Path (0 External API Calls)"]
    UI["Web Playlist UI"] --> API["Read-Only Stats API"]
    API --> DB
    UI -. "<img src=coverUrl>" .-> CDN["External Music CDNs (Deezer / Apple / Internet Archive)"]
  end
```

## Pattern 1: Single-Query Activity-Filtered Aggregation

Instead of scanning all 34,266 catalog entries or looping over individual shows, the batch script (`scripts/backfill-covers.mjs`) runs **one MongoDB aggregation pipeline** starting from the play-history collection (`PlayedSong`).

### Pipeline Steps and Reasoning

1. **Filtering by recent activity (`$match` on `date`)**:
   - Hits the existing `{ date: 1 }` index on `PlayedSong` to isolate only songs actually played in the target window (for example, the current semester).
   - Cuts the working set from **34,266 catalog songs** down to **1,994 active songs**—a **94% reduction** before making a single external request.
2. **Collapsing duplicate plays (`$group` by `songId`)**:
   - Deduplicates repeated plays across every show in one pass while summing `plays` per track so popular songs can be prioritized.
3. **Joining catalog metadata and skipping completed work (`$lookup` + `$match`)**:
   - Joins `Song` documents and keeps only records where `coverCheckedAt: null`.
   - Guarantees idempotency: stopping and restarting the script never re-processes already-checked tracks.
4. **Grouping by parent entity (`$group` by `(artist, album)`)**:
   - Tracks sharing the same normalized `artist` and `album` collapse into a single **album bucket** (preserving raw casing variants via `$addToSet` for exact index matching later).
   - Tracks with an empty `album` field (singles) stay in individual **single buckets** keyed by `songId`.
   - Collapses 1,994 active songs into **1,591 unique lookup buckets** (1,245 albums + 346 singles).
5. **Prioritizing highest visibility (`$sort` by `totalPlays: -1`, `$limit`)**:
   - Enriches the most frequently played albums first, maximizing visible artwork coverage early even when running small incremental chunks.

## Pattern 2: Chunked `bulkWrite` Fan-Out Updates

After resolving an album bucket's cover URL, the script avoids updating one track at a time. Instead, it buffers MongoDB operations in memory and flushes them in chunks (default: 25 buckets) using `Song.bulkWrite(ops, { ordered: false })`.

### Fan-Out Reasoning

- **Album-wide propagation (`updateMany`)**:
  - For an album bucket, the script emits an `updateMany` filtered by `{ artist, album, coverCheckedAt: null }` backed by a compound `{ artist: 1, album: 1 }` index.
  - Resolving **one** played track from an album automatically populates the cover URL for **every unchecked track on that same album across the entire 34,266-song catalog** at zero extra API cost.
- **Collapsing database round-trips**:
  - Grouping 25 `updateMany` / `updateOne` operations into a single `bulkWrite` turns hundreds of individual document saves into 1–2 network round-trips.
- **Safe interruption (`SIGINT` + `finally` flush)**:
  - Flushing pending buffered operations on exit ensures pressing `Ctrl+C` mid-run preserves all progress made up to that moment.

## Pattern 3: Multi-Provider Waterfall and Negative Caching

Each unique bucket passes through a deterministic, zero-signup lookup chain (`utils/fetch-cover-art.js`):

1. **Metadata normalization**: Strips leading track numbers (`03 `), trailing file extensions (`mp3`), `(Clean)` / `(Radio Edit)` tags, and `feat.` clauses before querying.
2. **Local database reuse**: Checks if another song from the same `(artist, album)` already has a saved `coverUrl` before leaving the network.
3. **Provider waterfall**:
   - **Primary — Deezer Public API**: No API key, generous burst limit (~50 req / 5 s). Runs structured quoted search first, then an unquoted query guarded by artist-name similarity validation.
   - **Fallback 1 — iTunes Search API**: No API key, broad mainstream and indie catalog; upgrades `100x100bb` thumbnails to `300x300bb`.
   - **Fallback 2 — MusicBrainz + Cover Art Archive**: 100% open source and nonprofit; queries MusicBrainz releases (with a required `User-Agent` and 1.1 s pacing) and verifies the Internet Archive `front-250` image with a `HEAD` request.
4. **Negative caching**: If all providers miss (for example, an unreleased local demo), the script still stamps `coverUrl: null`, `coverSource: 'none'`, and `coverCheckedAt: now` so future batch runs skip it automatically.

## Database Design Trade-Offs

Two schema designs were evaluated before implementation:

| Design | Trade-Offs |
| --- | --- |
| **Embedded URL fields on `Song` (Chosen)** (`coverUrl`, `coverSource`, `coverCheckedAt`) | Zero extra `$lookup` joins during playlist reads; lowest serverless CPU and read latency; handles blank-album singles cleanly. Minor string duplication (~80 bytes per track on shared albums) is offset by `{ artist, album }` fan-out writes. |
| **Separate `AlbumArt` collection** (`key`, `coverUrl`, `checkedAt`) | Strictly normalized one-record-per-album storage, but adds a second join on every playlist read and requires fallback keys for singles lacking album names. |

In a read-heavy document database running under strict serverless CPU limits, embedding a tiny 1-to-1 URL reference directly on `Song` eliminated an extra join on every user request while `updateMany` preserved album-level lookup deduplication.

## Measured Results

Tested live against the production MongoDB catalog using a 50-bucket batch (`node scripts/backfill-covers.mjs --since 2026-08-01 --limit 50 --chunk 25`):

| Metric | Naive Full-Catalog / Per-Song Approach | Optimized Aggregation + `bulkWrite` Pattern | Improvement |
| --- | --- | --- | --- |
| **Active catalog scope** | 34,266 songs (~24,808 lookups) | 1,994 active songs -> 1,591 buckets | **94% smaller scope** |
| **Songs enriched per 50 lookups** | 50 songs (1:1) | **345 catalog songs updated** (161 played + 184 catalog siblings) | **6.9x fan-out multiplier** |
| **Database write round-trips (for 345 songs)** | 345 individual `.save()` calls | **2 `bulkWrite` calls** | **99.4% fewer DB writes** |
| **Match rate (50 buckets)** | — | **92.0%** (Deezer: 40, iTunes: 4, Reused: 2, Misses: 4) | 80% resolved by fastest provider |
| **Re-run external calls (idempotency check)** | Re-queries all items | **0 external requests** (100% skipped via `coverCheckedAt`) | Zero wasted quota |
| **Serverless compute & binary storage** | Per-request CPU + image hosting | **0 Vercel invocations, 0 bytes image storage** | Zero hosting overhead |

## Running the Batch Script

```sh
# Preview candidate buckets without calling external APIs or writing to MongoDB
npm run backfill:covers -- --since 2026-08-01 --limit 50 --dry-run

# Run a resumable 200-bucket chunk (flushing every 25 buckets via bulkWrite)
npm run backfill:covers -- --since 2026-08-01 --limit 200 --chunk 25

# Weekly refresh for newly played tracks
npm run backfill:covers -- --since 2026-12-10 --limit 100
```
