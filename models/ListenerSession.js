import mongoose from 'mongoose'

const listenerSessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true },
  clientId: { type: String, required: true },
  showId: { type: mongoose.ObjectId, default: null },
  // Central wall-clock time stored in UTC fields (same convention as PlayedSong.date)
  startedAt: { type: Date, required: true },
  lastSeenAt: { type: Date, required: true },
  endedAt: { type: Date, default: null },
  durationSec: { type: Number, default: 0 },
  source: { type: String, default: 'snow-tuner' },
  // Real UTC expiration timestamp for MongoDB TTL auto-cleanup
  expiresAt: { type: Date, required: true },
})

listenerSessionSchema.index({ sessionId: 1, showId: 1 }, { unique: true })
listenerSessionSchema.index({ showId: 1, startedAt: 1 })
listenerSessionSchema.index({ startedAt: 1 })
listenerSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export default mongoose.models.ListenerSession || mongoose.model('ListenerSession', listenerSessionSchema)
