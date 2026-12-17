import { useEffect, useMemo, useState } from 'react'
import { getJson } from './api'
import { formatScheduleSlot, formatWeekLabel, getMondaySundayWeek, shiftWeek } from './dates'
import GuideBox from './GuideBox'
import Icon from './Icon'
import { attachMusicLinks } from './musicLinks'

function SongPill ({ song }) {
  const [imgFailed, setImgFailed] = useState(false)
  const links = song.links
  const songLabel = [song.title, song.artist].filter(Boolean).join(' by ') || 'this song'
  const showImage = Boolean(song.imageUrl) && !imgFailed

  return (
    <article className='song-pill'>
      <div className={showImage ? 'song-art-slot has-art' : 'song-art-slot'} aria-hidden='true'>
        {showImage ? (
          <img
            src={song.imageUrl}
            alt=''
            loading='lazy'
            onError={() => setImgFailed(true)}
          />
        ) : (
          <Icon name='note' />
        )}
      </div>

      <div className='song-pill-text'>
        <div className='song-pill-title'>{song.title || '[Unknown song]'}</div>
        <div className='song-pill-artist'>{song.artist || '[Unknown artist]'}</div>
        {song.album && <div className='song-pill-album'>{song.album}</div>}
      </div>

      {(links?.spotify || links?.appleMusic) && (
        <div className='song-pill-links'>
          {links.spotify && (
            <a
              className='song-link-btn spotify'
              href={links.spotify}
              target='_blank'
              rel='noopener noreferrer'
              aria-label={`Search ${songLabel} on Spotify`}
              title='Search on Spotify'
            >
              <Icon name='spotify' />
              <span>Spotify</span>
            </a>
          )}
          {links.appleMusic && (
            <a
              className='song-link-btn apple'
              href={links.appleMusic}
              target='_blank'
              rel='noopener noreferrer'
              aria-label={`Search ${songLabel} on Apple Music`}
              title='Search on Apple Music'
            >
              <Icon name='apple' />
              <span>Apple Music</span>
            </a>
          )}
        </div>
      )}
    </article>
  )
}

export default function ShowHub ({ showId }) {
  const defaultWeek = useMemo(() => getMondaySundayWeek(), [])
  const [week, setWeek] = useState(defaultWeek)
  const [show, setShow] = useState(undefined)
  const [songs, setSongs] = useState(null)
  const [listenerStats, setListenerStats] = useState(null)
  const [error, setError] = useState(null)

  const isCurrentWeek = week.from === defaultWeek.from && week.to === defaultWeek.to

  // Load show metadata once per showId
  useEffect(() => {
    let active = true
    setShow(undefined)

    getJson('get-shows')
      .then(allShows => {
        if (!active) return
        const found = Array.isArray(allShows)
          ? allShows.find(item => String(item._id) === String(showId))
          : null
        if (found) {
          setShow(found)
          return
        }
        // Fallback for retired shows: look up via play stats over the past year
        const params = new URLSearchParams({ view: 'shows', from: shiftWeek(defaultWeek, -51).from, to: defaultWeek.to })
        return getJson(`get-play-stats?${params}`).then(data => {
          if (!active) return
          const match = data?.shows?.find(item => String(item.showId) === String(showId))
          setShow(match ? { ...match, _id: match.showId } : null)
        })
      })
      .catch(err => {
        if (!active) return
        console.error(err)
        setShow(null)
      })

    return () => { active = false }
  }, [showId, defaultWeek])

  // Load songs and listener counts for the selected Monday–Sunday week
  useEffect(() => {
    let active = true
    setSongs(null)
    setListenerStats(null)
    setError(null)

    const songParams = new URLSearchParams({
      view: 'playlist',
      showId,
      from: week.from,
      to: week.to,
    })

    const listenerParams = new URLSearchParams({
      showId,
      from: week.from,
      to: week.to,
    })

    getJson(`get-play-stats?${songParams}`)
      .then(data => {
        if (!active) return
        setSongs(attachMusicLinks(data))
      })
      .catch(err => {
        if (!active) return
        console.error(err)
        setError('Could not load songs for this week.')
        setSongs([])
      })

    getJson(`get-listener-stats?${listenerParams}`)
      .then(data => {
        if (!active) return
        setListenerStats(data || { uniqueListeners: 0, tuneIns: 0 })
      })
      .catch(() => {
        if (!active) return
        setListenerStats({ uniqueListeners: 0, tuneIns: 0 })
      })

    return () => { active = false }
  }, [showId, week])

  const showColor = show?.colorLight || show?.colorDark || undefined
  const showImage = show?.iconUrl || show?.bgHorizontalUrl || show?.bgVerticalUrl || null
  const songCount = songs === null ? null : songs.length
  const listenerCount = listenerStats === null ? null : listenerStats.uniqueListeners

  return (
    <div className='view show-hub' style={showColor ? { '--show-light': showColor } : undefined}>
      <div className='hub-subbar'>
        <a className='back-link' href='#/shows'>
          <Icon name='back' />
          <span>All Shows</span>
        </a>
        <GuideBox
          title='How this works'
          steps={[
            'The top right shows your listener count and total songs logged for the selected Monday–Sunday week.',
            'Use the arrows to step back through earlier weeks.',
            'Every song logged from Zetta during your show appears as a stacked card below.',
            'Use the Spotify or Apple Music buttons on any song to open a direct search for it.',
          ]}
        />
      </div>

      {/* V2-tuner-style show heading with compact analytics on the right */}
      <header className='hub-heading'>
        <div className='hub-heading-main'>
          {showImage && (
            <img className='hub-show-icon' src={showImage} alt='' />
          )}
          <div className='hub-title-block'>
            <div className='hub-schedule-label'>
              {show === undefined ? (
                <span className='loading-placeholder' style={{ width: '10em' }} />
              ) : show === null ? (
                'Show not found'
              ) : (
                formatScheduleSlot(show)
              )}
            </div>
            <h2 className='hub-show-title'>
              {show === undefined ? (
                <span className='loading-placeholder' style={{ width: '8em' }} />
              ) : show === null ? (
                'Unknown Show'
              ) : (
                show.title
              )}
            </h2>
            {show === undefined ? (
              <div className='hub-show-host'>
                <span className='loading-placeholder' style={{ width: '7em' }} />
              </div>
            ) : show?.host ? (
              <div className='hub-show-host'>DJ — {show.host}</div>
            ) : null}
          </div>
        </div>

        <div className='hub-compact-stats' aria-label='Weekly show stats'>
          <div
            className='stat-pill'
            title={listenerStats?.tuneIns != null ? `${listenerStats.tuneIns} total tune-ins this week` : undefined}
          >
            <Icon name='headphones' />
            <span className='stat-pill-value'>
              {listenerCount === null ? '—' : listenerCount}
            </span>
            <span className='stat-pill-label'>
              {listenerCount === 1 ? 'Listener' : 'Listeners'}
            </span>
          </div>

          <div className='stat-pill'>
            <Icon name='note' />
            <span className='stat-pill-value'>
              {songCount === null ? '—' : songCount}
            </span>
            <span className='stat-pill-label'>
              {songCount === 1 ? 'Song' : 'Songs'}
            </span>
          </div>
        </div>
      </header>

      {show?.description && (
        <p className='hub-description'>{show.description}</p>
      )}

      {/* Compact Monday–Sunday week picker */}
      <div className='week-bar'>
        <button
          type='button'
          className='week-nav-btn'
          aria-label='Previous week'
          onClick={() => setWeek(prev => shiftWeek(prev, -1))}
        >
          <Icon name='chevronLeft' />
        </button>

        <span className='week-label'>{formatWeekLabel(week)}</span>

        <button
          type='button'
          className='week-nav-btn'
          aria-label='Next week'
          disabled={isCurrentWeek}
          onClick={() => setWeek(prev => shiftWeek(prev, 1))}
        >
          <Icon name='chevronRight' />
        </button>

        {!isCurrentWeek && (
          <button
            type='button'
            className='week-reset-btn'
            onClick={() => setWeek(defaultWeek)}
          >
            This week
          </button>
        )}
      </div>

      {/* Songs list */}
      <section className='hub-songs-section' aria-labelledby='songs-this-week-heading'>
        <h3 id='songs-this-week-heading' className='songs-heading'>Songs This Week</h3>

        {error && <p className='status-msg error'>{error}</p>}

        {songs === null ? (
          <div className='song-pill-stack'>
            {Array.from({ length: 5 }).map((_, i) => (
              <div className='song-pill skeleton' key={i}>
                <div className='song-art-slot' />
                <div className='song-pill-text'>
                  <span className='loading-placeholder' style={{ width: '12em' }} />
                  <span className='loading-placeholder' style={{ width: '8em', marginTop: '8px' }} />
                </div>
              </div>
            ))}
          </div>
        ) : songs.length === 0 ? (
          <div className='empty-songs-card'>
            <Icon name='note' />
            <p>No songs logged for this show during {formatWeekLabel(week)}.</p>
          </div>
        ) : (
          <div className='song-pill-stack'>
            {songs.map((song, index) => (
              <SongPill key={`${song.title}-${song.artist}-${index}`} song={song} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
