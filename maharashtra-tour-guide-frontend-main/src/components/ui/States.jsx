import { ButtonLink, Button } from './Button'

function Action({ action }) {
  if (!action) return null
  return action.to ? (
    <ButtonLink to={action.to} variant="outline">{action.label}</ButtonLink>
  ) : (
    <Button variant="outline" onClick={action.onClick}>{action.label}</Button>
  )
}

export function EmptyState({ icon = '🧭', title, message, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-sand-300 bg-white/60 px-6 py-14 text-center">
      <div className="text-4xl" aria-hidden="true">{icon}</div>
      <h3 className="mt-3 text-xl font-bold text-teal-900">{title}</h3>
      {message && <p className="mx-auto mt-1 max-w-md text-teal-800/80">{message}</p>}
      <div className="mt-5 flex justify-center"><Action action={action} /></div>
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry, action }) {
  return (
    <div role="alert" className="mx-auto my-10 max-w-lg rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center">
      <div className="text-4xl" aria-hidden="true">⚠️</div>
      <h3 className="mt-3 text-xl font-bold text-red-900">{title}</h3>
      {message && <p className="mt-1 text-red-900/80">{message}</p>}
      <div className="mt-5 flex justify-center gap-3">
        {onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
        <Action action={action} />
      </div>
    </div>
  )
}

export function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-sand-200 ${className}`} />
}

export function CardGridSkeleton({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-sand-200 bg-white">
          <Skeleton className="h-40 rounded-none" />
          <div className="space-y-3 p-5">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

// One component for the usual "loading / error / empty / content" decision
export function DataView({ loading, error, onRetry, isEmpty, empty, skeleton, children }) {
  if (loading) return skeleton ?? <CardGridSkeleton />
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (isEmpty) return empty
  return children
}
