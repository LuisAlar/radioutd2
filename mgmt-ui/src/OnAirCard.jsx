import { useEffect, useState } from 'react'
import { getJson } from './api'
import Icon from './Icon'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function formatHour (hour) {
  const suffix = hour < 12 || hour === 24 ? 'am' : 'pm'
  return `${hour % 12 === 0 ? 12 : hour % 12}${suffix}`
}

function Placeholder ({ width }) {
  return <span className='loading-placeholder' style={{ width }} />
}

function NowPlaying ({ song }) {
  if (song === undefined) return <Placeholder width='14em' />
  if (!song?.title) return <span className='np-song'>Nothing reported yet</span>
  return (
    <span className='np-song'>
      <strong>{song.title}</strong> {[song.artist, song.album].filter(Boolean).join(' · ')}
    </span>
  )
}

// The show on air and the song the tuner shows, styled like the tuner's centre card.
// Fetched once per visit, not polled, so a dashboard tab left open adds no requests.
export default function OnAirCard () {
  // Each is undefined while loading, and null if it could not be loaded
  const [show, setShow] = useState()
  const [song, setSong] = useState()

  useEffect(() => {
    // get-current-show also fails when no show is scheduled right now
    getJson('get-current-show')
      .then(data => setShow(data.show))
      .catch(error => { console.error(error); setShow(null) })
    getJson('get-current-song')
      .then(setSong)
      .catch(error => { console.error(error); setSong(null) })
  }, [])

  const bg = show?.bgHorizontalUrl || show?.bgVerticalUrl

  let name = <Placeholder width='8em' />
  let meta = <Placeholder width='12em' />
  if (show) {
    name = show.title
    meta = [show.host, `${DAY_NAMES[show.day]} ${formatHour(show.startHour)}–${formatHour(show.endHour)}`].filter(Boolean).join(' · ')
  } else if (show === null) {
    name = 'Nothing on the schedule'
    meta = 'No show is scheduled right now.'
  }

  return (
    <section
      className={bg ? 'on-air has-bg' : 'on-air'}
      aria-label='Current show'
      style={show?.colorLight ? { '--show-light': show.colorLight } : undefined}
    >
      {bg && <div className='on-air-bg' style={{ backgroundImage: `url("${bg}")` }} aria-hidden='true' />}
      <span className={show ? 'pill live' : 'pill'}>{show === null ? 'Off-Air' : 'On-Air'}</span>

      <div className='on-air-show'>
        {show?.iconUrl && <img className='on-air-icon' src={show.iconUrl} alt='' />}
        <div className='on-air-text'>
          <h2 className='on-air-name'>
            {show?._id ? (
              <a className='on-air-link' href={`#/shows/${show._id}`}>{name}</a>
            ) : (
              name
            )}
          </h2>
          <div className='on-air-meta'>{meta}</div>
        </div>
      </div>

      <div className='now-playing'>
        <Icon name='note' className='np-icon' />
        <div className='np-text'>
          <div className='label'>Now playing</div>
          <NowPlaying song={song} />
        </div>
      </div>
    </section>
  )
}
