import { STOP_TYPES } from '../../lib/format'
import { LIMITS } from '../../lib/itineraryForm'
import { Button } from '../ui/Button'
import { SelectField, TextAreaField, TextField } from '../ui/Field'
import DestinationPicker from './DestinationPicker'
import MediaUploader from './MediaUploader'

const PRICE_LABEL = { hotel: 'Price per night (₹)', food: 'Cost per person (₹)', place: 'Entry cost per person (₹)', activity: 'Cost per person (₹)', transport: 'Cost (₹)' }

// One stop of a day. `onChange` takes a function (stop) => newStop.
export default function StopEditor({ stop, path, number, dayNumber, count, errors, onChange, onRemove, onMove, onBusyChange }) {
  const set = (key) => (e) => onChange((s) => ({ ...s, [key]: e.target.value }))
  const err = (field) => errors[`${path}.${field}`]
  const where = `stop ${number} of day ${dayNumber}`

  return (
    <fieldset className="rounded-xl border border-sand-300 bg-white p-4">
      <legend className="px-2 text-sm font-bold text-teal-900">Day {dayNumber}, stop {number}</legend>
      <div className="mb-3 flex flex-wrap justify-end gap-1">
        <Button size="sm" variant="ghost" disabled={number === 1} onClick={() => onMove(-1)} aria-label={`Move ${where} up`}>↑ Up</Button>
        <Button size="sm" variant="ghost" disabled={number === count} onClick={() => onMove(1)} aria-label={`Move ${where} down`}>↓ Down</Button>
        <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove ${where}`}>Remove</Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Type" value={stop.type} onChange={(e) => onChange((s) => ({ ...s, type: e.target.value, destination: e.target.value === 'place' ? s.destination : null }))}
          options={Object.entries(STOP_TYPES).map(([value, t]) => ({ value, label: `${t.icon} ${t.label}` }))} />
        <TextField label="Name" value={stop.name} onChange={set('name')} error={err('name')} maxLength={120} placeholder={stop.type === 'hotel' ? 'e.g. Hill View Resort' : stop.type === 'food' ? 'e.g. Misal at Mahad' : 'e.g. Raigad Fort'} />
        <TextField label="Time (optional)" value={stop.time} onChange={set('time')} error={err('time')} maxLength={40} placeholder="e.g. 07:00 or Morning" />
        <TextField label={PRICE_LABEL[stop.type]} type="number" min="0" value={stop.priceEstimate} onChange={set('priceEstimate')} error={err('priceEstimate')} hint="Leave blank if unknown, 0 if free" />
      </div>
      <div className="mt-4 space-y-4">
        <TextField label="Address or area (optional)" value={stop.address} onChange={set('address')} error={err('address')} maxLength={200} />
        <TextAreaField label="Notes for travellers (optional)" rows={2} value={stop.description} onChange={set('description')} error={err('description')} maxLength={1000} />
        {stop.type === 'place' && <DestinationPicker value={stop.destination} onChange={(destination) => onChange((s) => ({ ...s, destination }))} />}
        <MediaUploader label="Photos and videos for this stop" media={stop.media} max={LIMITS.stopMedia} error={err('media')} onBusyChange={onBusyChange}
          onChange={(fn) => onChange((s) => ({ ...s, media: fn(s.media) }))} />
      </div>
    </fieldset>
  )
}
