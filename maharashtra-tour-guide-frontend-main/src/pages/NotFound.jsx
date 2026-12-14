import { usePageTitle } from '../lib/usePageTitle'
import { EmptyState } from '../components/ui/States'

export default function NotFound({ title = 'Page not found', message = "We couldn't find what you were looking for.", back = { label: 'Go to the home page', to: '/' } }) {
  usePageTitle(title)
  return (
    <div className="mx-auto max-w-2xl px-4 py-20">
      <EmptyState icon="🧭" title={title} message={message} action={back} />
    </div>
  )
}
