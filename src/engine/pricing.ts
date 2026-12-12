// Itemized estimates. Pure functions: same inputs, same estimate. No payments are taken.

import { addDays, ageMonths, range } from '../core/dates';
import type { TenantConfig, ServiceRate } from '../core/tenant';
import { isOn } from '../core/tenant';
import type { Booking, Household, ISODate, Pet } from '../core/types';
import { isLeashed } from './hikes';

export interface PriceLine {
  label: string;
  qty: number;
  unit: number;
  amount: number;
}

export interface Estimate {
  lines: PriceLine[];
  subtotal: number;
  cashTotal: number;
  electronicTotal: number;
}

const round = (n: number) => Math.round(n * 100) / 100;
const rateFor = (r: ServiceRate, h: Household) => (h.isReturning ? r.returning : r.newClient);

/** Nights of a boarding stay (each night is keyed by the date it starts). */
export function boardingNights(b: Booking['boarding']): ISODate[] {
  if (!b || b.checkOut <= b.checkIn) return [];
  return range(b.checkIn, addDays(b.checkOut, -1));
}

/** Holiday surcharge applies to the night before, of and after each holiday. */
export function holidayNights(cfg: TenantConfig): Set<ISODate> {
  const s = new Set<ISODate>();
  for (const h of cfg.pricing.holidays) [-1, 0, 1].forEach((n) => s.add(addDays(h.date, n)));
  return s;
}

/** Days a pet physically spends in care (used for treats and capacity). */
export function careDays(b: Pick<Booking, 'daycareDates' | 'boarding'>): ISODate[] {
  const days = new Set<ISODate>(b.daycareDates);
  if (b.boarding && b.boarding.checkOut >= b.boarding.checkIn) range(b.boarding.checkIn, b.boarding.checkOut).forEach((d) => days.add(d));
  return [...days].sort();
}

type Draft = Pick<Booking, 'petIds' | 'daycareDates' | 'boarding' | 'hikes' | 'transport' | 'treatsPerDay' | 'daycareDeparture'>;

export function estimate(draft: Draft, household: Household, pets: Pet[], cfg: TenantConfig): Estimate {
  const p = cfg.pricing;
  const t = cfg.terms;
  const lines: PriceLine[] = [];
  const add = (label: string, qty: number, unit: number) => {
    if (qty > 0 && unit !== 0) lines.push({ label, qty, unit: round(unit), amount: round(qty * unit) });
  };
  const chosen = draft.petIds.map((id) => pets.find((x) => x.id === id)).filter((x): x is Pet => !!x);
  const discount = (i: number) => (i === 0 ? 1 : 1 - p.multiPetDiscountPct / 100);
  const firstDay = [...draft.daycareDates, draft.boarding?.checkIn ?? '', ...draft.hikes.map((h) => h.date)].filter(Boolean).sort()[0];

  // Daycare
  if (isOn(cfg, 'daycare') && draft.daycareDates.length) {
    const base = rateFor(p.daycarePerDay, household);
    chosen.forEach((pet, i) => {
      const extra = i > 0 && p.multiPetDiscountPct ? ` (additional ${t.pet}, ${p.multiPetDiscountPct}% off)` : '';
      add(`Daycare · ${pet.name}${extra}`, draft.daycareDates.length, base * discount(i));
    });
  }

  // Boarding
  const nights = isOn(cfg, 'boarding') ? boardingNights(draft.boarding) : [];
  if (nights.length) {
    const base = rateFor(p.boardingPerNight, household);
    chosen.forEach((pet, i) => {
      const extra = i > 0 && p.multiPetDiscountPct ? ` (additional ${t.pet}, ${p.multiPetDiscountPct}% off)` : '';
      add(`Boarding · ${pet.name}${extra}`, nights.length, base * discount(i));
    });
    const hol = holidayNights(cfg);
    const holNights = nights.filter((n) => hol.has(n)).length;
    add(`Holiday surcharge (${holNights} holiday night${holNights === 1 ? '' : 's'}${chosen.length > 1 ? ` × ${chosen.length} ${t.pets}` : ''})`, holNights * chosen.length, p.holidaySurchargePerNight);
    if (draft.boarding && draft.boarding.departureTime > p.checkoutTime) {
      add(`Extended care (pickup after ${p.checkoutTime})`, chosen.length, p.extendedCareFee);
    }
  }

  // Puppy surcharge per day or night of care
  if (firstDay) {
    const careUnits = draft.daycareDates.length + nights.length;
    for (const pet of chosen) {
      if (ageMonths(pet.birthDate, firstDay) < p.puppyMaxMonths) add(`Puppy surcharge · ${pet.name}`, careUnits, p.puppySurcharge);
    }
  }

  // Group outings (transport included)
  if (isOn(cfg, 'hikes') && draft.hikes.length) {
    for (const pet of chosen) {
      const leashed = isLeashed(pet);
      const r = rateFor(leashed ? p.hikeLeashed : p.hikeOffLeash, household);
      add(`Group ${t.hike} · ${pet.name} (${leashed ? 'on leash' : 'off leash'})`, draft.hikes.length, r);
    }
  }

  // Transport for daycare/boarding: two trips per daycare day, two per stay
  if (isOn(cfg, 'transport') && draft.transport) {
    const trips = draft.daycareDates.length * 2 + (nights.length ? 2 : 0);
    add('Transportation (per trip, all pets ride together)', trips, p.transportPerTrip);
  }

  // Treats
  if (isOn(cfg, 'treats') && draft.treatsPerDay > 0) {
    const days = careDays(draft).length;
    add(`${t.treat} (${draft.treatsPerDay}/day × ${chosen.length} ${chosen.length === 1 ? t.pet : t.pets})`, days * draft.treatsPerDay * chosen.length, p.treatPrice);
  }

  let subtotal = round(lines.reduce((s, l) => s + l.amount, 0));
  if (household.specialRatePct && subtotal > 0) {
    const off = round((-subtotal * household.specialRatePct) / 100);
    lines.push({ label: `Special client rate (${household.specialRatePct}% off)`, qty: 1, unit: off, amount: off });
    subtotal = round(subtotal + off);
  }
  return {
    lines,
    subtotal,
    cashTotal: subtotal,
    electronicTotal: round(subtotal * (1 + p.electronicAdjustPct / 100)),
  };
}
