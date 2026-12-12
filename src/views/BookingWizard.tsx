// One booking flow for customers and for staff entering phone/text bookings.
// Same engine either way, so admin and customer bookings follow identical rules.
import { useMemo, useState } from 'react';
import { useStore } from '../core/store';
import { isOn } from '../core/tenant';
import { fmt, fmtTime } from '../core/dates';
import type { Booking, HikePref, ISODate } from '../core/types';
import { evaluate, type Draft, type Evaluation } from '../engine/evaluate';
import { Calendar, EstimateView, PetAvatar, Reasons, StatusBadge } from '../components/ui';

type CareChoice = 'same' | 'once' | 'permanent';

export function BookingWizard({ householdId: fixedHh, createdBy, onDone, preset }: {
  householdId?: string;
  createdBy: Booking['createdBy'];
  onDone: () => void;
  preset?: Partial<Draft>;
}) {
  const st = useStore();
  const { config: cfg, data } = st;
  const t = cfg.terms;
  const [hh, setHh] = useState(fixedHh ?? preset?.householdId ?? data.households[0].id);
  const household = data.households.find((h) => h.id === hh)!;
  const myPets = data.pets.filter((p) => p.householdId === hh);

  const [step, setStep] = useState(0);
  const [petIds, setPetIds] = useState<string[]>(preset?.petIds ?? myPets.filter((p) => p.approval !== 'do_not_book').slice(0, 1).map((p) => p.id));
  const [svc, setSvc] = useState({ daycare: !!preset?.daycareDates?.length, boarding: !!preset?.boarding, hikes: !!preset?.hikes?.length });
  const [daycareDates, setDaycareDates] = useState<ISODate[]>([]);
  const [dcTimes, setDcTimes] = useState({ a: '08:00', d: '17:30' });
  const [range, setRange] = useState<ISODate[]>([]);
  const [bTimes, setBTimes] = useState({ a: '09:00', d: '11:00' });
  const [hikeDates, setHikeDates] = useState<ISODate[]>([]);
  const [hikePref, setHikePref] = useState<HikePref>('either');
  const [transport, setTransport] = useState(false);
  const [treats, setTreats] = useState(0);
  const [notes, setNotes] = useState('');
  const [care, setCare] = useState<Record<string, { choice: CareChoice; feeding: string; medications: string }>>({});
  const [changes, setChanges] = useState<'no' | 'yes'>('no');
  const [changeText, setChangeText] = useState('');
  const [agree, setAgree] = useState(createdBy === 'admin');
  const [result, setResult] = useState<Evaluation | null>(null);

  const draft: Draft = {
    householdId: hh, petIds,
    daycareDates: svc.daycare ? daycareDates : [], daycareArrival: dcTimes.a, daycareDeparture: dcTimes.d,
    boarding: svc.boarding && range.length === 2 ? { checkIn: range[0], checkOut: range[1], arrivalTime: bTimes.a, departureTime: bTimes.d } : undefined,
    hikes: svc.hikes ? hikeDates.map((date) => ({ date, pref: hikePref })) : [],
    transport: isOn(cfg, 'transport') && transport && (svc.daycare || svc.boarding), treatsPerDay: isOn(cfg, 'treats') ? treats : 0,
  };
  const ev = useMemo(() => evaluate(draft, data, cfg), [JSON.stringify(draft), data, cfg]);
  const hasDates = draft.daycareDates.length + draft.hikes.length + (draft.boarding ? 1 : 0) > 0;

  const steps = ['Who & what', 'Dates', ...(isOn(cfg, 'transport') || isOn(cfg, 'treats') ? ['Add-ons'] : []), 'Care check', 'Review'];
  const name = steps[step];
  const canNext = name === 'Who & what' ? petIds.length > 0 && (svc.daycare || svc.boarding || svc.hikes) : name === 'Dates' ? hasDates : name === 'Review' ? agree && ev.status !== 'unavailable' : true;

  const submit = () => {
    // Apply permanent care updates to profiles; once-only changes go into the booking notes.
    const extra: string[] = [];
    for (const [pid, c] of Object.entries(care)) {
      const pet = data.pets.find((p) => p.id === pid)!;
      if (c.choice === 'permanent') st.updatePet(pid, { care: { feeding: c.feeding, medications: c.medications } });
      if (c.choice === 'once') extra.push(`${pet.name} this stay only: feeding "${c.feeding}", meds "${c.medications}"`);
    }
    if (changes === 'yes') extra.push(`Owner reports changes since last visit: ${changeText}`);
    const r = st.submit({ ...draft, notes: [notes, ...extra].filter(Boolean).join('\n'), treatsPerDay: draft.treatsPerDay }, createdBy);
    setResult(r);
  };

  if (result) {
    const msg = {
      confirmed: `You're booked! A confirmation email is on its way.`,
      pending: `Request received. ${t.admin} will review it and email you.`,
      waitlisted: `You're on the waitlist, not confirmed yet. We'll email you if a spot opens.`,
      unavailable: '',
    }[result.status];
    return (
      <div className="card stack" style={{ maxWidth: 640, margin: '0 auto', textAlign: 'center' }}>
        <div style={{ fontSize: 44 }}>{result.status === 'confirmed' ? '🎉' : result.status === 'waitlisted' ? '📋' : '📨'}</div>
        <h1>{msg}</h1>
        <div><StatusBadge status={result.status} /></div>
        {Object.entries(result.hikeAssignments).length > 0 && (
          <p>Assigned {t.hike} groups: {Object.entries(result.hikeAssignments).map(([k, g]) => `${fmt(k.split('|')[0])} ${g.toUpperCase()}`).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</p>
        )}
        <div style={{ textAlign: 'left' }}><Reasons reasons={result.reasons} /></div>
        <div style={{ textAlign: 'left' }}><EstimateView est={result.estimate} note={cfg.copy.pricingNote} /></div>
        <div><button className="btn primary" onClick={onDone}>Done</button></div>
      </div>
    );
  }

  return (
    <div className="split">
      <div className="card">
        <div className="steps">{steps.map((s, i) => <span key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>{i + 1}. {s}</span>)}</div>

        {name === 'Who & what' && (
          <div className="stack">
            {createdBy === 'admin' && !fixedHh && (
              <label className="field">Client
                <select value={hh} onChange={(e) => { setHh(e.target.value); setPetIds([]); }}>
                  {data.households.map((h) => <option key={h.id} value={h.id}>{h.ownerName} · {h.town}</option>)}
                </select>
              </label>
            )}
            <h3>Which {t.pets}?</h3>
            <div className="grid g2">
              {myPets.map((p) => {
                const on = petIds.includes(p.id);
                return (
                  <label key={p.id} className={`choice ${on ? 'on' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => setPetIds(on ? petIds.filter((x) => x !== p.id) : [...petIds, p.id])} />
                    <PetAvatar pet={p} sm />
                    <div><strong>{p.name}</strong><div className="muted small">{p.breed}</div></div>
                  </label>
                );
              })}
            </div>
            <h3>What would you like to book?</h3>
            <div className="grid g3">
              {isOn(cfg, 'daycare') && <label className={`choice ${svc.daycare ? 'on' : ''}`}><input type="checkbox" checked={svc.daycare} onChange={(e) => setSvc({ ...svc, daycare: e.target.checked })} /><div><strong>Daycare</strong><div className="muted small">Day stays at our home</div></div></label>}
              {isOn(cfg, 'boarding') && <label className={`choice ${svc.boarding ? 'on' : ''}`}><input type="checkbox" checked={svc.boarding} onChange={(e) => setSvc({ ...svc, boarding: e.target.checked })} /><div><strong>Boarding</strong><div className="muted small">Overnight stays</div></div></label>}
              {isOn(cfg, 'hikes') && <label className={`choice ${svc.hikes ? 'on' : ''}`}><input type="checkbox" checked={svc.hikes} onChange={(e) => setSvc({ ...svc, hikes: e.target.checked })} /><div><strong>Group {t.hike}</strong><div className="muted small">Van pickup and return included</div></div></label>}
            </div>
            <p className="muted small">Combine them freely, for example a morning {t.hike} then daycare.</p>
          </div>
        )}

        {name === 'Dates' && (
          <div className="stack">
            {svc.daycare && (
              <div className="card">
                <h3>Daycare days</h3>
                <Calendar mode="multi" selected={daycareDates} onChange={setDaycareDates} />
                <div className="row" style={{ marginTop: 10 }}>
                  <label className="field">Drop-off<input type="time" value={dcTimes.a} onChange={(e) => setDcTimes({ ...dcTimes, a: e.target.value })} /></label>
                  <label className="field">Pickup<input type="time" value={dcTimes.d} onChange={(e) => setDcTimes({ ...dcTimes, d: e.target.value })} /></label>
                </div>
              </div>
            )}
            {svc.boarding && (
              <div className="card">
                <h3>Boarding stay</h3>
                <p className="muted small">{range.length === 0 ? 'Tap your check-in day.' : range.length === 1 ? 'Now tap your check-out day.' : `${fmt(range[0])} to ${fmt(range[1])}`}</p>
                <Calendar mode="range" selected={range} onChange={setRange} marks={(d) => cfg.pricing.holidays.some((h) => h.date === d)} />
                <p className="muted small">Orange dots are holidays (surcharge applies the night before, of and after).</p>
                <div className="row">
                  <label className="field">Check-in time<input type="time" value={bTimes.a} onChange={(e) => setBTimes({ ...bTimes, a: e.target.value })} /></label>
                  <label className="field">Check-out time<input type="time" value={bTimes.d} onChange={(e) => setBTimes({ ...bTimes, d: e.target.value })} /></label>
                </div>
                <p className="muted small">Pickup after {fmtTime(cfg.pricing.checkoutTime)} adds an extended-care fee.</p>
              </div>
            )}
            {svc.hikes && (
              <div className="card">
                <h3>{t.hike[0].toUpperCase() + t.hike.slice(1)} days</h3>
                <Calendar mode="multi" selected={hikeDates} onChange={setHikeDates} disabled={(d) => d > new Date(Date.now() + cfg.ops.hikeBookingWindowDays * 864e5).toISOString().slice(0, 10)} />
                <div className="grid g3" style={{ marginTop: 10 }}>
                  {(['am', 'pm', 'either'] as const).map((p) => (
                    <label key={p} className={`choice ${hikePref === p ? 'on' : ''}`}>
                      <input type="radio" name="pref" checked={hikePref === p} onChange={() => setHikePref(p)} />
                      <span>{p === 'am' ? `Morning only (${fmtTime(cfg.ops.hikeTimes.am)})` : p === 'pm' ? `Afternoon only (${fmtTime(cfg.ops.hikeTimes.pm)})` : 'Either is fine'}</span>
                    </label>
                  ))}
                </div>
                <p className="muted small">Flexible requests are placed in whichever group has room, and we'll tell you which.</p>
              </div>
            )}
          </div>
        )}

        {name === 'Add-ons' && (
          <div className="stack">
            {isOn(cfg, 'transport') && (svc.daycare || svc.boarding) && (
              <label className={`choice ${transport ? 'on' : ''}`}>
                <input type="checkbox" checked={transport} onChange={(e) => setTransport(e.target.checked)} />
                <div><strong>Request pickup and drop-off</strong><div className="muted small">Weekdays in {cfg.ops.transportTowns.join(', ')}, subject to van space. Weekend rides are approved manually.</div></div>
              </label>
            )}
            {isOn(cfg, 'treats') && (
              <div className="card">
                <h3>{t.treat}</h3>
                <div className="row">
                  {[0, 1, 2].map((n) => <label key={n} className={`choice ${treats === n ? 'on' : ''}`}><input type="radio" checked={treats === n} onChange={() => setTreats(n)} />{n === 0 ? 'None' : `${n} per ${t.pet} per day`}</label>)}
                </div>
              </div>
            )}
            <label className="field">Anything else we should know?<textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          </div>
        )}

        {name === 'Care check' && (
          <div className="stack">
            {petIds.map((pid) => {
              const p = data.pets.find((x) => x.id === pid)!;
              const c = care[pid] ?? { choice: 'same' as CareChoice, ...p.care };
              const set = (patch: Partial<typeof c>) => setCare({ ...care, [pid]: { ...c, ...patch } });
              return (
                <div key={pid} className="card">
                  <div className="pet" style={{ marginBottom: 8 }}><PetAvatar pet={p} sm /><h3 style={{ margin: 0 }}>Are {p.name}'s care instructions still correct?</h3></div>
                  <dl className="kv"><dt>Feeding</dt><dd>{p.care.feeding}</dd><dt>Medications</dt><dd>{p.care.medications}</dd></dl>
                  <div className="grid g3" style={{ marginTop: 10 }}>
                    {([['same', 'Yes, still correct'], ['once', 'Change for this booking only'], ['permanent', 'Update permanently']] as const).map(([v, l]) => (
                      <label key={v} className={`choice ${c.choice === v ? 'on' : ''}`}><input type="radio" checked={c.choice === v} onChange={() => set({ choice: v })} />{l}</label>
                    ))}
                  </div>
                  {c.choice !== 'same' && (
                    <div className="grid g2" style={{ marginTop: 10 }}>
                      <label className="field">Feeding<textarea value={c.feeding} onChange={(e) => set({ feeding: e.target.value })} /></label>
                      <label className="field">Medications<textarea value={c.medications} onChange={(e) => set({ medications: e.target.value })} /></label>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="card">
              <h3>Any significant behavior or health changes since the last visit?</h3>
              <div className="row">
                <label className={`choice ${changes === 'no' ? 'on' : ''}`}><input type="radio" checked={changes === 'no'} onChange={() => setChanges('no')} />No changes</label>
                <label className={`choice ${changes === 'yes' ? 'on' : ''}`}><input type="radio" checked={changes === 'yes'} onChange={() => setChanges('yes')} />Yes</label>
              </div>
              {changes === 'yes' && <textarea style={{ width: '100%', marginTop: 8 }} placeholder="Tell us what changed" value={changeText} onChange={(e) => setChangeText(e.target.value)} />}
            </div>
          </div>
        )}

        {name === 'Review' && (
          <div className="stack">
            <div className="row"><strong>If you submit now:</strong><StatusBadge status={ev.status} /></div>
            {ev.status === 'confirmed' && <p>Everything checks out, so this will be confirmed right away.</p>}
            <Reasons reasons={ev.reasons} />
            {ev.status === 'unavailable' && <p className="small">Go back to <button className="btn ghost sm" onClick={() => setStep(1)}>Dates</button> to pick another time.</p>}
            <label className="choice"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to the current terms and conditions (v{cfg.copy.termsVersion}).</label>
          </div>
        )}

        <hr />
        <div className="row between">
          <button className="btn" onClick={() => (step === 0 ? onDone() : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</button>
          {step < steps.length - 1
            ? <button className="btn primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</button>
            : <button className="btn accent" disabled={!canNext} onClick={submit}>{ev.status === 'confirmed' ? 'Book now' : ev.status === 'waitlisted' ? 'Join waitlist' : 'Send request'}</button>}
        </div>
      </div>

      <aside className="card sticky">
        <div className="row between"><h2 style={{ margin: 0 }}>Estimate</h2>{hasDates && <StatusBadge status={ev.status} />}</div>
        <p className="muted small">{household.ownerName} · {household.isReturning ? 'returning client' : 'new client'} rates</p>
        <EstimateView est={ev.estimate} note={cfg.copy.pricingNote} />
      </aside>
    </div>
  );
}
