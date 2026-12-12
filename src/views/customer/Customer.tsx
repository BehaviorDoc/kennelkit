import { useState } from 'react';
import { useStore } from '../../core/store';
import { isOn } from '../../core/tenant';
import { addDays, fmt, fmtTime, money, today, weekday, weekdayFull } from '../../core/dates';
import type { Booking, Pet } from '../../core/types';
import { BookingWizard } from '../BookingWizard';
import { PetAvatar, Reasons, Section, StatusBadge } from '../../components/ui';
import { isLeashed } from '../../engine/hikes';

export function describe(b: Booking, hikeWord: string) {
  const parts: string[] = [];
  if (b.daycareDates.length) parts.push(`Daycare ${b.daycareDates.map(fmt).join(', ')}`);
  if (b.boarding) parts.push(`Boarding ${fmt(b.boarding.checkIn)} ${fmtTime(b.boarding.arrivalTime)} → ${fmt(b.boarding.checkOut)} ${fmtTime(b.boarding.departureTime)}`);
  if (b.hikes.length) parts.push(`${hikeWord[0].toUpperCase() + hikeWord.slice(1)} ${b.hikes.map((h) => `${fmt(h.date)} (${(b.hikeAssignments[`${h.date}|${b.petIds[0]}`] ?? h.pref).toUpperCase()})`).join(', ')}`);
  if (b.transport) parts.push('Transport requested');
  return parts;
}

const firstDate = (b: Booking) => [...b.daycareDates, b.boarding?.checkIn ?? '', ...b.hikes.map((h) => h.date)].filter(Boolean).sort()[0] ?? '';
const lastDate = (b: Booking) => [...b.daycareDates, b.boarding?.checkOut ?? '', ...b.hikes.map((h) => h.date)].filter(Boolean).sort().at(-1) ?? '';

export function BookingCard({ b, actions }: { b: Booking; actions?: React.ReactNode }) {
  const { data, config } = useStore();
  const pets = data.pets.filter((p) => b.petIds.includes(p.id));
  return (
    <div className="card">
      <div className="row between">
        <div className="row">{pets.map((p) => <PetAvatar key={p.id} pet={p} sm />)}<strong>{pets.map((p) => p.name).join(' & ')}</strong></div>
        <StatusBadge status={b.status} />
      </div>
      <ul style={{ margin: '8px 0', paddingLeft: 18 }}>{describe(b, config.terms.hike).map((x) => <li key={x}>{x}</li>)}</ul>
      {b.status !== 'confirmed' && b.status !== 'cancelled' && <Reasons reasons={b.reasons} />}
      {b.adminNote && <div className="note">Note from {config.terms.admin}: {b.adminNote}</div>}
      <div className="row between" style={{ marginTop: 8 }}>
        <span className="muted small">Estimate {money(b.estimateTotal)}</span>
        {actions}
      </div>
    </div>
  );
}

export function CustomerHome({ go }: { go: (tab: string) => void }) {
  const st = useStore();
  const { data, config: cfg } = st;
  const t = cfg.terms;
  const hh = data.households.find((h) => h.id === cfg.demoPersonas.customerHouseholdId)!;
  const pets = data.pets.filter((p) => p.householdId === hh.id);
  const mine = data.bookings.filter((b) => b.householdId === hh.id && lastDate(b) >= today() && !['cancelled', 'declined'].includes(b.status)).sort((a, b) => firstDate(a).localeCompare(firstDate(b)));
  const series = data.recurring.filter((r) => r.householdId === hh.id);
  const nextOf = (wd: number) => addDays(today(), (wd - weekday(today()) + 7) % 7 || 7);
  const expiring = isOn(cfg, 'vaccines') ? pets.flatMap((p) => p.vaccines.filter((v) => v.expires < addDays(today(), 30)).map((v) => ({ p, v }))) : [];

  return (
    <div className="stack">
      <div className="card" style={{ background: 'var(--tint)' }}>
        <h1>Hi {hh.ownerName.split(' ')[0]}!</h1>
        <p>{cfg.copy.welcome}</p>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" onClick={() => go('book')}>{isOn(cfg, 'hikes') ? `Book a stay or ${t.hike}` : 'Book a stay'}</button>
          <button className="btn" onClick={() => go('bookings')}>My bookings</button>
        </div>
      </div>

      {expiring.map(({ p, v }) => (
        <div key={p.id + v.name} className="reason"><span>💉</span><span>{p.name}'s {v.name} vaccine expires {fmt(v.expires)}. <button className="btn ghost sm" onClick={() => go('pets')}>Upload new record</button></span></div>
      ))}

      <div className="grid g2">
        <Section title="Coming up">
          {mine.length === 0 ? <p className="muted">Nothing booked yet.</p> : mine.slice(0, 4).map((b) => <BookingCard key={b.id} b={b} />)}
        </Section>

        {isOn(cfg, 'recurringHikes') && (
          <Section title={`Standing ${t.hikes}`}>
            {series.length === 0 && <p className="muted">No weekly {t.hikes} yet.</p>}
            {series.map((r) => {
              const pet = data.pets.find((p) => p.id === r.petId)!;
              const nxt = nextOf(r.weekday);
              const skipped = r.skips.includes(nxt);
              return (
                <div key={r.id} className="card">
                  <div className="row between">
                    <div className="pet"><PetAvatar pet={pet} sm /><div><strong>{weekdayFull(r.weekday)}s · {r.pref === 'either' ? 'AM or PM' : r.pref.toUpperCase()}</strong><div className="muted small">{pet.name} · {r.paused ? 'paused' : skipped ? `skipping ${fmt(nxt)}` : `next ${fmt(nxt)}`}</div></div></div>
                    {r.paused ? <span className="badge plain">Paused</span> : <span className="badge good">Seat held</span>}
                  </div>
                  <div className="row" style={{ marginTop: 8 }}>
                    {!r.paused && <button className="btn sm" onClick={() => { st.updateRecurring(r.id, { skips: skipped ? r.skips.filter((d) => d !== nxt) : [...r.skips, nxt] }); st.notify(skipped ? 'Back on for next week' : `Skipped ${fmt(nxt)}. Your regular seat stays yours.`); }}>{skipped ? 'Undo skip' : 'Skip next one'}</button>}
                    <button className="btn sm" onClick={() => st.updateRecurring(r.id, { paused: !r.paused })}>{r.paused ? 'Request resume' : 'Pause (vacation)'}</button>
                  </div>
                </div>
              );
            })}
          </Section>
        )}
      </div>

      <Section title={`Your ${t.pets}`} action={<button className="btn sm" onClick={() => go('pets')}>Manage</button>}>
        <div className="grid g3">{pets.map((p) => <div key={p.id} className="pet"><PetAvatar pet={p} /><div><strong>{p.name}</strong><div className="muted small">{p.breed}{isOn(cfg, 'hikes') && ` · ${isLeashed(p) ? 'on-leash' : 'off-leash'} ${t.hikes}`}</div></div></div>)}</div>
      </Section>
    </div>
  );
}

export function CustomerBookings() {
  const st = useStore();
  const hhId = st.config.demoPersonas.customerHouseholdId;
  const [showPast, setShowPast] = useState(false);
  const all = st.data.bookings.filter((b) => b.householdId === hhId).sort((a, b) => firstDate(b).localeCompare(firstDate(a)));
  const list = all.filter((b) => showPast || lastDate(b) >= today());
  return (
    <Section title="My bookings" action={<label className="row small"><input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} />Show past</label>}>
      {list.length === 0 && <p className="empty">No bookings to show.</p>}
      {list.map((b) => (
        <BookingCard key={b.id} b={b} actions={['confirmed', 'pending', 'waitlisted'].includes(b.status) && <button className="btn sm danger" onClick={() => st.cancel(b.id)}>Cancel</button>} />
      ))}
    </Section>
  );
}

export function CustomerPets() {
  const st = useStore();
  const { data, config: cfg } = st;
  const hhId = cfg.demoPersonas.customerHouseholdId;
  const pets = data.pets.filter((p) => p.householdId === hhId);
  const [sel, setSel] = useState(pets[0]?.id);
  const pet = pets.find((p) => p.id === sel);
  return (
    <div className="split">
      <div className="stack">
        {pet && <PetEditor key={pet.id} pet={pet} />}
      </div>
      <aside className="card">
        <h2>{cfg.terms.pets[0].toUpperCase() + cfg.terms.pets.slice(1)}</h2>
        {pets.map((p) => <button key={p.id} className={`choice ${p.id === sel ? 'on' : ''}`} style={{ width: '100%', marginBottom: 6 }} onClick={() => setSel(p.id)}><PetAvatar pet={p} sm />{p.name}</button>)}
        <button className="btn" style={{ width: '100%' }} onClick={() => {
          const id = `p${Date.now()}`;
          st.addPet({ id, householdId: hhId, name: `New ${cfg.terms.pet}`, breed: '', birthDate: today(), weightLbs: 0, sex: 'F', photo: '🐾', description: '', care: { feeding: '', medications: '' }, vaccines: [], ownerOffLeash: false, businessOffLeash: false, approval: 'pending_screening', internalNotes: [] });
          setSel(id);
          st.notify('Added. New pets go through screening before their first visit.');
        }}>+ Add a {cfg.terms.pet}</button>
      </aside>
    </div>
  );
}

function PetEditor({ pet }: { pet: Pet }) {
  const st = useStore();
  const cfg = st.config;
  const up = (patch: Partial<Pet>) => st.updatePet(pet.id, patch);
  const statusLabel = { approved: ['good', 'Approved'], pending_screening: ['warn', 'Screening in progress'], meet_and_greet: ['warn', 'Meet-and-greet needed'], do_not_book: ['warn', 'Please contact us'] }[pet.approval];
  return (
    <>
      <div className="card">
        <div className="row between"><div className="pet"><PetAvatar pet={pet} /><h1 style={{ margin: 0 }}>{pet.name}</h1></div><span className={`badge ${statusLabel[0]}`}>{statusLabel[1]}</span></div>
        <hr />
        <div className="grid g2">
          <label className="field">Name<input type="text" value={pet.name} onChange={(e) => up({ name: e.target.value })} /></label>
          <label className="field">Breed<input type="text" value={pet.breed} onChange={(e) => up({ breed: e.target.value })} /></label>
          <label className="field">Birth date<input type="date" value={pet.birthDate} onChange={(e) => up({ birthDate: e.target.value })} /></label>
          <label className="field">Weight (lbs)<input type="number" value={pet.weightLbs} onChange={(e) => up({ weightLbs: Number(e.target.value) })} /></label>
          <label className="field">Feeding<textarea value={pet.care.feeding} onChange={(e) => up({ care: { ...pet.care, feeding: e.target.value } })} /></label>
          <label className="field">Medications<textarea value={pet.care.medications} onChange={(e) => up({ care: { ...pet.care, medications: e.target.value } })} /></label>
        </div>
        {isOn(cfg, 'hikes') && (
          <label className="choice" style={{ marginTop: 10 }}>
            <input type="checkbox" checked={pet.ownerOffLeash} onChange={(e) => up({ ownerOffLeash: e.target.checked })} />
            <div><strong>I authorize off-leash {cfg.terms.hikes}</strong><div className="muted small">Our team also needs to approve off-leash time after getting to know {pet.name}. {pet.ownerOffLeash && !pet.businessOffLeash ? 'Not approved by staff yet.' : ''}</div></div>
          </label>
        )}
      </div>
      {isOn(cfg, 'vaccines') && (
        <div className="card">
          <h2>Vaccinations</h2>
          {cfg.ops.requiredVaccines.map((name) => {
            const v = pet.vaccines.find((x) => x.name === name);
            const soon = v && v.expires < addDays(today(), 30);
            return (
              <div key={name} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                <strong>{name}</strong>
                <span className="row">
                  {v ? <span className={`badge ${v.expires < today() ? 'bad' : soon ? 'warn' : 'good'}`}>expires {fmt(v.expires)}</span> : <span className="badge bad">missing</span>}
                  {v && !v.verified && <span className="badge plain">awaiting check</span>}
                </span>
              </div>
            );
          })}
          <label className="btn" style={{ marginTop: 10, display: 'inline-block' }}>
            Upload vet record
            <input type="file" hidden onChange={() => {
              const exp = addDays(today(), 365);
              up({ vaccines: cfg.ops.requiredVaccines.map((name) => ({ name, expires: exp, verified: false })) });
              st.notify('Uploaded. Staff will verify the dates before they count.');
            }} />
          </label>
          <p className="muted small">Uploading does not count as vaccinated until our team verifies the dates.</p>
        </div>
      )}
    </>
  );
}

export function CustomerBook({ go }: { go: (tab: string) => void }) {
  const { config } = useStore();
  return <BookingWizard householdId={config.demoPersonas.customerHouseholdId} createdBy="customer" onDone={() => go('home')} />;
}
