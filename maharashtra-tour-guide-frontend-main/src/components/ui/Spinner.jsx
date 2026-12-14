export function Spinner({ label = 'Loading', small = false, className = '' }) {
  const spinner = (
    <span
      aria-hidden="true"
      className={`inline-block animate-spin rounded-full border-current border-t-transparent ${small ? 'h-4 w-4 border-2' : 'h-8 w-8 border-4 text-saffron-500'}`}
    />
  )
  if (small) return spinner
  return (
    <div role="status" className={`flex flex-col items-center justify-center gap-3 text-teal-800 ${className}`}>
      {spinner}
      <span className="text-sm">{label}…</span>
    </div>
  )
}
