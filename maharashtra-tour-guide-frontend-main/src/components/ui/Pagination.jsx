const windowOf = (page, pages) => {
  const set = new Set([1, pages, page - 1, page, page + 1])
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const out = []
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push('…')
    out.push(n)
  })
  return out
}

export function Pagination({ page, total, limit, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit))
  if (pages <= 1) return null
  const btn = 'min-w-10 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors'
  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
      <button className={`${btn} border-sand-300 hover:bg-teal-50 disabled:opacity-40`} disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Previous
      </button>
      {windowOf(page, pages).map((n, i) =>
        n === '…' ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-teal-800/60">…</span>
        ) : (
          <button
            key={n}
            aria-label={`Page ${n}`}
            aria-current={n === page ? 'page' : undefined}
            className={`${btn} ${n === page ? 'border-teal-800 bg-teal-800 text-white' : 'border-sand-300 hover:bg-teal-50'}`}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        )
      )}
      <button className={`${btn} border-sand-300 hover:bg-teal-50 disabled:opacity-40`} disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  )
}
