# BIXSO Travel OS

Plan a trip as days and stops, see suggestions that explain themselves, and record a meetup with a local host step by step. It is for travellers, small tour operators and hosts who want a plan and an agreement that both sides can read.

- **Days and stops.** Add, move, note and finish stops; each day shows progress and an indicative cost. Completed trips stop changing.
- **Suggestions with reasons.** A place is suggested only if it is within 1.5 km of the day's route. Every point it earns comes with a plain-English reason, such as "This day has no food stop yet". The rules are in code and there is no AI.
- **Plans become trips.** A reusable plan of place ids turns into a dated trip and refuses places it does not know.
- **Meetups need consent and an answer.** The traveller agrees to share only the minimum context. The host accepts, counters or declines, and the traveller can join only after an accept or counter. Each step adds a SHA-256 receipt chained to the one before, so an edited history no longer verifies.
- **No live location.** Nothing in the record stores where a person is right now.

The software is provided under the MIT license. Nothing in that license or in this repository excludes, restricts or modifies any right or remedy you have under the Australian Consumer Law, or any other law, that cannot lawfully be excluded.

## Try it

Use Node.js 22 or later. There are no dependencies to install.

```sh
npm test
npm run demo
```

The demo plans a fictional bay weekend, including the steps the record refuses.

Run your own trip from the command line. Trips are saved in `.travel-os/<id>.json` in the current folder.

```sh
node bin/travelos.js new bay --title "Bay weekend" --start 2026-12-05 --prefer eat
node bin/travelos.js stop bay add 1 "Fishing pier" --category tour --lng 144.96 --lat -37.86
node bin/travelos.js suggest bay places.json --at 2026-12-05T12:30:00
node bin/travelos.js meetup bay request --host Bao --window "Sat 10-12" --consent
node bin/travelos.js meetup bay host accept
node bin/travelos.js show bay
node bin/travelos.js help
```

## Limits of this preview

- One computer, one file per trip, with no accounts, maps, routing or booking. Host and traveller are typed, not authenticated.
- Suggestions follow the straight line between stops, not roads.
- Use fictional places and people. Do not put real addresses, contact details or travel dates of real people in this preview or in issues.

## Use it as a library

```js
import { createTrip, addStop, suggest } from './src/trip.js'
```

Every function returns a new trip and leaves the previous one unchanged.

## Help shape it

Open an [issue](https://github.com/THANH-DAO-PTY-LTD/BIXSO-Travel-OS/issues) if a rule does not match how you plan trips or host travellers. See [CONTRIBUTING](CONTRIBUTING.md) and the [security policy](SECURITY.md).

## License

[MIT](LICENSE) · Copyright (c) 2026 Thanh Dao Pty Ltd. See [docs/PROVENANCE.md](docs/PROVENANCE.md).
