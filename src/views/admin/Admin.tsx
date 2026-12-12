import { useState } from 'react';
import { useStore } from '../../core/store';
import { isOn, MODULES, type TenantConfig } from '../../core/tenant';
import { addDays, fmt, fmtTime, money, today } from '../../core/dates';
import type { ApprovalStatus, BlockRule, Pet } from '../../core/types';
import { occupancy } from '../../engine/evaluate';
import { existingDemand, planGroups } from '../../engine/hikes';
import { BookingWizard } from '../BookingWizard';
import { BookingCard } from '../customer/Customer';
import { PetAvatar, Section, Switch } from '../../components/ui';
import { TENANTS } from '../../tenants';

export function AdminDashboard({ go }: { go: (t: string) => void }) {
  const { data, config: cfg } = useStore();
  const t = cfg.terms;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i));
  const queue = data.bookings.filter((b) => b.status === 'pending' || b.status === 'waitlisted');
  return (
    <div className="stack">
      <div className="grid g3">
        <div className="card"><div className="muted small">Waiting on you</div><h1 style={{ margin: 0 }}>{queue.length}</h1><button className="btn sm primary" onClick={() => go('approvals')}>Review requests</button></div>
        <div className="card"><div className="muted small">In care today</div><h1 style={{ margin: 0 }}>{occupancy(data, today()).size} / {cfg.ops.houseCapacity}</h1><span className="muted small">{t.pets} at the house</span></div>
        <div className="card"><div className="muted small">Vaccines expiring in 30 days</div><h1 style={{ margin: 0 }}>{data.pets.reduce((n, p) => n + p.vaccines.filter((v) => v.expires < addDays(today(), 30)).length, 0)}</h1><span className="muted small">reminders go out automatically</span></div>
      </div>
      <Section title="Next two weeks">
        <table className="est"><tbody>
          <tr className="muted small"><td>Date</td><td>House</td>{isOn(cfg, 'hikes') && <><td>AM van</td><td>PM van</td></>}</tr>
          {days.map((d) => {
            const occ = occupancy(data, d).size;
            const pct = occ / cfg.ops.houseCapacity;
            const plan = isOn(cfg, 'hikes') ? planGroups(existingDemand(data, cfg, d), cfg) : null;
            const blocks = data.blocks.filter((b) => d >= b.from && d <= b.to);
            return (
              <tr key={d}>
                <td style={{ width: 150 }}><strong>{fmt(d)}</strong>{blocks.map((b) => <div key={b.id} className="small muted">⛔ {b.label}</div>)}</td>
                <td><div className="row"><div className={`bar ${pct >= 1 ? 'full' : pct >= 0.85 ? 'near' : ''}`} style={{ width: 140 }}><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div><span className="small">{occ}/{cfg.ops.houseCapacity}</span></div></td>
                {plan && (['am', 'pm'] as const).map((g) => <td key={g} className="small">{plan[g].length}/{cfg.ops.vanSeats} <span className="muted">· {plan[g].filter((x) => x.leashed).length}/{cfg.ops.maxLeashedPerGroup} leashed</span></td>)}
              </tr>
            );
          })}
        </tbody></table>
      </Section>
    </div>
  );
}

export function Approvals() {
  const st = useStore();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const queue = st.data.bookings.filter((b) => b.status === 'pending' || b.status === 'waitlisted').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <Section title={`Requests to review (${queue.length})`}>
      {queue.length === 0 && <p className="empty">All caught up. 🎉</p>}
      {queue.map((b) => {
        const hh = st.data.households.find((h) => h.id === b.householdId)!;
        return (
          <div key={b.id} style={{ marginBottom: 14 }}>
            <div className="small muted" style={{ marginBottom: 4 }}>{hh.ownerName} · {hh.town} · {hh.isReturning ? 'returning' : 'new client'} · via {b.createdBy}</div>
            <BookingCard b={b} actions={
              <div className="row">
                <input type="text" placeholder="Note to customer (optional)" value={notes[b.id] ?? ''} onChange={(e) => setNotes({ ...notes, [b.id]: e.target.value })} />
                <button className="btn sm danger" onClick={() => st.decline(b.id, notes[b.id])}>Decline</button>
                <button className="btn sm primary" onClick={() => st.approve(b.id, notes[b.id])}>Approve</button>
              </div>
            } />
          </div>
        );
      })}
      <p className="muted small">Reasons stay on the booking after you decide, so you can always see why it was not automatic.</p>
    </Section>
  );
}

export function Clients() {
  const st = useStore();
  const { data, config: cfg } = st;
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string>(data.pets[0].id);
  const pets = data.pets.filter((p) => `${p.name} ${data.households.find((h) => h.id === p.householdId)?.ownerName}`.toLowerCase().includes(q.toLowerCase()));
  const pet = data.pets.find((p) => p.id === sel)!;
  return (
    <div className="split">
      <PetAdmin key={pet.id} pet={pet} />
      <aside className="card">
        <input type="text" placeholder={`Search ${cfg.terms.pets} or owners`} value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
        <div style={{ maxHeight: 520, overflow: 'auto' }}>
          {pets.map((p) => {
            const hh = data.households.find((h) => h.id === p.householdId)!;
            return <button key={p.id} className={`choice ${p.id === sel ? 'on' : ''}`} style={{ width: '100%', marginBottom: 4 }} onClick={() => setSel(p.id)}><PetAvatar pet={p} sm /><span style={{ textAlign: 'left' }}><strong>{p.name}</strong><div className="small muted">{hh.ownerName}</div></span></button>;
          })}
        </div>
      </aside>
    </div>
  );
}

function PetAdmin({ pet }: { pet: Pet }) {
  const st = useStore();
  const { data, config: cfg } = st;
  const hh = data.households.find((h) => h.id === pet.householdId)!;
  const [note, setNote] = useState('');
  const [kind, setKind] = useState<'permanent' | 'stay' | 'daily'>('permanent');
  return (
    <div className="stack">
      <div className="card">
        <div className="pet"><PetAvatar pet={pet} /><div><h1 style={{ margin: 0 }}>{pet.name}</h1><div className="muted">{pet.breed} · {pet.weightLbs} lbs · {hh.ownerName}, {hh.town}</div></div></div>
        <hr />
        <div className="grid g2">
          <label className="field">Approval status
            <select value={pet.approval} onChange={(e) => st.updatePet(pet.id, { approval: e.target.value as ApprovalStatus })}>
              <option value="approved">Approved</option><option value="pending_screening">Screening</option><option value="meet_and_greet">Meet-and-greet required</option><option value="do_not_book">Do not auto-book</option>
            </select>
          </label>
          {isOn(cfg, 'hikes') && (
            <div>
              <div className="field">Off-leash</div>
              <div className="small">Owner: <strong>{pet.ownerOffLeash ? 'authorized' : 'refused'}</strong></div>
              <label className="row small"><input type="checkbox" checked={pet.businessOffLeash} disabled={!pet.ownerOffLeash} onChange={(e) => st.updatePet(pet.id, { businessOffLeash: e.target.checked })} />Staff approve off-leash</label>
              <div className="small">Effective: <strong>{pet.ownerOffLeash && pet.businessOffLeash ? 'off leash' : 'on leash (uses a leashed spot)'}</strong></div>
            </div>
          )}
        </div>
        <dl className="kv" style={{ marginTop: 10 }}><dt>Feeding</dt><dd>{pet.care.feeding}</dd><dt>Medications</dt><dd>{pet.care.medications}</dd>{hh.homeAccess && <><dt>Home access</dt><dd>{hh.homeAccess}</dd></>}<dt>Phone</dt><dd>{hh.phone}</dd></dl>
      </div>
      {isOn(cfg, 'internalNotes') && (
        <div className="card">
          <h2>Private staff notes <span className="badge plain">never shown to customers</span></h2>
          <div className="row" style={{ marginBottom: 8 }}>
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}><option value="permanent">Permanent</option><option value="stay">This stay</option><option value="daily">Daily observation</option></select>
            <input type="text" style={{ flex: 1 }} placeholder="e.g. Guards toys, feed separately" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn primary" disabled={!note} onClick={() => { st.addNote(pet.id, { id: `n${Date.now()}`, kind, text: note, author: cfg.demoPersonas.adminName, date: today() }); setNote(''); }}>Add</button>
          </div>
          {pet.internalNotes.length === 0 && <p className="muted small">No notes yet.</p>}
          {pet.internalNotes.map((n) => <div key={n.id} className="note"><span className="badge plain">{n.kind}</span> {n.text} <span className="muted small">· {n.author}, {fmt(n.date)}</span></div>)}
        </div>
      )}
      {isOn(cfg, 'vaccines') && (
        <div className="card">
          <h2>Vaccines</h2>
          {pet.vaccines.length === 0 && <p className="muted">No records uploaded.</p>}
          {pet.vaccines.map((v, i) => (
            <div key={v.name} className="row between" style={{ padding: '6px 0' }}>
              <strong>{v.name}</strong>
              <span className="row">
                <input type="date" value={v.expires} onChange={(e) => st.updatePet(pet.id, { vaccines: pet.vaccines.map((x, j) => (j === i ? { ...x, expires: e.target.value } : x)) })} />
                {v.verified ? <span className="badge good">verified</span> : <button className="btn sm primary" onClick={() => st.updatePet(pet.id, { vaccines: pet.vaccines.map((x, j) => (j === i ? { ...x, verified: true } : x)) })}>Verify</button>}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const RULES: [BlockRule, string][] = [
  ['closed', 'Closed (no bookings)'], ['no_dropoff_pickup', 'No drop-offs/pickups during hours'], ['returning_only', 'Returning clients only'],
  ['locals_only', 'Locals only'], ['boarding_only', 'Boarding only'], ['no_new_daycare', 'No new-client daycare'], ['no_hikes', 'No outings'],
];

export function Availability() {
  const st = useStore();
  const [f, setF] = useState({ from: today(), to: today(), rule: 'closed' as BlockRule, startTime: '12:00', endTime: '15:00', label: '' });
  return (
    <div className="grid g2">
      <Section title="Restrictions">
        {st.data.blocks.length === 0 && <p className="muted">None.</p>}
        {st.data.blocks.map((b) => (
          <div key={b.id} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
            <div><strong>{b.label}</strong><div className="small muted">{fmt(b.from)}{b.to !== b.from && ` – ${fmt(b.to)}`} · {RULES.find((r) => r[0] === b.rule)?.[1]}{b.rule === 'no_dropoff_pickup' && ` ${fmtTime(b.startTime!)}–${fmtTime(b.endTime!)}`}</div></div>
            <button className="btn sm danger" onClick={() => st.removeBlock(b.id)}>Remove</button>
          </div>
        ))}
        <p className="muted small" style={{ marginTop: 8 }}>These replace the calendar blocks your automations read today. Customers see the reason and can pick another time.</p>
      </Section>
      <Section title="Add a restriction">
        <div className="stack">
          <label className="field">Label<input type="text" value={f.label} placeholder="e.g. Family wedding" onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
          <div className="row"><label className="field">From<input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label><label className="field">To<input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label></div>
          <label className="field">Rule<select value={f.rule} onChange={(e) => setF({ ...f, rule: e.target.value as BlockRule })}>{RULES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {f.rule === 'no_dropoff_pickup' && <div className="row"><label className="field">From<input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></label><label className="field">Until<input type="time" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></label></div>}
          <button className="btn primary" disabled={!f.label} onClick={() => { st.addBlock({ id: `k${Date.now()}`, ...f }); st.notify('Restriction added'); setF({ ...f, label: '' }); }}>Add</button>
        </div>
      </Section>
    </div>
  );
}

export function AdminNewBooking({ go }: { go: (t: string) => void }) {
  return <BookingWizard createdBy="admin" onDone={() => go('dashboard')} />;
}

export function Settings() {
  const st = useStore();
  const cfg = st.config;
  const set = (fn: (c: TenantConfig) => void) => { const c = structuredClone(cfg); fn(c); st.setConfig(c); };
  const num = (v: string) => Number(v) || 0;
  const p = cfg.pricing;
  const rate = (label: string, key: 'daycarePerDay' | 'boardingPerNight' | 'hikeOffLeash' | 'hikeLeashed') => (
    <tr><td>{label}</td>
      <td><input type="number" style={{ width: 80 }} value={p[key].newClient} onChange={(e) => set((c) => { c.pricing[key].newClient = num(e.target.value); })} /></td>
      <td><input type="number" style={{ width: 80 }} value={p[key].returning} onChange={(e) => set((c) => { c.pricing[key].returning = num(e.target.value); })} /></td></tr>
  );
  const field = (label: string, value: number, fn: (c: TenantConfig, v: number) => void) => (
    <label className="field">{label}<input type="number" value={value} onChange={(e) => set((c) => fn(c, num(e.target.value)))} /></label>
  );
  return (
    <div className="stack">
      <Section title="Brand" action={
        <label className="row small">Client skin
          <select value={st.tenantId} onChange={(e) => st.setTenant(e.target.value)}>{TENANTS.map((t) => <option key={t.id} value={t.id}>{t.brand.name}</option>)}</select>
        </label>}>
        <div className="grid g3">
          <label className="field">Business name<input type="text" value={cfg.brand.name} onChange={(e) => set((c) => { c.brand.name = e.target.value; })} /></label>
          <label className="field">Tagline<input type="text" value={cfg.brand.tagline} onChange={(e) => set((c) => { c.brand.tagline = e.target.value; })} /></label>
          <label className="field">Corner radius<input type="number" value={cfg.brand.radius} onChange={(e) => set((c) => { c.brand.radius = num(e.target.value); })} /></label>
          {(['primary', 'accent', 'background'] as const).map((k) => (
            <label key={k} className="field">{k[0].toUpperCase() + k.slice(1)} color<input type="color" value={cfg.brand.colors[k]} onChange={(e) => set((c) => { c.brand.colors[k] = e.target.value; })} style={{ width: '100%', height: 38 }} /></label>
          ))}
        </div>
      </Section>

      <Section title="Features for this client">
        <div className="grid g2">
          {MODULES.map((m) => (
            <div key={m.id} className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <Switch on={cfg.modules[m.id]} onChange={(v) => st.setModule(m.id, v)} label={m.name} />
              <div><strong>{m.name}</strong>{m.requires && !isOn(cfg, m.requires[0]) && cfg.modules[m.id] && <span className="badge plain"> needs {m.requires.join(', ')}</span>}<div className="small muted">{m.description}</div></div>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid g2">
        <Section title="Prices">
          <table className="est"><tbody>
            <tr className="muted small"><td /><td>New client</td><td>Returning</td></tr>
            {rate('Daycare / day', 'daycarePerDay')}
            {rate('Boarding / night', 'boardingPerNight')}
            {isOn(cfg, 'hikes') && rate(`Group ${cfg.terms.hike}, off leash`, 'hikeOffLeash')}
            {isOn(cfg, 'hikes') && rate(`Group ${cfg.terms.hike}, on leash`, 'hikeLeashed')}
          </tbody></table>
          <div className="grid g2" style={{ marginTop: 10 }}>
            {field('Extra pet discount %', p.multiPetDiscountPct, (c, v) => { c.pricing.multiPetDiscountPct = v; })}
            {field('Puppy surcharge $', p.puppySurcharge, (c, v) => { c.pricing.puppySurcharge = v; })}
            {field('Holiday surcharge $ / night', p.holidaySurchargePerNight, (c, v) => { c.pricing.holidaySurchargePerNight = v; })}
            {field('Extended care fee $', p.extendedCareFee, (c, v) => { c.pricing.extendedCareFee = v; })}
            {field('Transport $ / trip', p.transportPerTrip, (c, v) => { c.pricing.transportPerTrip = v; })}
            {field(`${cfg.terms.treat} $ each`, p.treatPrice, (c, v) => { c.pricing.treatPrice = v; })}
            {field('Venmo/Zelle adjustment %', p.electronicAdjustPct, (c, v) => { c.pricing.electronicAdjustPct = v; })}
          </div>
          <p className="muted small">Example: 2 returning dogs, 1 daycare day = {money(p.daycarePerDay.returning * (2 - p.multiPetDiscountPct / 100))}</p>
        </Section>
        <Section title="Capacity and rules">
          <div className="grid g2">
            {field('House capacity', cfg.ops.houseCapacity, (c, v) => { c.ops.houseCapacity = v; })}
            {field('Van seats per group', cfg.ops.vanSeats, (c, v) => { c.ops.vanSeats = v; })}
            {field('Leashed spots per group', cfg.ops.maxLeashedPerGroup, (c, v) => { c.ops.maxLeashedPerGroup = v; })}
            {field('Outing booking window (days)', cfg.ops.hikeBookingWindowDays, (c, v) => { c.ops.hikeBookingWindowDays = v; })}
          </div>
          {isOn(cfg, 'serviceZones') && (
            <>
              <h3 style={{ marginTop: 12 }}>Service zones</h3>
              {cfg.ops.zones.map((z, i) => (
                <div key={z.id} className="small" style={{ marginBottom: 6 }}>
                  <strong>{z.name}</strong>: <input type="text" style={{ width: '100%' }} value={z.towns.join(', ')} onChange={(e) => set((c) => { c.ops.zones[i].towns = e.target.value.split(',').map((s) => s.trim()).filter(Boolean); })} />
                  <label className="row"><input type="checkbox" checked={z.needsSecondBooking} onChange={(e) => set((c) => { c.ops.zones[i].needsSecondBooking = e.target.checked; })} />Needs a second booking in the zone for the group rate</label>
                </div>
              ))}
            </>
          )}
          <h3 style={{ marginTop: 12 }}>Holidays</h3>
          <p className="small">{p.holidays.map((h) => `${h.name} (${fmt(h.date)})`).join(' · ')}</p>
        </Section>
      </div>
      <div className="row"><button className="btn danger" onClick={() => st.reset()}>Reset demo data and settings</button></div>
    </div>
  );
}
