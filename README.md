# KennelKit: white-label booking base for pet care businesses

One codebase for daycare, boarding and group-outing businesses. Each client gets its
own brand, wording, prices, rules and feature set from a single config file. The first
skin is **Paws & Play Pet Care** (Glenwood Springs, CO).

This is a **demo build**: data is fictional, prices are placeholders, and everything is
saved in the browser (localStorage). The rules engine is production-shaped and tested.

## Run it

```bash
npm install
npm run dev        # local dev server
npm test           # rules engine tests
SINGLE_FILE=1 npm run build   # one self-contained dist/index.html to share
```

Live demo (GitHub Pages, deployed on every push to `main`): https://behaviordoc.github.io/kennelkit/

Open with `?tenant=summit-hounds` to see the second demo skin, or switch it in
Admin → Settings → Client skin.

## Demo walkthrough (Paws & Play)

1. **Customer (Sarah Kim)**: Home shows upcoming bookings, standing weekly hikes (skip
   or pause without losing the seat) and dogs. Book → pick dogs and services → dates →
   add-ons → "Are Bella's care instructions still correct?" → review. The estimate and
   the would-be outcome update live.
   - Daycare for Bella on a weekday → confirmed instantly.
   - Bella + Moose boarding over Christmas → waitlisted (house is at 17 of 18).
   - Drop-off at 1pm on Saturday → blocked with the reason (vet appointment 12–3).
2. **Marie (admin)**: Overview (next 14 days of house and van load), Requests (approve or
   decline with a note; reasons are kept), New booking for phone/text clients (same
   engine), Clients & dogs (approval status, off-leash approval, private notes, vaccine
   verification), Availability rules, Settings (brand, feature switches, prices, capacity,
   zones).
3. **Loki (driver)**: AM/PM groups with seat and leash counters, addresses, access
   codes, safety notes, pickup-time warnings, move flexible dogs, add house dogs to
   spare seats, mark picked up / walked / returned.

## How it is organised

```
src/
  core/
    types.ts       domain model (households, pets, bookings, recurring seats, blocks)
    tenant.ts      TenantConfig type, feature MODULES registry, theming
    store.tsx      state + actions (swap load/save for an API in production)
    dates.ts       date helpers
  engine/          pure, tested business rules: no UI, no AI
    pricing.ts     itemized estimates (rates, multi-pet, puppy, holiday, extended care,
                   transport, add-ons, special client rate, cash vs electronic)
    hikes.ts       virtual van seats, leash limits, AM/PM placement, service zones
    evaluate.ts    the booking decision: confirmed | pending | waitlisted | unavailable,
                   with stored reasons
    engine.test.ts scenarios taken from the client brief
  tenants/         one file per client + registry
  seed/            fictional demo data
  views/           customer, admin, driver screens and the shared BookingWizard
```

### Add a new client

1. Copy `src/tenants/paws-and-play.ts` to `src/tenants/<client>.ts`.
2. Change `brand` (name, logo SVG or emoji, colours, font, radius), `terms` (pet/dog,
   hike/adventure, staff names), `pricing`, `ops` (capacity, seats, zones, hours,
   vaccines) and `copy`.
3. Turn features on or off in `modules`.
4. Register it in `src/tenants/index.ts`.

### Feature modules

| Module | What it switches |
| --- | --- |
| daycare, boarding, hikes | Bookable services |
| recurringHikes | Standing weekly seats with skip/pause |
| serviceZones | "Needs a second booking in the zone" rule |
| transport | Pickup/drop-off requests with weekday/town rules |
| treats | Per-day add-ons |
| autoConfirm | Off = every request goes to the review queue |
| waitlist | Full dates waitlist instead of review |
| vaccines | Per-vaccine expiry, verification, booking flags |
| internalNotes | Private staff notes |
| driverBoard | Driver's mobile view |

Dependencies are declared in `MODULES` (e.g. recurring outings require outings).

## Path to production

- Replace `store.tsx` persistence with Supabase (Postgres + auth + storage); keep the
  engine as-is and run it server-side too, so the server re-checks every booking.
- Row-level security for customer / admin / driver / contractor roles.
- Email notifications, Google Calendar sync, import from Sheets/Forms.
- Tenant config moves from files to a database table edited in Settings.
