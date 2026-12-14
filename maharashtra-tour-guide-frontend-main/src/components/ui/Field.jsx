import { useId } from 'react'

const control =
  'block w-full rounded-lg border bg-white px-3.5 py-2.5 text-teal-950 shadow-sm placeholder:text-teal-800/40 focus:border-saffron-500 focus:outline-none focus:ring-2 focus:ring-saffron-500/40'

function Wrapper({ label, hint, error, id, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-teal-900">{label}</label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-teal-800/70">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm font-medium text-red-700">{error}</p>}
    </div>
  )
}

const describedBy = (id, hint, error) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

export function TextField({ label, hint, error, className = '', ...rest }) {
  const id = useId()
  return (
    <Wrapper {...{ label, hint, error, id }}>
      <input id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, hint, error)}
        className={`${control} ${error ? 'border-red-500' : 'border-sand-300'} ${className}`} {...rest} />
    </Wrapper>
  )
}

export function TextAreaField({ label, hint, error, className = '', rows = 4, ...rest }) {
  const id = useId()
  return (
    <Wrapper {...{ label, hint, error, id }}>
      <textarea id={id} rows={rows} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, hint, error)}
        className={`${control} ${error ? 'border-red-500' : 'border-sand-300'} ${className}`} {...rest} />
    </Wrapper>
  )
}

export function SelectField({ label, hint, error, options, placeholder, className = '', ...rest }) {
  const id = useId()
  return (
    <Wrapper {...{ label, hint, error, id }}>
      <select id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy(id, hint, error)}
        className={`${control} ${error ? 'border-red-500' : 'border-sand-300'} ${className}`} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </Wrapper>
  )
}

// `role`: errors that just happened are announced ("alert"); a notice that is simply part of the page ("note") is not.
export function Alert({ tone = 'error', role, children }) {
  const tones = { error: 'border-red-200 bg-red-50 text-red-900', success: 'border-green-200 bg-green-50 text-green-900', info: 'border-teal-200 bg-teal-50 text-teal-900' }
  return (
    <div role={role ?? (tone === 'error' ? 'alert' : 'status')} className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  )
}
