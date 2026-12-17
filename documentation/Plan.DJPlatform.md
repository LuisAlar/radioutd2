# DJ Platform Plan

## Goal

Expand the Radio UTD management dashboard (`mgmt-ui/`) into an open-access DJ platform built around three priorities:

1. **DJ Show Hub**: Giving DJ hosts an open, V2-tuner-inspired view of their show, the songs played that week, and compact listener/song counts.
2. **Show Creation Page**: Providing an in-site form using the existing `Show` fields for adding shows for a fixed semester schedule.
3. **Full-Stack Listener Analytics**: Tracking active stream listeners from the Snow HTML/JS tuner into MongoDB with automatic TTL expiration and surfacing listener counts on each DJ's page.

Authentication and management passwords are on hold for now. Playlist exporting and mid-semester time-slot moving are out of scope.

## Core Features

### 1. Guided Dashboard Tasks

Every dashboard view pairs its tools with a short, collapsible guide explaining what the view does and how to use it.

### 2. Open-Access DJ Show Hub

Giving every DJ (and any visitor) open, read-only access to existing shows with no login required:

- **V2 Tuner Aesthetic**: Dark canvas (`#191414`), `--show-light` accents, and rounded pill song cards (`#262222`) without a bottom playback/controls bar.
- **Compact Header Stats**: Showing **Listeners** and **Songs** small on the right side of the show title—no separate analytics section and no average listening time.
- **Monday–Sunday Weeks**: Defaulting to the current Monday–Sunday week with simple week navigation.
- **Songs This Week**: Displaying stacked pill-style song cards with an open artwork slot reserved on the left (for plugging in song cover images later), showing title, artist, and album with no timestamp column.

### 3. Show Creation Page

Providing a dedicated creation page inside `mgmt-ui/` with all fields from `models/Show.js`:

- `title`, `host`, `description`
- `iconUrl`, `bgHorizontalUrl`, `bgVerticalUrl`
- `colorLight`, `colorDark`
- `day` (0–6), `startHour` (0–23), `endHour` (1–24)

Includes a live preview card styled like the tuner. No time-slot moving or swapping workflow since schedules stay fixed for each semester.

### 4. Full-Stack Listener Tracking

Tracking active listening end to end across Snow, Vercel, MongoDB, and `mgmt-ui/`:

- **Snow Tuner Client (`snow-tuner/tuner-v2.js`)**: Plain vanilla JS tracker firing on `audio` `play`, sending a 3-minute heartbeat while actively playing, and closing via `navigator.sendBeacon` on `pause` or `pagehide`.
- **Schedule Matching**: Server stamps Central wall-clock time via `newCentralTimezoneDate()` and matches against the active `Show` schedule (`getCurrentShow()`). Off-schedule (Shuffle) sessions are tracked too with `showId: null`.
- **Database Model (`models/ListenerSession.js`)**: Stores anonymous `clientId`, `sessionId`, `showId`, `startedAt`, `lastSeenAt`, `endedAt`, `durationSec`, and `expiresAt` with a MongoDB TTL index (365 days).
- **Analytics API (`api/get-listener-stats.js`)**: Aggregates unique listeners and total tune-ins per show (or station-wide) for a date range, with 60-second CDN caching.

## Visual Layout

### DJ Show Hub (`#/shows/:showId`)

```text
+-------------------------------------------------------------------+
| <- All Shows                                   [ ? How to use ]   |
+-------------------------------------------------------------------+
| Wed 4pm - 6pm  ·  Host Name                                       |
| SHOW TITLE                        [ 31 Listeners ]  [ 28 Songs ]  |
| Short show description...                                         |
| Week (Mon - Sun): [ < ]  Dec 14 - Dec 20, 2026  [ > ]             |
+-------------------------------------------------------------------+
| Songs This Week                                                   |
| +---------------------------------------------------------------+ |
| | [ Art Slot ]  Song Title                                      | |
| |               Artist Name  ·  Album Name                      | |
| +---------------------------------------------------------------+ |
| +---------------------------------------------------------------+ |
| | [ Art Slot ]  Another Song Title                              | |
| |               Another Artist  ·  Another Album                | |
| +---------------------------------------------------------------+ |
+-------------------------------------------------------------------+
```

## Architecture

```mermaid
flowchart LR
  Snow["Snow Tuner (tuner-v2.js)"] --> TrackAPI["POST /api/track-listener"]
  TrackAPI --> Match["Match Active Show (Central Time)"]
  Match --> DB[("MongoDB: Show, Song, PlayedSong, ListenerSession (TTL)")]

  Zetta["Zetta Automation"] --> AddSong["GET /api/add-song"]
  AddSong --> DB

  CreateUI["Create Show Page (mgmt-ui)"] --> CreateAPI["POST /api/create-show"]
  CreateAPI --> DB

  DJUI["DJ Show Hub (mgmt-ui)"] --> PlayStats["GET /api/get-play-stats"]
  DJUI --> ListenerStats["GET /api/get-listener-stats"]
  PlayStats --> DB
  ListenerStats --> DB
```

## Locked Decisions

| Topic | Decision |
| --- | --- |
| **Listener Trigger** | Track active `play` events with a 3-minute heartbeat while playing and `sendBeacon` on `pause`/`pagehide` |
| **Off-Schedule Listening** | Track Shuffle / off-schedule sessions with `showId: null` |
| **Data Retention** | Auto-expire `ListenerSession` documents after 365 days via MongoDB TTL index on `expiresAt` |
| **Access & Auth** | Open access for DJ dashboards and Create Show for now; auth deferred |
| **Week Window** | Monday through Sunday |
| **DJ Show Layout** | V2-tuner-styled stacked pill song cards with open art slot, no bottom player controls, no song timestamps, heading `Songs This Week`, and compact Listeners + Songs counts on the right of the show title |
