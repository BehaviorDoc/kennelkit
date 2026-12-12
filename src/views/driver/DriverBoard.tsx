// Mobile-first board for the outing driver: who rides AM and PM, seats, leash spots,
// pickup addresses, access notes and safety notes.
import { useState } from 'react';
import { useStore } from '../../core/store';
import { isOn } from '../../core/tenant';
import { addDays, fmt, fmtTime, today } from '../../core/dates';
import type { HikeGroup, HikeProgress, Pet } from '../../core/types';
import { existingDemand, isLeashed, planGroups } from '../../engine/hikes';
import { occupancy } from '../../engine/evaluate';
import { PetAvatar } from '../../components/ui';

const PROGRESS: [HikeProgress, string][] = [['scheduled', 'Scheduled'], ['picked_up', 'Picked up'], ['hiked', 'Walked'], ['returned', 'Returned']];

export function DriverBoard() {
  const st = useStore();
  const { data, config: cfg } = st;
  const t = cfg.terms;
  const [date, setDate] = useState(today());

  const confirmedOnly = { ...data, bookings: data.bookings.filter((b) => b.status === 'confirmed') };
  const plan = planGroups(existingDemand(confirmedOnly, cfg, date), cfg);
  const pending = data.bookings.filter((b) => b.status === 'pending' && b.hikes.some((h) => h.date === date));
  const ov = (pid: string) => data.hikeOverrides[`${date}|${pid}`];

  const riders: Record<HikeGroup, { pet: Pet; source: string; flexible: boolean }[]> = { am: [], pm: [] };
  for (const g of ['am', 'pm'] as const) {
    for (const d of plan[g]) {
      const o = ov(d.petId);
      if (o === 'removed') continue;
      riders[o ?? g].push({ pet: data.pets.find((p) => p.id === d.petId)!, source: d.source === 'recurring' ? 'standing' : 'booked', flexible: d.pref === 'either' });
    }
  }
  const inPlan = new Set([...plan.am, ...plan.pm].map((d) => d.petId));
  const houseDogs = [...occupancy(data, date)].filter((id) => !inPlan.has(id)).map((id) => data.pets.find((p) => p.id === id)!).filter(Boolean);
  for (const p of houseDogs) { const o = ov(p.id); if (o === 'am' || o === 'pm') riders[o].push({ pet: p, source: 'house', flexible: true }); }
  const eligible = houseDogs.filter((p) => !ov(p.id) || ov(p.id) === 'removed');

  const pickupToday = (pid: string) => {
    const b = data.bookings.find((x) => x.status === 'confirmed' && x.petIds.includes(pid) && (x.boarding?.checkOut === date || x.daycareDates.includes(date)));
    return b?.boarding?.checkOut === date ? b.boarding.departureTime : b?.daycareDates.includes(date) ? b.daycareDeparture : undefined;
  };

  // Assume an outing (with pickups and returns) takes about 3 hours.
  const backBy = (g: HikeGroup) => { const [h, m] = cfg.ops.hikeTimes[g].split(':').map(Number); return `${String(h + 3).padStart(2, '0')}:${String(m).padStart(2, '0')}`; };
  const atHouse = occupancy(data, date);

  return (
    <div className="stack" style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="row" style={{ overflowX: 'auto', flexWrap: 'nowrap' }}>
        {Array.from({ length: 7 }, (_, i) => addDays(today(), i)).map((d) => (
          <button key={d} className={`btn sm ${d === date ? 'primary' : ''}`} onClick={() => setDate(d)}>{i18nDay(d)}</button>
        ))}
      </div>

      {(['am', 'pm'] as const).map((g) => {
        const list = riders[g];
        const leashed = list.filter((r) => isLeashed(r.pet)).length;
        return (
          <div key={g} className="card">
            <div className="row between">
              <h2 style={{ margin: 0 }}>{g === 'am' ? 'Morning' : 'Afternoon'} {t.hike} · {fmtTime(cfg.ops.hikeTimes[g])}</h2>
              <span className={`badge ${list.length > cfg.ops.vanSeats || leashed > cfg.ops.maxLeashedPerGroup ? 'bad' : 'good'}`}>{list.length}/{cfg.ops.vanSeats} seats · {leashed}/{cfg.ops.maxLeashedPerGroup} leashed</span>
            </div>
            <div className="seats" style={{ margin: '8px 0' }}>
              {Array.from({ length: cfg.ops.vanSeats }, (_, i) => <i key={i} className={i < list.length ? (isLeashed(list[i].pet) ? 'leash' : 'taken') : ''} />)}
            </div>
            {list.length === 0 && <p className="muted">No {t.pets} in this group.</p>}
            {list.map(({ pet, source, flexible }) => {
              const hh = data.households.find((h) => h.id === pet.householdId)!;
              const key = `${date}|${g}|${pet.id}`;
              const prog = data.hikeProgress[key] ?? 'scheduled';
              const pick = pickupToday(pet.id);
              const notes = isOn(cfg, 'internalNotes') ? pet.internalNotes.filter((n) => n.kind === 'permanent') : [];
              return (
                <div key={pet.id} className="card" style={{ padding: 12 }}>
                  <div className="row between">
                    <div className="pet"><PetAvatar pet={pet} sm /><div><strong>{pet.name}</strong> <span className="muted small">{pet.description || pet.breed}</span>
                      <div className="row" style={{ gap: 4 }}>
                        <span className={`badge ${isLeashed(pet) ? 'warn' : 'good'}`}>{isLeashed(pet) ? 'ON LEASH' : 'off leash ok'}</span>
                        <span className="badge plain">{source}{flexible ? ' · flexible' : ''}</span>
                        {pick && <span className={`badge ${pick < backBy(g) ? 'bad' : 'plain'}`}>{pick < backBy(g) ? '⚠️ ' : ''}owner pickup {fmtTime(pick)}</span>}
                      </div></div></div>
                  </div>
                  {atHouse.has(pet.id) ? <div className="small" style={{ marginTop: 6 }}>🏠 At the house today, no pickup needed</div> : <div className="small" style={{ marginTop: 6 }}>📍 {hh.address}, {hh.town}{hh.homeAccess && <> · 🔑 {hh.homeAccess}</>}</div>}
                  {notes.map((n) => <div key={n.id} className="note small" style={{ marginTop: 6 }}>⚠️ {n.text}</div>)}
                  <div className="row" style={{ marginTop: 8 }}>
                    {PROGRESS.map(([v, l]) => <button key={v} className={`btn sm ${prog === v ? 'primary' : ''}`} onClick={() => st.setHikeProgress(key, v)}>{l}</button>)}
                    <span className="spacer" />
                    {flexible && <button className="btn sm ghost" onClick={() => st.setHikeOverride(`${date}|${pet.id}`, g === 'am' ? 'pm' : 'am')}>Move to {g === 'am' ? 'PM' : 'AM'}</button>}
                    <button className="btn sm ghost danger" onClick={() => st.setHikeOverride(`${date}|${pet.id}`, source === 'house' ? null : 'removed')}>Remove</button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      {eligible.length > 0 && (
        <div className="card">
          <h2>At the house today</h2>
          <p className="muted small">Boarding and daycare {t.pets} can fill spare seats. Paid {t.hike} bookings keep priority.</p>
          {eligible.map((p) => {
            const pick = pickupToday(p.id);
            return (
              <div key={p.id} className="row between" style={{ padding: '6px 0' }}>
                <div className="pet"><PetAvatar pet={p} sm /><div><strong>{p.name}</strong> {isLeashed(p) && <span className="badge warn">on leash</span>} {pick && <span className={`badge ${pick < backBy('pm') ? 'bad' : 'plain'}`}>pickup {fmtTime(pick)}</span>}</div></div>
                <div className="row"><button className="btn sm" onClick={() => st.setHikeOverride(`${date}|${p.id}`, 'am')}>+ AM</button><button className="btn sm" onClick={() => st.setHikeOverride(`${date}|${p.id}`, 'pm')}>+ PM</button></div>
              </div>
            );
          })}
        </div>
      )}

      {pending.length > 0 && (
        <div className="card">
          <h2>Pending requests</h2>
          {pending.map((b) => {
            const hh = data.households.find((h) => h.id === b.householdId)!;
            return (
              <div key={b.id} style={{ marginBottom: 8 }}>
                <strong>{b.petIds.map((id) => data.pets.find((p) => p.id === id)?.name).join(' & ')}</strong> · {hh.town}
                {b.reasons.map((r, i) => <div key={i} className="small muted">{r.message}</div>)}
                <div className="row" style={{ marginTop: 4 }}><button className="btn sm primary" onClick={() => st.approve(b.id)}>Approve</button><button className="btn sm danger" onClick={() => st.decline(b.id)}>Decline</button></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const i18nDay = (d: string) => (d === today() ? 'Today' : fmt(d));
