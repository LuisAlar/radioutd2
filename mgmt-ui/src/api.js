// Fetches JSON from one of our /api functions. Throws on a non-OK response so the
// caller can show an error state.
export async function getJson (path) {
  const response = await fetch(`/api/${path}`)
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  return response.json()
}

export async function postJson (path, payload) {
  const response = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const message = await response.text().catch(() => '')
    throw new Error(message || `${path} returned ${response.status}`)
  }
  return response.json()
}
