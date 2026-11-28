#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import * as t from '../src/trip.js'
import { fileStore, run } from './cli-kit.js'

const HELP = `Travel OS: plan a trip as days and stops, and record a meetup with a local host

Usage
  travelos new <id> [--title T] [--start YYYY-MM-DD] [--prefer eat,rest]
  travelos day <id> add
  travelos stop <id> add <day> <name> --category ${t.CATEGORIES.join('|')} --lng N --lat N [--note T] [--cost N]
  travelos stop <id> status <day> <stop> ${t.STOP_STATUSES.join('|')}
  travelos stop <id> move <day> <from> <to>
  travelos suggest <id> <places.json> [--day N] [--at ISO-TIME]
  travelos publish <id> [--title T] [--owner NAME]
  travelos meetup <id> request --host NAME --window TEXT --consent
  travelos meetup <id> host ${t.HOST_RESPONSES.join('|')} [--counter TEXT]
  travelos meetup <id> traveller ${t.TRAVELLER_DECISIONS.join('|')}
  travelos meetup <id> complete
  travelos show <id>

Days and stops are numbered from 1. Trips are saved in .travel-os/<id>.json (or TRAVELOS_HOME).
Travel OS never stores a live location. Use fictional places and people.`

const store = fileStore('TRAVELOS_HOME', '.travel-os')
const n = (v) => Number(v) - 1

function show(rec) {
  const { trip, meetup } = rec
  const lines = [`${trip.title || '(untitled)'} · ${trip.status}${trip.isPublic ? ' · public' : ''}`]
  trip.days.forEach((d, i) => {
    const p = t.progress(trip, i)
    lines.push(`Day ${i + 1} ${d.date} · ${p.done}/${p.total} done · A$${t.dayCost(trip, i)}`)
    d.stops.forEach((s, j) => lines.push(`  ${j + 1}. ${s.name} [${s.category}] ${s.status}${s.note ? ` · ${s.note}` : ''}`))
  })
  if (meetup) lines.push(`Meetup with ${meetup.host}: ${meetup.status} · ${meetup.receipts.length} receipts · chain ${t.verifyReceipts(meetup) ? 'ok' : 'BROKEN'}`)
  return lines.join('\n')
}

run((a) => {
  const [cmd, id, sub, ...rest] = a._
  if (!cmd || cmd === 'help') return HELP
  if (cmd === 'new') {
    if (store.exists(id)) throw new Error(`Trip ${id} already exists`)
    const prefer = typeof a.prefer === 'string' ? a.prefer.split(',') : []
    store.save(id, { trip: t.createTrip({ title: a.title || '', startDate: a.start, categories: prefer }), meetup: null })
    return `Created trip ${id}`
  }
  const rec = store.load(id, `Run travelos new ${id}`)
  const save = (msg) => { store.save(id, rec); return msg }
  switch (cmd) {
    case 'day':
      rec.trip = t.addDay(rec.trip)
      return save(`Added day ${rec.trip.days.length}`)
    case 'stop':
      if (sub === 'add') {
        const [dayNo, name] = rest
        rec.trip = t.addStop(rec.trip, n(dayNo), { name, category: a.category, lng: a.lng, lat: a.lat }, { note: a.note || '', costAud: a.cost ?? null })
        return save(`Added ${name} to day ${dayNo}`)
      }
      if (sub === 'status') { rec.trip = t.setStopStatus(rec.trip, n(rest[0]), n(rest[1]), rest[2]); return save('Updated') }
      if (sub === 'move') { rec.trip = t.moveStop(rec.trip, n(rest[0]), n(rest[1]), n(rest[2])); return save('Moved') }
      break
    case 'suggest': {
      const places = JSON.parse(readFileSync(sub, 'utf8'))
      const list = t.suggest({ places, trip: rec.trip, dayIndex: a.day ? n(a.day) : 0, at: a.at ? new Date(a.at) : new Date() })
      return list.length ? list.map((s) => `${s.place.name} (${s.score}): ${s.reasons.join('; ')}`).join('\n') : 'No suggestions near this day'
    }
    case 'publish':
      rec.trip = t.publish(rec.trip, { title: a.title ?? rec.trip.title, ownerName: a.owner || '' })
      return save(`Published ${rec.trip.title}`)
    case 'meetup':
      if (sub === 'request') rec.meetup = t.createMeetup({ host: a.host, startWindow: a.window, shareMinimumContext: a.consent === true })
      else if (sub === 'host') rec.meetup = t.respondAsHost(need(rec), rest[0], { counter: a.counter || null })
      else if (sub === 'traveller') rec.meetup = t.decideAsTraveller(need(rec), rest[0])
      else if (sub === 'complete') rec.meetup = t.completeMeetup(need(rec))
      else break
      return save(`Meetup ${rec.meetup.status}`)
    case 'show':
      return show(rec)
  }
  throw new Error(`Unknown command ${cmd}${sub ? ` ${sub}` : ''}. Run travelos help`)
})

function need(rec) {
  if (!rec.meetup) throw new Error('No meetup yet. Run travelos meetup <id> request')
  return rec.meetup
}
