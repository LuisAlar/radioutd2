// Fetches JSON from one of our /api functions. Throws on a non-OK response so the
// caller can show an error state.
export async function getJson (path) {
  const response = await fetch(`/api/${path}`)
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  return response.json()
}
