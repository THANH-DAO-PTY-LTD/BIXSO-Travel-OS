// A fictional weekend: plan two days, get a rules-based suggestion, and ask a local host to meet.
import * as t from '../src/trip.js'

const places = [
  { id: 'pier', name: 'Fishing pier', category: 'tour', lng: 144.96, lat: -37.86 },
  { id: 'market', name: 'Night market', category: 'tour', lng: 144.97, lat: -37.85 },
  { id: 'cafe', name: 'Corner café', category: 'eat', lng: 144.965, lat: -37.855 },
  { id: 'garden', name: 'Rose garden', category: 'rest', lng: 144.98, lat: -37.84 },
]
const say = (s) => console.log(s)
const refused = (fn) => { try { fn(); say('  (unexpectedly allowed)') } catch (e) { say(`  refused: ${e.code}`) } }

let trip = t.createTrip({ title: 'Bay weekend', startDate: '2026-12-05', categories: ['eat'] })
trip = t.addStop(trip, 0, places[0])
trip = t.addStop(trip, 0, places[1], { costAud: 25 })
trip = t.addDay(trip)
trip = t.addStop(trip, 1, places[3])
say(`${trip.title}: ${trip.days.length} days, ${trip.days[0].stops.length} stops on day 1`)

say('Suggestions for day 1 at 12:30:')
for (const s of t.suggest({ places, trip, at: new Date(2026, 11, 5, 12, 30) })) say(`  ${s.place.name} (${s.score}): ${s.reasons.join('; ')}`)

say('Publishing without a title:')
refused(() => t.publish({ ...trip, title: '' }))
trip = t.publish(trip, { ownerName: 'Linh' })
say(`Published "${trip.title}"`)

say('Asking a host without agreeing to share only the minimum context:')
refused(() => t.createMeetup({ host: 'Bao', startWindow: 'Sat 10:00-12:00' }))
let meetup = t.createMeetup({ host: 'Bao', startWindow: 'Sat 10:00-12:00', shareMinimumContext: true })
say('Joining before the host has answered:')
refused(() => t.decideAsTraveller(meetup, 'join'))
meetup = t.respondAsHost(meetup, 'counter', { counter: 'Sat 14:00-16:00' })
meetup = t.decideAsTraveller(meetup, 'join')
meetup = t.completeMeetup(meetup)
say(`Meetup ${meetup.status} with ${meetup.receipts.length} receipts; chain intact: ${t.verifyReceipts(meetup)}`)
