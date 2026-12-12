// Virtual van seats: who rides in the AM and PM groups on a date.
// Order of priority (from the client brief):
//   1. fixed AM requests, 2. fixed PM requests, 3. flexible paid requests,
//   then staff can add boarding/daycare dogs to spare seats on the driver board.
// Recurring (standing) seats are placed before one-time requests at each step.

import type { TenantConfig } from '../core/tenant';
import { isOn } from '../core/tenant';
import { weekday } from '../core/dates';
import type { AppState, HikeGroup, HikePref, ISODate, Pet } from '../core/types';

/** Effective leash status. An owner's refusal is never overridden. */
export const isLeashed = (pet: Pet) => !(pet.ownerOffLeash && pet.businessOffLeash);

export interface HikeDemand {
  petId: string;
  householdId: string;
  pref: HikePref;
  leashed: boolean;
  town: string;
  source: 'recurring' | 'booking' | 'request';
  refId: string;
  fixedGroup?: HikeGroup; // already assigned on a confirmed booking
}

export interface GroupPlan {
  am: HikeDemand[];
  pm: HikeDemand[];
  unplaced: { demand: HikeDemand; reason: string }[];
}

/** Standing and one-time outing demand already on the books for a date. */
export function existingDemand(state: AppState, cfg: TenantConfig, date: ISODate, excludeBookingId?: string): HikeDemand[] {
  const out: HikeDemand[] = [];
  const pet = (id: string) => state.pets.find((p) => p.id === id);
  const hh = (id: string) => state.households.find((h) => h.id === id);
  if (isOn(cfg, 'recurringHikes')) {
    for (const r of state.recurring) {
      if (r.paused || r.weekday !== weekday(date) || date < r.startDate || (r.endDate && date > r.endDate) || r.skips.includes(date)) continue;
      const p = pet(r.petId);
      if (!p) continue;
      out.push({ petId: p.id, householdId: r.householdId, pref: r.pref, leashed: isLeashed(p), town: hh(r.householdId)?.town ?? '', source: 'recurring', refId: r.id });
    }
  }
  for (const b of state.bookings) {
    if (b.id === excludeBookingId || !['confirmed', 'pending'].includes(b.status)) continue;
    for (const h of b.hikes.filter((x) => x.date === date)) {
      for (const pid of b.petIds) {
        const p = pet(pid);
        if (!p || out.some((d) => d.petId === pid)) continue;
        out.push({
          petId: pid, householdId: b.householdId, pref: h.pref, leashed: isLeashed(p), town: hh(b.householdId)?.town ?? '',
          source: 'booking', refId: b.id, fixedGroup: b.status === 'confirmed' ? b.hikeAssignments[`${date}|${pid}`] : undefined,
        });
      }
    }
  }
  return out;
}

export function planGroups(demands: HikeDemand[], cfg: TenantConfig): GroupPlan {
  const plan: GroupPlan = { am: [], pm: [], unplaced: [] };
  const { vanSeats, maxLeashedPerGroup } = cfg.ops;
  const fits = (g: HikeGroup, d: HikeDemand) =>
    plan[g].length < vanSeats && (!d.leashed || plan[g].filter((x) => x.leashed).length < maxLeashedPerGroup);
  const why = (g: HikeGroup, d: HikeDemand) =>
    plan[g].length >= vanSeats ? `${g.toUpperCase()} van is full (${vanSeats} seats)` : `${g.toUpperCase()} group already has ${maxLeashedPerGroup} on-leash spots taken`;
  const srcRank = { recurring: 0, booking: 1, request: 2 } as const;
  const sorted = [...demands].sort((a, b) => srcRank[a.source] - srcRank[b.source]);
  const steps: ((d: HikeDemand) => boolean)[] = [
    (d) => (d.fixedGroup ?? d.pref) === 'am',
    (d) => (d.fixedGroup ?? d.pref) === 'pm',
    (d) => !d.fixedGroup && d.pref === 'either',
  ];
  for (const step of steps) {
    for (const d of sorted.filter(step)) {
      const g = d.fixedGroup ?? d.pref;
      if (g === 'either') {
        const order: HikeGroup[] = plan.am.length <= plan.pm.length ? ['am', 'pm'] : ['pm', 'am'];
        const target = order.find((x) => fits(x, d));
        if (target) plan[target].push(d);
        else plan.unplaced.push({ demand: d, reason: `Both groups are full or out of on-leash spots` });
      } else if (fits(g, d)) plan[g].push(d);
      else plan.unplaced.push({ demand: d, reason: why(g, d) });
    }
  }
  return plan;
}

/** Zone rule: a pet in a zone that needs a second booking qualifies only if another
 *  household from that same zone rides in the same group. */
export function zoneShortfalls(plan: GroupPlan, cfg: TenantConfig): HikeDemand[] {
  if (!isOn(cfg, 'serviceZones')) return [];
  const zoneOf = (town: string) => cfg.ops.zones.find((z) => z.towns.includes(town));
  const out: HikeDemand[] = [];
  for (const g of ['am', 'pm'] as const) {
    for (const d of plan[g]) {
      const z = zoneOf(d.town);
      if (!z?.needsSecondBooking) continue;
      const partner = plan[g].some((o) => o.householdId !== d.householdId && zoneOf(o.town)?.id === z.id);
      if (!partner) out.push(d);
    }
  }
  return out;
}
