// The plain-HTML tool pages in public/mgmt/. The dashboard only links to them, so
// they work exactly as before. `password` is the password the page asks for, if any.
export const TOOL_GROUPS = [
  {
    name: 'On air',
    tools: [
      { page: 'comments.html', icon: 'chat', name: 'Comments', password: 'DJ password', description: 'Messages listeners send to the DJ from the tuner.' },
      { page: 'manual-now-playing.html', icon: 'note', name: 'Now Playing (Manual)', password: 'Automation password', description: 'Set the song the tuner shows by hand.' },
    ],
  },
  {
    name: 'Shows',
    tools: [
      { page: 'shows.html', icon: 'event', name: 'Shows', password: 'Management password', description: 'The current schedule, and a form to add a show.' },
      { page: 'shows-report.html', icon: 'chart', name: 'Shows Report', description: 'Plays per show, the days each one aired, and their playlists.' },
    ],
  },
  {
    name: 'Music',
    tools: [
      { page: 'plays.html', icon: 'equalizer', name: 'Plays', description: 'Everything logged from Zetta: totals, busiest hours, top songs, artists and albums.' },
      { page: 'new-music-weekly.html', icon: 'album', name: 'New Music (Weekly)', description: 'Upload the new-music spreadsheet to see each album’s plays, week by week.' },
      { page: 'new-music-week-picker.html', icon: 'week', name: 'New Music Week Lookup', description: 'Check every album in the CSV against one week, including misses and zero plays.' },
      { page: 'new-music.html', icon: 'history', name: 'New Music (Old)', description: 'The original new-music tracker, for the last two weeks.' },
    ],
  },
  {
    name: 'Server',
    tools: [
      { page: 'usage.html', icon: 'cloud', name: 'Server Usage', description: 'Our Vercel usage compared with the free Hobby plan limits.' },
    ],
  },
]
