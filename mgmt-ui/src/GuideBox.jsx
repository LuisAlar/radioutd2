import { useState } from 'react'
import Icon from './Icon'

export default function GuideBox ({ title = 'How to use this page', steps = [] }) {
  const [open, setOpen] = useState(false)

  return (
    <div className='guide-wrap'>
      <button
        type='button'
        className='guide-toggle'
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
      >
        <Icon name='help' />
        <span>{title}</span>
      </button>
      {open && (
        <div className='guide-body'>
          <ol className='guide-list'>
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
