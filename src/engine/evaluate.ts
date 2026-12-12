// The booking decision. Every request ends in one of:
//   confirmed   - all rules pass and auto-confirm is on
//   pending     - needs staff review (the reasons are stored and shown)
//   waitlisted  - the house is full on at least one date
//   unavailable - a hard block (e.g. closed); the customer is told why and picks other dates
// Rules never auto-decline something that only needs review.

import { isWeekend, fmt, fmtTime } from '../core/dates';
import type { TenantConfig } from '../core/tenant';
import { isOn } from '../core/tenant';
import type { AppState, Booking, HikeGroup, ISODate, Reason } from '../core/types';
import { careDays, estimate, type Estimate } from './pricing';
import { existingDemand, planGroups, zoneShortfalls, isLeashed, type HikeDemand } from './hikes';

export type Draft = Pick<Booking, 'householdId' | 'petIds' | 'daycareDates' | 'daycareArrival' | 'daycareDeparture' | 'boarding' | 'hikes' | 'transport' | 'treatsPerDay'>;

export interface Evaluation {
  status: 'confirmed' | 'pending' | 'waitlisted' | 'unavailable';
  reasons: Reason[];
  estimate: Estimate;
  hikeAssignments: Record<string, HikeGroup>;
}

/** Pets physically at the house on a date, counted once each. */
export function occupancy(state: AppState, date: ISODate, excludeBookingId?: string): Set<string> {
  const pets = new Set<string>();
  for (const b of state.bookings) {
    if (b.id === excludeBookingId || b.status !== 'confirmed') continue;
    if (careDays(b).includes(date)) b.petIds.forEach((p) => pets.add(p));
  }
  return pets;
}

const inWindow = (t: string | undefined, a?: string, b?: string) => !!t && !!a && !!b && t >= a && t < b;

export function evaluate(draft: Draft, state: AppState, cfg: TenantConfig, excludeBookingId?: string): Evaluation {
  const reasons: Reason[] = [];
  const t = cfg.terms;
  const add = (kind: Reason['kind'], code: string, message: string) => {
    if (!reasons.some((r) => r.code === code && r.message === message)) reasons.push({ kind, code, message });
  };
  const household = state.households.find((h) => h.id === draft.householdId)!;
  const pets = state.pets.filter((p) => draft.petIds.includes(p.id));
  const days = careDays(draft);
  const hikeDates = draft.hikes.map((h) => h.date);
  const allDates = [...new Set([...days, ...hikeDates])].sort();
  const isLocal = cfg.ops.zones.some((z) => z.towns.includes(household.town));

  // Pet approval and safety status
  for (const p of pets) {
    if (p.approval === 'do_not_book') add('approval', 'pet_restricted', `${p.name} needs a quick check with ${t.admin} before booking.`);
    if (p.approval === 'pending_screening') add('approval', 'pet_screening', `${p.name} is new: screening and a meet-and-greet come first.`);
    if (p.approval === 'meet_and_greet') add('approval', 'pet_meet', `${p.name} has a meet-and-greet to complete before the first visit.`);
  }

  // Vaccines
  if (isOn(cfg, 'vaccines')) {
    const last = allDates.at(-1);
    for (const p of pets) {
      for (const v of cfg.ops.requiredVaccines) {
        const rec = p.vaccines.find((x) => x.name === v);
        if (!rec) add('approval', 'vaccine_missing', `${p.name}: no ${v} record on file. Upload it in ${p.name}'s profile.`);
        else if (last && rec.expires < last) add('approval', 'vaccine_expired', `${p.name}: ${v} expires ${fmt(rec.expires)}, before this booking ends.`);
        else if (!rec.verified) add('approval', 'vaccine_unverified', `${p.name}: ${v} record is waiting for staff verification.`);
      }
    }
  }

  // Availability blocks
  for (const b of state.blocks) {
    const hit = allDates.filter((d) => d >= b.from && d <= b.to);
    if (!hit.length) continue;
    const when = hit.map(fmt).join(', ');
    switch (b.rule) {
      case 'closed':
        add('unavailable', 'closed', `${b.label}: closed on ${when}. Please choose other dates.`);
        break;
      case 'no_hikes':
        if (draft.hikes.some((h) => hit.includes(h.date))) add('unavailable', 'no_hikes', `${b.label}: no ${t.hikes} on ${when}.`);
        break;
      case 'returning_only':
        if (!household.isReturning) add('approval', 'returning_only', `${b.label}: returning clients only on ${when}.`);
        break;
      case 'locals_only':
        if (!isLocal) add('approval', 'locals_only', `${b.label}: local clients only on ${when}.`);
        break;
      case 'boarding_only':
        if (draft.daycareDates.some((d) => hit.includes(d))) add('approval', 'boarding_only', `${b.label}: boarding only on ${when}, daycare needs approval.`);
        break;
      case 'no_new_daycare':
        if (!household.isReturning && draft.daycareDates.some((d) => hit.includes(d))) add('approval', 'no_new_daycare', `${b.label}: new-client daycare unavailable on ${when}.`);
        break;
      case 'no_dropoff_pickup': {
        const times: [ISODate | undefined, string | undefined][] = [
          [draft.boarding?.checkIn, draft.boarding?.arrivalTime],
          [draft.boarding?.checkOut, draft.boarding?.departureTime],
          ...draft.daycareDates.flatMap((d) => [[d, draft.daycareArrival], [d, draft.daycareDeparture]] as [ISODate, string | undefined][]),
        ];
        for (const [d, tm] of times) {
          if (d && hit.includes(d) && inWindow(tm, b.startTime, b.endTime)) {
            add('unavailable', 'dropoff_window', `No drop-offs or pickups ${fmtTime(b.startTime!)}–${fmtTime(b.endTime!)} on ${fmt(d)} (${b.label}). Please pick another time.`);
          }
        }
      }
    }
  }

  // Opening hours
  const { open, close } = cfg.ops.hours;
  for (const tm of [draft.boarding?.arrivalTime, draft.boarding?.departureTime, draft.daycareDates.length ? draft.daycareArrival : undefined, draft.daycareDates.length ? draft.daycareDeparture : undefined]) {
    if (tm && (tm < open || tm > close)) add('unavailable', 'hours', `Drop-off and pickup hours are ${fmtTime(open)}–${fmtTime(close)}.`);
  }

  // House capacity (a pet doing daycare + an outing is still one pet)
  for (const d of days) {
    const occ = occupancy(state, d, excludeBookingId);
    draft.petIds.forEach((p) => occ.add(p));
    if (occ.size > cfg.ops.houseCapacity) {
      const kind = isOn(cfg, 'waitlist') ? 'waitlist' : 'approval';
      add(kind, 'capacity', `${fmt(d)} is full (${cfg.ops.houseCapacity} ${t.pets} max).`);
    }
  }

  // Outings: seats, leash spots, zones
  const hikeAssignments: Record<string, HikeGroup> = {};
  if (isOn(cfg, 'hikes')) {
    for (const h of draft.hikes) {
      const mine: HikeDemand[] = pets.map((p) => ({ petId: p.id, householdId: household.id, pref: h.pref, leashed: isLeashed(p), town: household.town, source: 'request', refId: 'draft' }));
      const others = existingDemand(state, cfg, h.date, excludeBookingId).filter((d) => !draft.petIds.includes(d.petId));
      const plan = planGroups([...others, ...mine], cfg);
      for (const u of plan.unplaced.filter((x) => x.demand.source === 'request')) {
        const p = pets.find((x) => x.id === u.demand.petId)!;
        add('approval', 'hike_full', `${fmt(h.date)} ${t.hike} for ${p.name}: ${u.reason}.`);
      }
      for (const g of ['am', 'pm'] as const) for (const d of plan[g]) if (d.source === 'request') hikeAssignments[`${h.date}|${d.petId}`] = g;
      for (const s of zoneShortfalls(plan, cfg).filter((d) => d.source === 'request')) {
        const z = cfg.ops.zones.find((z) => z.towns.includes(s.town));
        add('approval', 'zone_minimum', `${fmt(h.date)}: ${z?.name ?? 'extended area'} ${t.hikes} need a second booking in the same group. We'll confirm the group rate as soon as one comes in, or offer a private ${t.hike}.`);
      }
    }
  }

  // Transportation
  if (isOn(cfg, 'transport') && draft.transport) {
    const tripDays = [...draft.daycareDates, ...(draft.boarding ? [draft.boarding.checkIn, draft.boarding.checkOut] : [])];
    if (!cfg.ops.transportTowns.includes(household.town)) add('approval', 'transport_area', `Transportation outside ${cfg.ops.transportTowns.join(', ')} is reviewed by ${t.admin}.`);
    if (cfg.ops.transportWeekdaysOnly && tripDays.some(isWeekend)) add('approval', 'transport_weekend', `Weekend transportation is approved manually.`);
  }

  if (!isOn(cfg, 'autoConfirm') && !reasons.some((r) => r.kind === 'unavailable')) {
    add('approval', 'manual_mode', `${t.admin} reviews every request personally right now.`);
  }

  const est = estimate(draft, household, state.pets, cfg);
  const status: Evaluation['status'] = reasons.some((r) => r.kind === 'unavailable')
    ? 'unavailable'
    : reasons.some((r) => r.kind === 'waitlist')
      ? 'waitlisted'
      : reasons.length
        ? 'pending'
        : 'confirmed';
  return { status, reasons, estimate: est, hikeAssignments };
}
