export default function AdminTitle({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold text-teal-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-teal-800/80">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}
