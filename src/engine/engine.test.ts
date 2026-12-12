import { describe, expect, it } from 'vitest';
import { pawsAndPlay as base } from '../tenants/paws-and-play';
import type { TenantConfig } from '../core/tenant';
import { seed } from '../seed/demo';
import { estimate, holidayNights } from './pricing';
import { evaluate, type Draft } from './evaluate';
import { planGroups, zoneShortfalls, type HikeDemand } from './hikes';

const TODAY = '2026-12-12'; // a Saturday
const cfg: TenantConfig = structuredClone(base);
const state = () => seed(TODAY);
const draft = (d: Partial<Draft>): Draft => ({ householdId: 'h1', petIds: ['p1'], daycareDates: [], hikes: [], transport: false, treatsPerDay: 0, daycareArrival: '08:00', daycareDeparture: '17:00', ...d });

describe('pricing', () => {
  it('applies returning rate and multi-dog discount', () => {
    const s = state();
    const e = estimate(draft({ petIds: ['p1', 'p3'], daycareDates: ['2026-12-15'] }), s.households[0], s.pets, cfg);
    expect(e.lines.map((l) => l.amount)).toEqual([42, 37.8]);
  });

  it('charges holiday surcharge only on the night before, of and after', () => {
    expect([...holidayNights(cfg)].filter((d) => d.startsWith('2026-12'))).toEqual(['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-31']);
    const s = state();
    // Nights of Dec 22..27 => 22,23,24,25,26 ; holiday nights 24,25,26
    const e = estimate(draft({ boarding: { checkIn: '2026-12-22', checkOut: '2026-12-27', arrivalTime: '09:00', departureTime: '10:00' } }), s.households[0], s.pets, cfg);
    const hol = e.lines.find((l) => l.label.startsWith('Holiday'))!;
    expect(hol.qty).toBe(3);
    expect(hol.amount).toBe(45);
  });

  it('adds puppy surcharge, extended care and electronic total', () => {
    const s = state();
    const e = estimate(draft({ petIds: ['p2'], boarding: { checkIn: '2027-01-10', checkOut: '2027-01-12', arrivalTime: '09:00', departureTime: '15:00' } }), s.households[0], s.pets, cfg);
    expect(e.lines.some((l) => l.label.startsWith('Puppy') && l.qty === 2)).toBe(true);
    expect(e.lines.some((l) => l.label.startsWith('Extended care'))).toBe(true);
    expect(e.electronicTotal).toBeCloseTo(e.cashTotal * 1.03, 2);
  });

  it('applies special client rate', () => {
    const s = state();
    const h3 = s.households.find((h) => h.id === 'h3')!;
    const e = estimate(draft({ householdId: 'h3', petIds: ['p4'], daycareDates: ['2027-01-12'] }), h3, s.pets, cfg);
    expect(e.cashTotal).toBeCloseTo(42 * 0.9, 2);
  });
});

describe('van seats', () => {
  const d = (id: string, pref: HikeDemand['pref'], leashed = false, town = 'Glenwood Springs', hh = id): HikeDemand => ({ petId: id, householdId: hh, pref, leashed, town, source: 'booking', refId: 'x' });

  it('limits leashed dogs to two per group', () => {
    const plan = planGroups([d('a', 'am', true), d('b', 'am', true), d('c', 'am', true)], cfg);
    expect(plan.am).toHaveLength(2);
    expect(plan.unplaced[0].reason).toMatch(/on-leash/);
  });

  it('places flexible dogs in the group with room', () => {
    const fixed = Array.from({ length: 12 }, (_, i) => d(`a${i}`, 'am'));
    const plan = planGroups([...fixed, d('flex', 'either')], cfg);
    expect(plan.pm.map((x) => x.petId)).toEqual(['flex']);
  });

  it('a pet doing daycare and a hike counts once toward house capacity', () => {
    const s = state();
    const ev = evaluate(draft({ daycareDates: ['2026-12-16'], hikes: [{ date: '2026-12-16', pref: 'am' }] }), s, cfg);
    expect(ev.reasons.filter((r) => r.code === 'capacity')).toHaveLength(0);
  });
});

describe('zones', () => {
  const d = (id: string, town: string, hh: string): HikeDemand => ({ petId: id, householdId: hh, pref: 'pm', leashed: false, town, source: 'booking', refId: 'x' });
  it('Carbondale + El Jebel qualify; Glenwood + Carbondale do not', () => {
    expect(zoneShortfalls(planGroups([d('a', 'Carbondale', 'h1'), d('b', 'El Jebel', 'h2')], cfg), cfg)).toHaveLength(0);
    expect(zoneShortfalls(planGroups([d('a', 'Carbondale', 'h1'), d('b', 'Glenwood Springs', 'h2')], cfg), cfg)).toHaveLength(1);
  });

  it('a standing Wednesday El Jebel seat qualifies a new Carbondale request', () => {
    const s = state();
    const wed = '2026-12-16';
    const ev = evaluate(draft({ householdId: 'h2', petIds: ['p3'], hikes: [{ date: wed, pref: 'pm' }] }), s, cfg);
    expect(ev.reasons.map((r) => r.code)).not.toContain('zone_minimum');
    const tue = '2026-12-15';
    const ev2 = evaluate(draft({ householdId: 'h2', petIds: ['p3'], hikes: [{ date: tue, pref: 'pm' }] }), s, cfg);
    expect(ev2.status).toBe('pending');
    expect(ev2.reasons.map((r) => r.code)).toContain('zone_minimum');
  });
});

describe('decisions', () => {
  it('auto-confirms a routine returning-client daycare day', () => {
    expect(evaluate(draft({ daycareDates: ['2026-12-17'] }), state(), cfg).status).toBe('confirmed');
  });

  it('waitlists when the house is full', () => {
    const ev = evaluate(draft({ petIds: ['p1', 'p2'], boarding: { checkIn: '2026-12-23', checkOut: '2026-12-26', arrivalTime: '10:00', departureTime: '11:00' } }), state(), cfg);
    expect(ev.status).toBe('waitlisted');
  });

  it('sends everything to review when auto-confirm is off', () => {
    const c = structuredClone(cfg);
    c.modules.autoConfirm = false;
    expect(evaluate(draft({ daycareDates: ['2026-12-17'] }), state(), c).status).toBe('pending');
  });

  it('flags vaccines that expire before the booking ends', () => {
    const ev = evaluate(draft({ householdId: 'h6', petIds: ['p7'], daycareDates: ['2026-12-29'] }), state(), cfg);
    expect(ev.reasons.map((r) => r.code)).toContain('vaccine_expired');
  });

  it('rejects a drop-off inside a blocked window and explains it', () => {
    const ev = evaluate(draft({ daycareDates: ['2026-12-12'], daycareArrival: '13:00' }), state(), cfg);
    expect(ev.status).toBe('unavailable');
    expect(ev.reasons[0].message).toMatch(/12pm–3pm/);
  });

  it('weekend transport needs approval', () => {
    const ev = evaluate(draft({ daycareDates: ['2026-12-19'], transport: true }), state(), cfg);
    expect(ev.reasons.map((r) => r.code)).toContain('transport_weekend');
  });
});
