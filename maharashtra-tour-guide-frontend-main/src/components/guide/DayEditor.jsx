import { STOP_TYPES } from '../../lib/format'
import { LIMITS, newStop, move, removeAt, replaceAt } from '../../lib/itineraryForm'
import { Button } from '../ui/Button'
import { TextAreaField, TextField } from '../ui/Field'
import StopEditor from './StopEditor'

// One day of the plan. `onChange` takes a function (day) => newDay.
export default function DayEditor({ day, index, total, errors, onChange, onRemove, onMove, setBusy }) {
  const path = `days[${index}]`
  const number = index + 1
  const full = day.stops.length >= LIMITS.stopsPerDay

  return (
    <section aria-label={`Day ${number}`} className="rounded-2xl border-2 border-saffron-200 bg-sand-50 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-bold text-teal-900">Day {number}</h3>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move day ${number} up`}>↑ Up</Button>
          <Button size="sm" variant="ghost" disabled={index === total - 1} onClick={() => onMove(1)} aria-label={`Move day ${number} down`}>↓ Down</Button>
          <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove day ${number}`}>Remove day</Button>
        </div>
      </div>

      <div className="mt-3 space-y-4">
        <TextField label="Day title (optional)" value={day.title} onChange={(e) => onChange((d) => ({ ...d, title: e.target.value }))} error={errors[`${path}.title`]} maxLength={120} placeholder="e.g. Raigad and the Konkan coast" />
        <TextAreaField label="Notes for the day (optional)" rows={2} value={day.notes} onChange={(e) => onChange((d) => ({ ...d, notes: e.target.value }))} error={errors[`${path}.notes`]} maxLength={1000} />
      </div>

      <div className="mt-5 space-y-4">
        {day.stops.length === 0 && <p className="rounded-lg bg-white px-4 py-3 text-sm text-teal-800/80">No stops yet. Add the places to visit, where to eat and where to stay.</p>}
        {day.stops.map((stop, si) => (
          <StopEditor key={stop.uid} stop={stop} path={`${path}.stops[${si}]`} number={si + 1} dayNumber={number} count={day.stops.length} errors={errors}
            onChange={(fn) => onChange((d) => ({ ...d, stops: replaceAt(d.stops, si, fn(d.stops[si])) }))}
            onRemove={() => onChange((d) => ({ ...d, stops: removeAt(d.stops, si) }))}
            onMove={(dir) => onChange((d) => ({ ...d, stops: move(d.stops, si, si + dir) }))}
            onBusyChange={(busy) => setBusy(stop.uid, busy)} />
        ))}
        {errors[`${path}.stops`] && <p role="alert" className="text-sm font-medium text-red-700">{errors[`${path}.stops`]}</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={`Add a stop to day ${number}`}>
        <span className="text-sm font-semibold text-teal-900">Add:</span>
        {Object.entries(STOP_TYPES).map(([type, t]) => (
          <Button key={type} size="sm" variant="outline" disabled={full} onClick={() => onChange((d) => ({ ...d, stops: [...d.stops, newStop(type)] }))} aria-label={`Add ${t.label.toLowerCase()} stop to day ${number}`}>
            <span aria-hidden="true">{t.icon}</span> {t.label}
          </Button>
        ))}
        {full && <span className="text-xs text-teal-800/70">A day can have up to {LIMITS.stopsPerDay} stops.</span>}
      </div>
    </section>
  )
}
