import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as t from '../src/trip.js'

const pier = { id: 'pier', name: 'Fishing pier', category: 'tour', lng: 144.96, lat: -37.86 }
const market = { id: 'market', name: 'Night market', category: 'tour', lng: 144.97, lat: -37.85 }
const cafe = { id: 'cafe', name: 'Corner café', category: 'eat', lng: 144.965, lat: -37.855 }
const farCafe = { id: 'far', name: 'Hill café', category: 'eat', lng: 145.3, lat: -37.6 }

const code = (c) => (e) => e.code === c

test('days and stops change without touching the original trip', () => {
  const a = t.createTrip({ title: 'Bay weekend', startDate: '2026-12-05' })
  const b = t.addStop(t.addDay(a), 1, pier)
  assert.equal(a.days.length, 1)
  assert.equal(b.days[1].date, '2026-12-06')
  assert.equal(b.days[1].stops[0].name, 'Fishing pier')
  assert.throws(() => t.addStop(a, 3, pier), code('DAY_NOT_FOUND'))
  assert.throws(() => t.addStop(a, 0, { ...pier, lat: 120 }), code('GEO_INVALID'))
  assert.throws(() => t.createTrip({ startDate: '5/12/2026' }), code('DATE_INVALID'))
  assert.throws(() => t.addStop(a, 0, pier, { costAud: -5 }), code('COST_INVALID'))
  assert.throws(() => t.addStop(a, 0, pier, { costAud: 'abc' }), code('COST_INVALID'))
  assert.equal(t.addStop(a, 0, pier, { costAud: '' }).days[0].stops[0].costAud, null)
  assert.equal(t.addStop(a, 0, pier, { costAud: '12.5' }).days[0].stops[0].costAud, 12.5)
})

test('stops move, finish and report progress', () => {
  let trip = t.createTrip({ startDate: '2026-12-05' })
  trip = t.addStop(trip, 0, pier, { costAud: 0 })
  trip = t.addStop(trip, 0, market, { costAud: 25 })
  trip = t.moveStop(trip, 0, 1, 0)
  assert.equal(trip.days[0].stops[0].name, 'Night market')
  trip = t.setStopStatus(trip, 0, 0, 'done')
  assert.deepEqual(t.progress(trip, 0), { done: 1, total: 2, next: 1 })
  assert.equal(t.dayCost(trip, 0), 25)
  const done = t.completeTrip(trip)
  assert.throws(() => t.addStop(done, 0, cafe), code('TRIP_COMPLETED'))
})

test('a public trip needs a title and a stop', () => {
  const empty = t.createTrip({ startDate: '2026-12-05' })
  assert.throws(() => t.publish(empty, { title: '  ' }), code('TITLE_REQUIRED'))
  assert.throws(() => t.publish(empty, { title: 'Walk' }), code('STOPS_REQUIRED'))
  const pub = t.publish(t.addStop(empty, 0, pier), { title: ' Bay walk ', ownerName: 'Linh' })
  assert.equal(pub.title, 'Bay walk')
  assert.equal(t.unpublish(pub).ownerName, '')
})

test('plans become trips and refuse unknown places', () => {
  const plan = { title: 'Two days', days: [{ stops: [{ placeId: 'pier' }] }, { stops: [{ placeId: 'market', costAud: 10 }] }] }
  const trip = t.planToTrip(plan, [pier, market], '2026-12-05')
  assert.equal(trip.days.length, 2)
  assert.equal(t.dayCost(trip, 1), 10)
  assert.throws(() => t.planToTrip({ title: 'x', days: [{ stops: [{ placeId: 'nope' }] }] }, [pier]), code('PLACE_NOT_FOUND'))
})

test('suggestions stay near the route and explain every point', () => {
  let trip = t.createTrip({ startDate: '2026-12-05', categories: ['eat'] })
  trip = t.addStop(trip, 0, pier)
  trip = t.addStop(trip, 0, market)
  const at = new Date(2026, 11, 5, 12, 30)
  const list = t.suggest({ places: [pier, cafe, farCafe], trip, at })
  assert.equal(list.length, 1)
  assert.equal(list[0].place.id, 'cafe')
  assert.ok(list[0].reasons.includes('You asked for eat'))
  assert.ok(list[0].reasons.includes('This day has no food stop yet'))
  assert.equal(t.suggest({ places: [cafe], trip, at, dismissed: ['cafe'] }).length, 0)
})

test('a meetup needs consent, a host answer before joining, and keeps a receipt chain', () => {
  assert.throws(() => t.createMeetup({ host: 'Bao', startWindow: 'Sat 10-12' }), code('CONSENT_REQUIRED'))
  let m = t.createMeetup({ host: 'Bao', startWindow: 'Sat 10-12', shareMinimumContext: true })
  assert.throws(() => t.decideAsTraveller(m, 'join'), code('HOST_ANSWER_REQUIRED'))
  assert.throws(() => t.respondAsHost(m, 'counter'), code('COUNTER_REQUIRED'))
  m = t.respondAsHost(m, 'counter', { counter: 'Sat 14-16' })
  m = t.decideAsTraveller(m, 'join')
  m = t.completeMeetup(m)
  assert.equal(m.receipts.length, 4)
  assert.ok(t.verifyReceipts(m))
  const forged = { ...m, receipts: m.receipts.map((r, i) => (i === 1 ? { ...r, response: 'accept' } : r)) }
  assert.equal(t.verifyReceipts(forged), false)
  const declined = t.respondAsHost(t.createMeetup({ host: 'Bao', startWindow: 'x', shareMinimumContext: true }), 'decline')
  assert.throws(() => t.decideAsTraveller(declined, 'join'), code('HOST_ANSWER_REQUIRED'))
})

test('CLI plans a day, suggests a stop and records a meetup', () => {
  const dir = mkdtempSync(join(tmpdir(), 'travel-os-'))
  const env = { ...process.env, TRAVELOS_HOME: dir }
  const bin = fileURLToPath(new URL('../bin/travelos.js', import.meta.url))
  const cli = (...args) => execFileSync(process.execPath, [bin, ...args], { env, encoding: 'utf8' })
  const places = join(dir, 'places.json')
  writeFileSync(places, JSON.stringify([cafe, farCafe]))
  cli('new', 'bay', '--title', 'Bay weekend', '--start', '2026-12-05', '--prefer', 'eat')
  cli('stop', 'bay', 'add', '1', 'Fishing pier', '--category', 'tour', '--lng', '144.96', '--lat', '-37.86')
  cli('stop', 'bay', 'add', '1', 'Night market', '--category', 'tour', '--lng', '144.97', '--lat', '-37.85', '--cost', '25')
  assert.match(cli('suggest', 'bay', places, '--at', '2026-12-05T12:30:00'), /Corner café/)
  cli('stop', 'bay', 'status', '1', '1', 'done')
  assert.throws(() => cli('meetup', 'bay', 'request', '--host', 'Bao', '--window', 'Sat'), (e) => /CONSENT_REQUIRED/.test(e.stderr))
  cli('meetup', 'bay', 'request', '--host', 'Bao', '--window', 'Sat 10-12', '--consent')
  assert.throws(() => cli('meetup', 'bay', 'traveller', 'join'), (e) => /HOST_ANSWER_REQUIRED/.test(e.stderr))
  cli('meetup', 'bay', 'host', 'accept')
  cli('meetup', 'bay', 'traveller', 'join')
  const out = cli('show', 'bay')
  assert.match(out, /1\/2 done · A\$25/)
  assert.match(out, /Meetup with Bao: agreed · 3 receipts · chain ok/)
  assert.throws(() => cli('show', '../x'), (e) => /Record ids/.test(e.stderr))
})
