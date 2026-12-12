// App state + actions. The demo persists to localStorage; a production build swaps
// this file's load/save for API calls to the database, keeping the same actions.
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { AppState, Booking, HikeGroup, HikeProgress, InternalNote, Pet, RecurringHike, AvailabilityBlock } from './types';
import type { TenantConfig, ModuleId } from './tenant';
import { applyTheme } from './tenant';
import { today } from './dates';
import { seed } from '../seed/demo';
import { TENANTS, DEFAULT_TENANT } from '../tenants';
import { evaluate, type Draft } from '../engine/evaluate';

export type Role = 'customer' | 'admin' | 'driver';

interface Full {
  tenantId: string;
  config: TenantConfig;
  data: AppState;
  role: Role;
  toast?: string;
}

type Action =
  | { type: 'role'; role: Role }
  | { type: 'tenant'; id: string }
  | { type: 'reset' }
  | { type: 'toast'; text?: string }
  | { type: 'config'; config: TenantConfig }
  | { type: 'module'; id: ModuleId; on: boolean }
  | { type: 'data'; fn: (d: AppState) => AppState };

const KEY = (t: string) => `kennelkit:${t}`;
const baseConfig = (id: string) => structuredClone(TENANTS.find((t) => t.id === id) ?? TENANTS[0]);

function load(tenantId: string): Full {
  try {
    const raw = localStorage.getItem(KEY(tenantId));
    if (raw) {
      const s = JSON.parse(raw) as Full;
      if (s.data && s.config) return { ...s, toast: undefined };
    }
  } catch {
    /* fall through to fresh seed */
  }
  return { tenantId, config: baseConfig(tenantId), data: seed(today()), role: 'customer' };
}

function reducer(s: Full, a: Action): Full {
  switch (a.type) {
    case 'role': return { ...s, role: a.role };
    case 'tenant': return { ...load(a.id), role: s.role };
    case 'reset': return { tenantId: s.tenantId, config: baseConfig(s.tenantId), data: seed(today()), role: s.role, toast: 'Demo data reset' };
    case 'toast': return { ...s, toast: a.text };
    case 'config': return { ...s, config: a.config };
    case 'module': return { ...s, config: { ...s.config, modules: { ...s.config.modules, [a.id]: a.on } } };
    case 'data': return { ...s, data: a.fn(s.data) };
  }
}

function initialTenant() {
  const q = new URLSearchParams(location.search).get('tenant');
  if (q && TENANTS.some((t) => t.id === q)) return q;
  return localStorage.getItem('kennelkit:tenant') ?? DEFAULT_TENANT;
}

const Ctx = createContext<ReturnType<typeof useBuild> | null>(null);

function useBuild() {
  const [s, dispatch] = useReducer(reducer, undefined, () => load(initialTenant()));
  useEffect(() => {
    localStorage.setItem(KEY(s.tenantId), JSON.stringify({ ...s, toast: undefined }));
    localStorage.setItem('kennelkit:tenant', s.tenantId);
  }, [s]);
  useEffect(() => applyTheme(s.config), [s.config]);
  useEffect(() => {
    if (!s.toast) return;
    const t = setTimeout(() => dispatch({ type: 'toast' }), 3500);
    return () => clearTimeout(t);
  }, [s.toast]);

  const data = (fn: (d: AppState) => AppState) => dispatch({ type: 'data', fn });
  const toast = (text: string) => dispatch({ type: 'toast', text });
  const updateBooking = (id: string, patch: Partial<Booking>) => data((d) => ({ ...d, bookings: d.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) }));

  const actions = useMemo(() => ({
    setRole: (role: Role) => dispatch({ type: 'role', role }),
    setTenant: (id: string) => dispatch({ type: 'tenant', id }),
    reset: () => dispatch({ type: 'reset' }),
    notify: toast,
    setConfig: (config: TenantConfig) => dispatch({ type: 'config', config }),
    setModule: (id: ModuleId, on: boolean) => dispatch({ type: 'module', id, on }),
    submit(draft: Draft & { notes: string; treatsPerDay: number }, createdBy: Booking['createdBy']) {
      const ev = evaluate(draft, s.data, s.config);
      if (ev.status === 'unavailable') return ev;
      const b: Booking = {
        ...draft, id: `b${Date.now()}`, status: ev.status, reasons: ev.reasons, hikeAssignments: ev.hikeAssignments,
        estimateTotal: ev.estimate.cashTotal, createdAt: new Date().toISOString(), createdBy,
      };
      data((d) => ({ ...d, bookings: [...d.bookings, b] }));
      return ev;
    },
    approve(id: string, note?: string) {
      const b = s.data.bookings.find((x) => x.id === id);
      if (!b) return;
      // Re-run the engine for group assignments; staff approval overrides review reasons.
      const ev = evaluate(b, s.data, s.config, id);
      updateBooking(id, { status: 'confirmed', hikeAssignments: { ...ev.hikeAssignments, ...b.hikeAssignments }, adminNote: note });
      toast('Booking confirmed. Customer notified by email.');
    },
    decline(id: string, note?: string) { updateBooking(id, { status: 'declined', adminNote: note }); toast('Declined. Customer notified with your note.'); },
    cancel(id: string) { updateBooking(id, { status: 'cancelled' }); toast('Booking cancelled.'); },
    updatePet(id: string, patch: Partial<Pet>) { data((d) => ({ ...d, pets: d.pets.map((p) => (p.id === id ? { ...p, ...patch } : p)) })); },
    addPet(p: Pet) { data((d) => ({ ...d, pets: [...d.pets, p] })); },
    addNote(petId: string, note: InternalNote) { data((d) => ({ ...d, pets: d.pets.map((p) => (p.id === petId ? { ...p, internalNotes: [note, ...p.internalNotes] } : p)) })); },
    updateRecurring(id: string, patch: Partial<RecurringHike>) { data((d) => ({ ...d, recurring: d.recurring.map((r) => (r.id === id ? { ...r, ...patch } : r)) })); },
    addRecurring(r: RecurringHike) { data((d) => ({ ...d, recurring: [...d.recurring, r] })); },
    addBlock(b: AvailabilityBlock) { data((d) => ({ ...d, blocks: [...d.blocks, b] })); },
    removeBlock(id: string) { data((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) })); },
    setHikeProgress(key: string, p: HikeProgress) { data((d) => ({ ...d, hikeProgress: { ...d.hikeProgress, [key]: p } })); },
    setHikeOverride(key: string, g: HikeGroup | 'removed' | null) {
      data((d) => {
        const o = { ...d.hikeOverrides };
        if (g === null) delete o[key]; else o[key] = g;
        return { ...d, hikeOverrides: o };
      });
    },
  }), [s]);

  return { ...s, ...actions };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const v = useBuild();
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside provider');
  return v;
}
