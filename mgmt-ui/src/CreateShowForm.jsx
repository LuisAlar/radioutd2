import { useState } from 'react'
import { postJson } from './api'
import { DAY_NAMES, formatHour } from './dates'
import GuideBox from './GuideBox'
import Icon from './Icon'

const START_HOURS = Array.from({ length: 24 }, (_, i) => i)
const END_HOURS = Array.from({ length: 24 }, (_, i) => i + 1)

const INITIAL_FORM = {
  title: '',
  host: '',
  description: '',
  iconUrl: '',
  bgHorizontalUrl: '',
  bgVerticalUrl: '',
  colorLight: '#d16c65',
  colorDark: '#262222',
  day: 1,
  startHour: 12,
  endHour: 13,
}

function isHexColor (value) {
  return /^#[0-9a-fA-F]{6}$/.test(value)
}

export default function CreateShowForm () {
  const [form, setForm] = useState(INITIAL_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [createdShow, setCreatedShow] = useState(null)

  function updateField (field, value) {
    setForm(prev => ({ ...prev, [field]: value }))
    if (error) setError(null)
  }

  async function handleSubmit (event) {
    event.preventDefault()
    setError(null)
    setCreatedShow(null)

    const day = Number(form.day)
    const startHour = Number(form.startHour)
    const endHour = Number(form.endHour)

    if (endHour <= startHour) {
      setError('End hour must be after start hour (use 12am / 24 for midnight).')
      return
    }

    setSubmitting(true)
    try {
      const created = await postJson('create-show', {
        ...form,
        day,
        startHour,
        endHour,
      })
      setCreatedShow(created)
      setForm(INITIAL_FORM)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Could not create show.')
    } finally {
      setSubmitting(false)
    }
  }

  const previewBg = form.bgHorizontalUrl || form.bgVerticalUrl
  const previewAccent = form.colorLight || '#ff3333'
  const schedulePreview = `${DAY_NAMES[Number(form.day)]}s ${formatHour(Number(form.startHour))}–${formatHour(Number(form.endHour))}`

  return (
    <div className='view'>
      <div className='hub-subbar'>
        <a className='back-link' href='#/shows'>
          <Icon name='back' />
          <span>All Shows</span>
        </a>
        <GuideBox
          title='How to create a show'
          steps={[
            'Fill in the show title, host name, description, and fixed semester day/hours (use 12am / 24 if a show ends at midnight).',
            'Paste optional image URLs and choose light/dark show colors—the card on the right updates live.',
            'Submit to save the show directly to the station database and open its DJ Show Hub.',
          ]}
        />
      </div>

      <div className='view-head'>
        <div>
          <div className='label'>Shows</div>
          <h2 className='view-title'>Create a Show</h2>
        </div>
      </div>

      {createdShow && (
        <div className='status-banner ok'>
          <span>
            Created <strong>{createdShow.title}</strong> ({DAY_NAMES[createdShow.day]}s {formatHour(createdShow.startHour)}–{formatHour(createdShow.endHour)}).
          </span>
          <a className='btn-pill primary' href={`#/shows/${createdShow._id}`}>
            <span>Open Show Hub</span>
            <Icon name='chevronRight' />
          </a>
        </div>
      )}

      {error && <p className='status-msg error'>{error}</p>}

      <div className='create-layout'>
        <form className='show-form' onSubmit={handleSubmit}>
          <div className='form-group'>
            <label htmlFor='show-title'>Title *</label>
            <input
              id='show-title'
              type='text'
              required
              value={form.title}
              onChange={e => updateField('title', e.target.value)}
              placeholder='e.g. Midnight Vinyl'
            />
          </div>

          <div className='form-group'>
            <label htmlFor='show-host'>Host *</label>
            <input
              id='show-host'
              type='text'
              required
              value={form.host}
              onChange={e => updateField('host', e.target.value)}
              placeholder='e.g. DJ Name'
            />
          </div>

          <div className='form-group'>
            <label htmlFor='show-description'>Description *</label>
            <textarea
              id='show-description'
              rows={4}
              required
              value={form.description}
              onChange={e => updateField('description', e.target.value)}
              placeholder='What kind of music or talk does this show play?'
            />
          </div>

          <div className='form-row three'>
            <div className='form-group'>
              <label htmlFor='show-day'>Day *</label>
              <select
                id='show-day'
                value={form.day}
                onChange={e => updateField('day', Number(e.target.value))}
              >
                {DAY_NAMES.map((name, index) => (
                  <option key={name} value={index}>{name}</option>
                ))}
              </select>
            </div>

            <div className='form-group'>
              <label htmlFor='show-start'>Start Hour *</label>
              <select
                id='show-start'
                value={form.startHour}
                onChange={e => updateField('startHour', Number(e.target.value))}
              >
                {START_HOURS.map(hour => (
                  <option key={hour} value={hour}>{formatHour(hour)}</option>
                ))}
              </select>
            </div>

            <div className='form-group'>
              <label htmlFor='show-end'>End Hour *</label>
              <select
                id='show-end'
                value={form.endHour}
                onChange={e => updateField('endHour', Number(e.target.value))}
              >
                {END_HOURS.map(hour => (
                  <option key={hour} value={hour}>{formatHour(hour)}{hour === 24 ? ' (midnight)' : ''}</option>
                ))}
              </select>
            </div>
          </div>

          <div className='form-group'>
            <label htmlFor='show-icon'>Icon URL</label>
            <input
              id='show-icon'
              type='url'
              value={form.iconUrl}
              onChange={e => updateField('iconUrl', e.target.value)}
              placeholder='https://…'
            />
          </div>

          <div className='form-row two'>
            <div className='form-group'>
              <label htmlFor='show-bg-h'>Horizontal Background URL</label>
              <input
                id='show-bg-h'
                type='url'
                value={form.bgHorizontalUrl}
                onChange={e => updateField('bgHorizontalUrl', e.target.value)}
                placeholder='https://…'
              />
            </div>

            <div className='form-group'>
              <label htmlFor='show-bg-v'>Vertical Background URL</label>
              <input
                id='show-bg-v'
                type='url'
                value={form.bgVerticalUrl}
                onChange={e => updateField('bgVerticalUrl', e.target.value)}
                placeholder='https://…'
              />
            </div>
          </div>

          <div className='form-row two'>
            <div className='form-group'>
              <label htmlFor='show-color-light'>Light Color</label>
              <div className='color-input-row'>
                <input
                  type='color'
                  aria-label='Pick light color'
                  value={isHexColor(form.colorLight) ? form.colorLight : '#d16c65'}
                  onChange={e => updateField('colorLight', e.target.value)}
                />
                <input
                  id='show-color-light'
                  type='text'
                  value={form.colorLight}
                  onChange={e => updateField('colorLight', e.target.value)}
                  placeholder='#d16c65'
                />
              </div>
            </div>

            <div className='form-group'>
              <label htmlFor='show-color-dark'>Dark Color</label>
              <div className='color-input-row'>
                <input
                  type='color'
                  aria-label='Pick dark color'
                  value={isHexColor(form.colorDark) ? form.colorDark : '#262222'}
                  onChange={e => updateField('colorDark', e.target.value)}
                />
                <input
                  id='show-color-dark'
                  type='text'
                  value={form.colorDark}
                  onChange={e => updateField('colorDark', e.target.value)}
                  placeholder='#262222'
                />
              </div>
            </div>
          </div>

          <div className='form-actions'>
            <button type='submit' className='btn-pill primary' disabled={submitting}>
              <Icon name='add' />
              <span>{submitting ? 'Creating…' : 'Create Show'}</span>
            </button>
          </div>
        </form>

        <aside className='preview-column' aria-label='Live show card preview'>
          <div className='label'>Live Preview</div>
          <div
            className={previewBg ? 'on-air has-bg preview-card' : 'on-air preview-card'}
            style={{ '--show-light': previewAccent }}
          >
            {previewBg && (
              <div className='on-air-bg' style={{ backgroundImage: `url("${previewBg}")` }} aria-hidden='true' />
            )}
            <span className='pill'>{schedulePreview}</span>
            <div className='on-air-show'>
              {form.iconUrl ? (
                <img className='on-air-icon' src={form.iconUrl} alt='' />
              ) : (
                <div className='preview-icon-fallback'><Icon name='radio' /></div>
              )}
              <div className='on-air-text'>
                <h3 className='on-air-name'>{form.title.trim() || 'Show Title'}</h3>
                <div className='on-air-meta'>{form.host.trim() || 'Host Name'}</div>
              </div>
            </div>
            {form.description.trim() && (
              <p className='preview-desc'>{form.description.trim()}</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
