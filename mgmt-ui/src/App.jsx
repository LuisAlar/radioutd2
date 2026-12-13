import Icon from './Icon'
import OnAirCard from './OnAirCard'
import { TOOL_GROUPS } from './tools'
import logo from './assets/radioutd-logo.png'

function ToolCard ({ tool }) {
  return (
    <a className='tool' href={import.meta.env.BASE_URL + tool.page}>
      <span className='tool-head'>
        <span className='tool-icon'><Icon name={tool.icon} /></span>
        <span className='tool-name'>{tool.name}</span>
      </span>
      <span className='tool-desc'>{tool.description}</span>
      {tool.password && <span className='chip'><Icon name='lock' />{tool.password}</span>}
    </a>
  )
}

export default function App () {
  // Shows and the schedule all run on Central time
  const today = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Chicago' }).format(new Date())

  return (
    <div className='app'>
      <nav className='topbar'>
        <a href='/'><Icon name='back' />Radio UTD API</a>
        <span>{today}</span>
      </nav>

      <header className='header'>
        <img className='logo' src={logo} alt='Radio UTD' width='431' height='119' />
        <h1>Management</h1>
      </header>

      <OnAirCard />

      {TOOL_GROUPS.map(group => (
        <section className='group' key={group.name}>
          <h2 className='label'>{group.name}</h2>
          <div className='tools'>
            {group.tools.map(tool => <ToolCard key={tool.page} tool={tool} />)}
          </div>
        </section>
      ))}
    </div>
  )
}
