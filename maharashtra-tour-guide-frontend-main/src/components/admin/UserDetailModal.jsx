import { api } from '../../lib/api'
import { useApi } from '../../lib/useApi'
import { formatDate, formatINR } from '../../lib/format'
import { Badge } from '../ui/Badge'
import { Modal } from '../ui/Modal'
import { Spinner } from '../ui/Spinner'
import { ErrorState } from '../ui/States'

const ACTIVITY = [
  ['bookingsAsTourist', 'Bookings made'], ['bookingsAsGuide', 'Booking requests received'],
  ['reviewsWritten', 'Reviews written'], ['reviewsReceived', 'Reviews received'], ['favorites', 'Favourite destinations'],
]

export default function UserDetailModal({ userId, onClose }) {
  const { data, loading, error, reload } = useApi(['admin-user', userId], (s) => api.admin.users.get(userId, s))
  const u = data?.user
  return (
    <Modal title={u ? u.name : 'User details'} onClose={onClose}>
      {loading && <Spinner label="Loading user" className="py-8" />}
      {error && <ErrorState message={error} onRetry={reload} />}
      {u && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="saffron" className="capitalize">{u.role}</Badge>
            <Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Deactivated'}</Badge>
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold text-teal-800/70">Email</dt><dd className="break-all text-teal-900">{u.email}</dd></div>
            <div><dt className="font-semibold text-teal-800/70">Joined</dt><dd className="text-teal-900">{formatDate(u.createdAt)}</dd></div>
            {u.role === 'guide' && (
              <>
                <div><dt className="font-semibold text-teal-800/70">Area</dt><dd className="text-teal-900">{u.location || '-'}</dd></div>
                <div><dt className="font-semibold text-teal-800/70">Speciality</dt><dd className="text-teal-900">{u.speciality || '-'}</dd></div>
                <div><dt className="font-semibold text-teal-800/70">Experience</dt><dd className="text-teal-900">{u.experience} years</dd></div>
                <div><dt className="font-semibold text-teal-800/70">Rate</dt><dd className="text-teal-900">{u.pricePerDay ? `${formatINR(u.pricePerDay)} / day` : 'Not set'}</dd></div>
                <div><dt className="font-semibold text-teal-800/70">Rating</dt><dd className="text-teal-900">{u.ratingCount ? `${u.ratingAverage.toFixed(1)} from ${u.ratingCount} reviews` : 'No reviews yet'}</dd></div>
                <div><dt className="font-semibold text-teal-800/70">Languages</dt><dd className="text-teal-900">{u.languages?.join(', ') || '-'}</dd></div>
              </>
            )}
          </dl>
          <div>
            <h3 className="text-base font-bold text-teal-900">Activity</h3>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {ACTIVITY.filter(([key]) => (u.role === 'guide' ? key !== 'bookingsAsTourist' : u.role === 'tourist' ? !['bookingsAsGuide', 'reviewsReceived'].includes(key) : false)).map(([key, label]) => (
                <li key={key} className="flex items-center justify-between rounded-lg bg-sand-100 px-3 py-2 text-sm"><span>{label}</span><span className="font-bold text-teal-900">{data.activity[key]}</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Modal>
  )
}
