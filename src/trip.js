// Travel OS: a trip is days of stops. Every function returns a new value and
// leaves its input unchanged. Nothing here stores a live location.
import { createHash, randomUUID } from 'node:crypto'

export const CATEGORIES = Object.freeze(['stay', 'eat', 'rest', 'tour', 'health', 'move'])
export const STOP_STATUSES = Object.freeze(['upcoming', 'arrived', 'done', 'skipped'])
export const HOST_RESPONSES = Object.freeze(['accept', 'counter', 'decline'])
export const TRAVELLER_DECISIONS = Object.freeze(['join', 'skip'])

export function travelError(code, message) {
  return Object.assign(new Error(message), { code })
}

const now = () => new Date().toISOString()
const isoDate = (d) => d.toISOString().slice(0, 10)

function nextDate(date) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return isoDate(d)
}

function checkDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    throw travelError('DATE_INVALID', `Use a date like 2026-12-01, not ${date}`)
  }
  return date
}

function touch(trip, patch) {
  if (trip.status === 'completed') throw travelError('TRIP_COMPLETED', 'A completed trip cannot change')
  return { ...trip, ...patch, updatedAt: now() }
}

function day(trip, dayIndex) {
  const d = trip.days[dayIndex]
  if (!d) throw travelError('DAY_NOT_FOUND', `Day ${dayIndex + 1} does not exist`)
  return d
}

function withDay(trip, dayIndex, fn) {
  day(trip, dayIndex)
  return touch(trip, { days: trip.days.map((d, i) => (i === dayIndex ? fn(d) : d)) })
}

export function createTrip({ title = '', startDate, categories = [] } = {}) {
  const start = checkDate(startDate || isoDate(new Date()))
  for (const c of categories) if (!CATEGORIES.includes(c)) throw travelError('CATEGORY_INVALID', `Unknown category ${c}`)
  const at = now()
  return {
    format: 'travel-os/trip@1',
    title: String(title).trim(),
    status: 'draft',
    isPublic: false,
    ownerName: '',
    prefs: { categories: [...categories] },
    days: [{ date: start, stops: [] }],
    createdAt: at,
    updatedAt: at,
  }
}

export function addDay(trip) {
  const last = trip.days[trip.days.length - 1]
  return touch(trip, { days: [...trip.days, { date: nextDate(last.date), stops: [] }] })
}

export function makeStop(place, { note = '', time = null, costAud = null } = {}) {
  if (!place?.name) throw travelError('PLACE_REQUIRED', 'A stop needs a place with a name')
  if (!CATEGORIES.includes(place.category)) throw travelError('CATEGORY_INVALID', `Use one of ${CATEGORIES.join(', ')}`)
  const lng = Number(place.lng), lat = Number(place.lat)
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw travelError('GEO_INVALID', 'A stop needs a valid longitude and latitude')
  }
  const cost = costAud === null || costAud === undefined || costAud === '' ? null : Number(costAud)
  if (cost !== null && (!Number.isFinite(cost) || cost < 0)) throw travelError('COST_INVALID', 'Cost is a number of zero or more')
  return {
    placeId: String(place.id || place.name),
    name: String(place.name),
    category: place.category,
    geo: { lng, lat },
    note: String(note),
    time,
    costAud: cost,
    status: 'upcoming',
    arrivedAt: null,
  }
}

export function addStop(trip, dayIndex, place, options) {
  const stop = makeStop(place, options)
  return withDay(trip, dayIndex, (d) => ({ ...d, stops: [...d.stops, stop] }))
}

export function removeStop(trip, dayIndex, stopIndex) {
  if (!day(trip, dayIndex).stops[stopIndex]) throw travelError('STOP_NOT_FOUND', 'No such stop')
  return withDay(trip, dayIndex, (d) => ({ ...d, stops: d.stops.filter((_, j) => j !== stopIndex) }))
}

export function moveStop(trip, dayIndex, from, to) {
  const stops = [...day(trip, dayIndex).stops]
  if (!stops[from] || to < 0 || to >= stops.length) throw travelError('STOP_NOT_FOUND', 'Move within the day')
  const [s] = stops.splice(from, 1)
  stops.splice(to, 0, s)
  return withDay(trip, dayIndex, (d) => ({ ...d, stops }))
}

export function setStopNote(trip, dayIndex, stopIndex, note) {
  if (!day(trip, dayIndex).stops[stopIndex]) throw travelError('STOP_NOT_FOUND', 'No such stop')
  return withDay(trip, dayIndex, (d) => ({ ...d, stops: d.stops.map((s, j) => (j === stopIndex ? { ...s, note: String(note) } : s)) }))
}

export function setStopStatus(trip, dayIndex, stopIndex, status, at = now()) {
  if (!STOP_STATUSES.includes(status)) throw travelError('STATUS_INVALID', `Use one of ${STOP_STATUSES.join(', ')}`)
  if (!day(trip, dayIndex).stops[stopIndex]) throw travelError('STOP_NOT_FOUND', 'No such stop')
  return withDay(trip, dayIndex, (d) => ({
    ...d,
    stops: d.stops.map((s, j) => (j === stopIndex ? { ...s, status, arrivedAt: status === 'arrived' ? at : s.arrivedAt } : s)),
  }))
}

export function progress(trip, dayIndex) {
  const stops = day(trip, dayIndex).stops
  const done = stops.filter((s) => s.status === 'done' || s.status === 'skipped').length
  const next = stops.findIndex((s) => s.status === 'upcoming' || s.status === 'arrived')
  return { done, total: stops.length, next: next === -1 ? null : next }
}

export function dayCost(trip, dayIndex) {
  return day(trip, dayIndex).stops.reduce((sum, s) => sum + (s.costAud || 0), 0)
}

export function publish(trip, { title = trip.title, ownerName = '' } = {}) {
  const clean = String(title || '').trim()
  if (!clean) throw travelError('TITLE_REQUIRED', 'A public trip needs a title')
  if (!trip.days.some((d) => d.stops.length)) throw travelError('STOPS_REQUIRED', 'Add at least one stop before publishing')
  return touch(trip, { title: clean, isPublic: true, ownerName: String(ownerName) })
}

export function unpublish(trip) {
  return { ...trip, isPublic: false, ownerName: '', updatedAt: now() }
}

export function completeTrip(trip) {
  return touch(trip, { status: 'completed' })
}

// A plan is a reusable template: { title, days: [{ stops: [{ placeId, note, time, costAud }] }] }
export function planToTrip(plan, places, startDate) {
  const byId = new Map(places.map((p) => [String(p.id), p]))
  let trip = createTrip({ title: plan.title, startDate })
  plan.days.forEach((d, i) => {
    if (i > 0) trip = addDay(trip)
    for (const s of d.stops) {
      const place = byId.get(String(s.placeId))
      if (!place) throw travelError('PLACE_NOT_FOUND', `Plan uses unknown place ${s.placeId}`)
      trip = addStop(trip, i, place, s)
    }
  })
  return trip
}

// ---- suggestions ---------------------------------------------------------------

const R = 6371000
const rad = (x) => (x * Math.PI) / 180

export function haversineM(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function pointToSegmentM(p, a, b) {
  const x = (q) => rad(q.lng) * Math.cos(rad((a.lat + b.lat) / 2)) * R
  const y = (q) => rad(q.lat) * R
  const [px, py, ax, ay, bx, by] = [x(p), y(p), x(a), y(a), x(b), y(b)]
  const dx = bx - ax, dy = by - ay
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

export function distanceToRouteM(point, route) {
  if (route.length === 1) return haversineM(point, route[0])
  let best = Infinity
  for (let i = 1; i < route.length; i += 1) best = Math.min(best, pointToSegmentM(point, route[i - 1], route[i]))
  return best
}

export const SUGGESTION_RULES = Object.freeze({
  weights: { corridor: 0.4, category: 0.25, timeOfDay: 0.2, gap: 0.15 },
  threshold: 0.45,
  max: 5,
  corridorMaxM: 1500,
})

const MEAL_HOURS = [[7, 9.5], [11.5, 14], [17.5, 20.5]]

// Rules only. Every point a place earns comes with a plain-English reason that
// is shown to the traveller as written.
export function suggest({ places, trip, dayIndex = 0, at = new Date(), dismissed = [] }) {
  const stops = day(trip, dayIndex).stops
  if (!stops.length || !places?.length) return []
  const { weights, threshold, max, corridorMaxM } = SUGGESTION_RULES
  const inTrip = new Set(trip.days.flatMap((d) => d.stops.map((s) => s.placeId)))
  const skip = new Set(dismissed.map(String))
  const route = stops.map((s) => s.geo)
  const prefs = trip.prefs.categories
  const hour = at.getHours() + at.getMinutes() / 60
  const mealTime = MEAL_HOURS.some(([a, b]) => hour >= a && hour <= b)
  const hasEat = stops.some((s) => s.category === 'eat')
  const needsRest = stops.length >= 4 && !stops.some((s) => s.category === 'rest')

  const out = []
  for (const p of places) {
    const id = String(p.id || p.name)
    if (inTrip.has(id) || skip.has(id) || !CATEGORIES.includes(p.category)) continue
    const off = distanceToRouteM({ lng: Number(p.lng), lat: Number(p.lat) }, route)
    if (off > corridorMaxM) continue
    let score = weights.corridor * (1 - off / corridorMaxM)
    const reasons = [`${(off / 1000).toFixed(1)} km from your route`]
    if (prefs.includes(p.category)) { score += weights.category; reasons.push(`You asked for ${p.category}`) }
    if (p.category === 'eat' && mealTime) { score += weights.timeOfDay; reasons.push('It is close to a meal time') }
    if (p.category === 'eat' && !hasEat) { score += weights.gap; reasons.push('This day has no food stop yet') }
    if (p.category === 'rest' && needsRest) { score += weights.gap; reasons.push('This day has four or more stops and no break') }
    if (score >= threshold) out.push({ place: p, score: Math.round(score * 100) / 100, reasons, source: 'rules' })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max)
}

// ---- meetups: a traveller asks a local host to share a moment -------------------

function receipt(meetup, type, actor, detail = {}) {
  const prev = meetup?.receipts?.at(-1)?.hash || 'genesis'
  const body = { id: randomUUID(), type, actor, at: now(), ...detail }
  const hash = createHash('sha256').update(prev + JSON.stringify(body)).digest('hex')
  return { ...body, prev, hash }
}

export function createMeetup({ host, startWindow, shareMinimumContext } = {}) {
  if (!host) throw travelError('HOST_REQUIRED', 'Name the host you are asking')
  if (!startWindow) throw travelError('WINDOW_REQUIRED', 'Give a start window, such as "Sat 10:00-12:00"')
  if (shareMinimumContext !== true) {
    throw travelError('CONSENT_REQUIRED', 'The traveller must agree to share only the minimum context the host needs')
  }
  const meetup = { format: 'travel-os/meetup@1', host: String(host), startWindow: String(startWindow), status: 'requested', hostResponse: null, counter: null, decision: null, receipts: [] }
  return { ...meetup, receipts: [receipt(meetup, 'MEETUP_REQUESTED', 'traveller', { startWindow: meetup.startWindow })] }
}

export function respondAsHost(meetup, response, { counter = null } = {}) {
  if (meetup.status !== 'requested') throw travelError('NOT_AWAITING_HOST', `The host already answered (${meetup.status})`)
  if (!HOST_RESPONSES.includes(response)) throw travelError('RESPONSE_INVALID', `Use ${HOST_RESPONSES.join(', ')}`)
  if (response === 'counter' && !counter) throw travelError('COUNTER_REQUIRED', 'A counter needs the new window or terms')
  const status = response === 'decline' ? 'declined' : 'offered'
  return { ...meetup, status, hostResponse: response, counter, receipts: [...meetup.receipts, receipt(meetup, 'HOST_RESPONDED', 'host', { response })] }
}

export function decideAsTraveller(meetup, decision) {
  if (!TRAVELLER_DECISIONS.includes(decision)) throw travelError('DECISION_INVALID', `Use ${TRAVELLER_DECISIONS.join(' or ')}`)
  if (meetup.status !== 'offered') throw travelError('HOST_ANSWER_REQUIRED', 'The traveller can decide only after the host accepts or counters')
  const status = decision === 'join' ? 'agreed' : 'skipped'
  return { ...meetup, status, decision, receipts: [...meetup.receipts, receipt(meetup, 'TRAVELLER_DECIDED', 'traveller', { decision })] }
}

export function completeMeetup(meetup) {
  if (meetup.status !== 'agreed') throw travelError('NOT_AGREED', 'Only an agreed meetup can be completed')
  return { ...meetup, status: 'completed', receipts: [...meetup.receipts, receipt(meetup, 'MEETUP_COMPLETED', 'traveller')] }
}

export function verifyReceipts(meetup) {
  let prev = 'genesis'
  for (const r of meetup.receipts) {
    const { prev: p, hash, ...body } = r
    if (p !== prev || createHash('sha256').update(prev + JSON.stringify(body)).digest('hex') !== hash) return false
    prev = hash
  }
  return true
}
