import { useEffect, useMemo, useState } from 'react'
import { getJson } from './api'
import { formatScheduleSlot, getMondaySundayWeek } from './dates'
import GuideBox from './GuideBox'
import Icon from './Icon'

export default function ShowDirectory () {
  const [shows, setShows] = useState(null)
  const [listenersByShow, setListenersByShow] = useState({})
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  const currentWeek = useMemo(() => getMondaySundayWeek(), [])

  useEffect(() => {
    let active = true

    getJson('get-shows')
      .then(data => {
        if (!active) return
        setShows(Array.isArray(data) ? data : [])
      })
      .catch(err => {
        if (!active) return
        console.error(err)
        setError('Could not load shows right now.')
        setShows([])
      })

    const params = new URLSearchParams({ from: currentWeek.from, to: currentWeek.to })
    getJson(`get-listener-stats?${params}`)
      .then(data => {
        if (!active || !data?.byShow) return
        setListenersByShow(data.byShow)
      })
      .catch(() => {
        // Listener stats are optional while loading; leave empty on error
      })

    return () => { active = false }
  }, [currentWeek])

  const filtered = useMemo(() => {
    if (!shows) return []
    const q = search.trim().toLowerCase()
    if (!q) return shows
    return shows.filter(show =>
      `${show.title || ''} ${show.host || ''} ${formatScheduleSlot(show)}`.toLowerCase().includes(q)
    )
  }, [shows, search])

  return (
    <div className='view'>
      <div className='view-head'>
        <div>
          <div className='label'>DJ Platform</div>
          <h2 className='view-title'>DJ Show Hub</h2>
        </div>
        <div className='view-actions'>
          <GuideBox
            title='How this works'
            steps={[
              'Pick any show below to open its DJ dashboard.',
              'Each show page displays songs played for the Monday–Sunday week and listener counts from the Snow tuner.',
              'Use "Create a Show" to add a new show for the semester schedule.',
            ]}
          />
          <a className='btn-pill primary' href='#/shows/new'>
            <Icon name='add' />
            <span>Create a Show</span>
          </a>
        </div>
      </div>

      <div className='search-pill'>
        <Icon name='search' />
        <input
          type='search'
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder='Search by show title, host, or day…'
          aria-label='Search shows'
        />
      </div>

      {error && <p className='status-msg error'>{error}</p>}

      {shows === null ? (
        <div className='show-grid'>
          {Array.from({ length: 6 }).map((_, i) => (
            <div className='show-card skeleton' key={i}>
              <div className='show-card-icon-placeholder' />
              <div className='show-card-body'>
                <span className='loading-placeholder' style={{ width: '10em' }} />
                <span className='loading-placeholder' style={{ width: '7em', marginTop: '8px' }} />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className='status-msg'>
          {search.trim() ? 'No shows match your search.' : 'No active shows found yet.'}
        </p>
      ) : (
        <div className='show-grid'>
          {filtered.map(show => {
            const stats = listenersByShow[String(show._id)]
            const accent = show.colorLight || show.colorDark
            return (
              <a
                key={show._id}
                href={`#/shows/${show._id}`}
                className='show-card'
                style={accent ? { '--show-light': accent } : undefined}
              >
                <div className='show-card-art'>
                  {show.iconUrl ? (
                    <img src={show.iconUrl} alt='' loading='lazy' />
                  ) : (
                    <Icon name='radio' />
                  )}
                </div>
                <div className='show-card-body'>
                  <div className='show-card-title'>{show.title}</div>
                  <div className='show-card-meta'>
                    {[show.host, formatScheduleSlot(show)].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {stats && stats.uniqueListeners > 0 && (
                  <span className='show-card-stat'>
                    <Icon name='headphones' />
                    {stats.uniqueListeners}
                  </span>
                )}
                <span className='show-card-chevron' aria-hidden='true'>
                  <Icon name='chevronRight' />
                </span>
              </a>
            )
          })}
        </div>
      )}
    </div>
  )
}
