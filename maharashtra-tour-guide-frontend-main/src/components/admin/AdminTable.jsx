// A table that scrolls sideways on small screens instead of breaking the page.
export function AdminTable({ caption, children }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-sand-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-sand-200 text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  )
}

export const Th = ({ children, className = '' }) => (
  <th scope="col" className={`whitespace-nowrap px-4 py-3 text-xs font-bold uppercase tracking-wide text-teal-800/80 ${className}`}>{children}</th>
)
export const Td = ({ children, className = '' }) => <td className={`px-4 py-3 align-top text-teal-900 ${className}`}>{children}</td>
