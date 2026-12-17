import mongoose from 'mongoose'

const songSchema = new mongoose.Schema({
  title: String,
  artist: String,
  album: String,
  // External CDN album cover URL (never stored as a binary in MongoDB or Vercel)
  coverUrl: { type: String, default: null },
  coverSource: { type: String, default: null }, // 'deezer' | 'itunes' | 'coverartarchive' | 'reused' | 'none'
  coverCheckedAt: { type: Date, default: null },
})

songSchema.index({ artist: 1, album: 1 })

export default mongoose.models.Song || mongoose.model('Song', songSchema)
