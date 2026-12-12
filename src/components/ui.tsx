import { useState, type ReactNode } from 'react';
import { addDays, fmt, money, toDate, today, weekday } from '../core/dates';
import type { Estimate } from '../engine/pricing';
import type { BookingStatus, ISODate, Pet, Reason } from '../core/types';

export const Logo = ({ markup }: { markup: string }) =>
  markup.trim().startsWith('<') ? <span className="logo" dangerouslySetInnerHTML={{ __html: markup }} /> : <span className="logo">{markup}</span>;

export function StatusBadge({ status }: { status: BookingStatus | 'unavailable' }) {
  const m: Record<string, [string, string]> = {
    confirmed: ['good', 'Confirmed'], pending: ['warn', 'Awaiting approval'], waitlisted: ['warn', 'Waitlisted'],
    declined: ['bad', 'Declined'], cancelled: ['plain', 'Cancelled'], unavailable: ['bad', 'Unavailable'],
  };
  const [cls, label] = m[status];
  return <span className={`badge ${cls}`}>{label}</span>;
}

export function Reasons({ reasons }: { reasons: Reason[] }) {
  if (!reasons.length) return null;
  const icon = { approval: '⏳', waitlist: '📋', unavailable: '⛔' };
  return <div>{reasons.map((r, i) => <div key={i} className={`reason ${r.kind}`}><span>{icon[r.kind]}</span><span>{r.message}</span></div>)}</div>;
}

export function EstimateView({ est, note }: { est: Estimate; note?: string }) {
  if (!est.lines.length) return <p className="muted small">Pick services to see your estimate.</p>;
  return (
    <div>
      <table className="est"><tbody>
        {est.lines.map((l, i) => (
          <tr key={i}><td>{l.label}{l.qty > 1 && <span className="muted"> × {l.qty}</span>}</td><td className="amt">{money(l.amount)}</td></tr>
        ))}
        <tr className="total"><td>Cash total</td><td className="amt">{money(est.cashTotal)}</td></tr>
        {est.electronicTotal !== est.cashTotal && <tr><td className="muted">Venmo / Zelle total</td><td className="amt muted">{money(est.electronicTotal)}</td></tr>}
      </tbody></table>
      {note && <p className="muted small" style={{ marginTop: 8 }}>{note}</p>}
    </div>
  );
}

export const PetAvatar = ({ pet, sm }: { pet: Pet; sm?: boolean }) =>
  pet.photo.startsWith('http') || pet.photo.startsWith('data:')
    ? <img className={`avatar ${sm ? 'sm' : ''}`} src={pet.photo} alt={pet.name} style={{ objectFit: 'cover' }} />
    : <span className={`avatar ${sm ? 'sm' : ''}`} aria-hidden>{pet.photo}</span>;

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="switch" title={label}><input type="checkbox" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} /><span /></label>;
}

/** Month calendar. mode 'multi' toggles dates, 'range' picks start/end. */
export function Calendar(props: {
  mode: 'multi' | 'range' | 'single';
  selected: ISODate[];
  onChange: (d: ISODate[]) => void;
  marks?: (d: ISODate) => boolean;
  disabled?: (d: ISODate) => boolean;
}) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const first = `${month}-01`;
  const start = addDays(first, -weekday(first));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const label = toDate(first).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shift = (n: number) => { const d = toDate(first); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const [a, b] = props.selected;
  const click = (d: ISODate) => {
    if (props.mode === 'single') return props.onChange([d]);
    if (props.mode === 'multi') return props.onChange(props.selected.includes(d) ? props.selected.filter((x) => x !== d) : [...props.selected, d].sort());
    if (!a || b || d <= a) return props.onChange([d]);
    props.onChange([a, d]);
  };
  return (
    <div>
      <div className="row between" style={{ marginBottom: 6 }}>
        <button className="btn ghost sm" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <strong>{label}</strong>
        <button className="btn ghost sm" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <div className="cal">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="dow">{d}</div>)}
        {cells.map((d) => {
          const on = props.selected.includes(d);
          const inRange = props.mode === 'range' && a && b && d > a && d < b;
          const off = d < today() || props.disabled?.(d);
          return (
            <button key={d} disabled={off} className={on ? 'on' : inRange ? 'range' : ''} style={{ opacity: d.slice(0, 7) !== month && !off ? 0.5 : undefined }} onClick={() => click(d)} aria-label={fmt(d)}>
              {Number(d.slice(8))}{props.marks?.(d) && <span className="dot" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="card">
    <div className="row between" style={{ marginBottom: 10 }}><h2 style={{ margin: 0 }}>{title}</h2>{action}</div>
    {children}
  </section>
);
