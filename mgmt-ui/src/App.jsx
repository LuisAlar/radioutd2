import { useEffect, useState } from 'react'
import CreateShowForm from './CreateShowForm'
import GuideBox from './GuideBox'
import Icon from './Icon'
import OnAirCard from './OnAirCard'
import ShowDirectory from './ShowDirectory'
import ShowHub from './ShowHub'
import { TOOL_GROUPS } from './tools'
import logo from './assets/radioutd-logo.png'

function parseHashRoute (hash) {
  const clean = (hash || '').replace(/^#/, '').replace(/\/+$/, '') || '/'
  if (clean === '/shows/new') return { name: 'create-show' }
  if (clean === '/shows') return { name: 'shows' }
  const match = clean.match(/^\/shows\/([^/]+)$/)
  if (match) return { name: 'show-hub', showId: decodeURIComponent(match[1]) }
  return { name: 'home' }
}

function ToolCard ({ tool }) {
  const href = tool.route || (import.meta.env.BASE_URL + tool.page)
  return (
    <a className='tool' href={href}>
      <span className='tool-head'>
        <span className='tool-icon'><Icon name={tool.icon} /></span>
        <span className='tool-name'>{tool.name}</span>
      </span>
      <span className='tool-desc'>{tool.description}</span>
      {tool.password && <span className='chip'><Icon name='lock' />{tool.password}</span>}
    </a>
  )
}

function DashboardHome () {
  return (
    <>
      <header className='header'>
        <img className='logo' src={logo} alt='Radio UTD' width='431' height='119' />
        <h1>Management</h1>
      </header>

      <OnAirCard />

      <div className='home-guide-row'>
        <GuideBox
          title='New DJ? Quick guide'
          steps={[
            'Open "DJ Show Hub" to pick your show, view Songs This Week, and check listener counts.',
            'Use "Create a Show" to add a new show to the semester schedule.',
            'Use "Comments" during your live shift to read messages sent from the Snow tuner.',
          ]}
        />
      </div>

      {TOOL_GROUPS.map(group => (
        <section className='group' key={group.name}>
          <h2 className='label'>{group.name}</h2>
          <div className='tools'>
            {group.tools.map(tool => (
              <ToolCard key={tool.route || tool.page} tool={tool} />
            ))}
          </div>
        </section>
      ))}
    </>
  )
}

export default function App () {
  const [route, setRoute] = useState(() => parseHashRoute(window.location.hash))

  useEffect(() => {
    function handleHashChange () {
      setRoute(parseHashRoute(window.location.hash))
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Shows and the schedule all run on Central time
  const today = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Chicago',
  }).format(new Date())

  return (
    <div className='app'>
      <nav className='topbar' aria-label='Dashboard navigation'>
        <div className='topbar-left'>
          <a href='/'><Icon name='back' />Radio UTD</a>
          <span className='topbar-sep' aria-hidden='true' />
          <a href='#/' className={route.name === 'home' ? 'nav-link active' : 'nav-link'}>Home</a>
          <a href='#/shows' className={route.name === 'shows' || route.name === 'show-hub' ? 'nav-link active' : 'nav-link'}>DJ Shows</a>
          <a href='#/shows/new' className={route.name === 'create-show' ? 'nav-link active' : 'nav-link'}>Create Show</a>
        </div>
        <span className='topbar-date'>{today}</span>
      </nav>

      {route.name === 'home' && <DashboardHome />}
      {route.name === 'shows' && <ShowDirectory />}
      {route.name === 'show-hub' && <ShowHub showId={route.showId} />}
      {route.name === 'create-show' && <CreateShowForm />}
    </div>
  )
}
