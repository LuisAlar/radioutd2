// Builds direct Spotify and Apple Music search URLs from a song's title and artist
// without requiring any external API calls or credentials.
export function buildMusicLinks (song) {
  if (!song) return { spotify: null, appleMusic: null }

  const query = [song.title, song.artist]
    .map(part => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ')
    // Spotify search URLs place the query in a path segment, where encoded slashes can break routing
    .replace(/\//g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!query) return { spotify: null, appleMusic: null }

  const encoded = encodeURIComponent(query)
  return {
    spotify: `https://open.spotify.com/search/${encoded}/tracks`,
    appleMusic: `https://music.apple.com/us/search?term=${encoded}`,
  }
}

export function attachMusicLinks (songs) {
  if (!Array.isArray(songs)) return []
  return songs.map(song => ({
    ...song,
    links: buildMusicLinks(song),
  }))
}
