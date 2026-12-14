const tones = {
  teal: 'bg-teal-100 text-teal-900',
  saffron: 'bg-saffron-100 text-saffron-900',
  neutral: 'bg-sand-200 text-teal-900',
  red: 'bg-red-100 text-red-900',
  green: 'bg-green-100 text-green-900',
}

export function Badge({ tone = 'teal', children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  )
}
