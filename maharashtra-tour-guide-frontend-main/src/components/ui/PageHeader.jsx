export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="bg-gradient-to-br from-teal-900 to-teal-700 text-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-teal-100">{subtitle}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </div>
  )
}

export function Container({ children, className = '' }) {
  return <div className={`mx-auto max-w-6xl px-4 py-10 ${className}`}>{children}</div>
}
