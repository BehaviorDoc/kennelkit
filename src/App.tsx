import { useEffect, useState, type ReactElement } from 'react';
import { useStore, type Role } from './core/store';
import { isOn } from './core/tenant';
import { Logo } from './components/ui';
import { CustomerBook, CustomerBookings, CustomerHome, CustomerPets } from './views/customer/Customer';
import { AdminDashboard, AdminNewBooking, Approvals, Availability, Clients, Settings } from './views/admin/Admin';
import { DriverBoard } from './views/driver/DriverBoard';

type Tab = { id: string; label: string; render: (go: (t: string) => void) => ReactElement; when?: boolean };

export default function App() {
  const st = useStore();
  const cfg = st.config;
  const t = cfg.terms;
  const pending = st.data.bookings.filter((b) => b.status === 'pending' || b.status === 'waitlisted').length;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

  const tabs: Record<Role, Tab[]> = {
    customer: [
      { id: 'home', label: 'Home', render: (go) => <CustomerHome go={go} /> },
      { id: 'book', label: 'Book', render: (go) => <CustomerBook go={go} /> },
      { id: 'bookings', label: 'My bookings', render: () => <CustomerBookings /> },
      { id: 'pets', label: `My ${t.pets}`, render: () => <CustomerPets /> },
    ],
    admin: [
      { id: 'dashboard', label: 'Overview', render: (go) => <AdminDashboard go={go} /> },
      { id: 'approvals', label: `Requests${pending ? ` (${pending})` : ''}`, render: () => <Approvals /> },
      { id: 'new', label: 'New booking', render: (go) => <AdminNewBooking go={go} /> },
      { id: 'clients', label: `Clients & ${t.pets}`, render: () => <Clients /> },
      { id: 'availability', label: 'Availability', render: () => <Availability /> },
      { id: 'settings', label: 'Settings', render: () => <Settings /> },
    ],
    driver: [{ id: 'board', label: `${cap(t.hike)} board`, render: () => <DriverBoard /> }],
  };
  const roles: [Role, string][] = [['customer', 'Customer'], ['admin', cfg.demoPersonas.adminName], ...(isOn(cfg, 'driverBoard') ? [['driver', cfg.demoPersonas.driverName] as [Role, string]] : [])];
  const role = roles.some(([r]) => r === st.role) ? st.role : 'customer';
  const list = tabs[role].filter((x) => x.when !== false);
  const [tab, setTab] = useState(list[0].id);
  useEffect(() => { if (!list.some((x) => x.id === tab)) setTab(list[0].id); }, [role, tab]);
  const current = list.find((x) => x.id === tab) ?? list[0];
  const go = (id: string) => { setTab(id); window.scrollTo(0, 0); };

  return (
    <>
      <div className="demo-banner">Demo with fictional data and placeholder prices. Switch views at the top right: customer, {cfg.demoPersonas.adminName} (admin){isOn(cfg, 'driverBoard') ? `, ${cfg.demoPersonas.driverName} (driver)` : ''}.</div>
      <header className="topbar">
        <div className="topbar-in">
          <div className="brand"><Logo markup={cfg.brand.logo} />{cfg.brand.name}</div>
          <span className="small tagline" style={{ opacity: 0.8 }}>{cfg.brand.tagline}</span>
          <span className="spacer" />
          <div className="rolebar" role="tablist" aria-label="View as">
            {roles.map(([r, label]) => <button key={r} className={role === r ? 'on' : ''} onClick={() => { st.setRole(r); setTab(tabs[r][0].id); }}>{label}</button>)}
          </div>
        </div>
        <nav className="nav">{list.map((x) => <button key={x.id} className={x.id === current.id ? 'on' : ''} onClick={() => go(x.id)}>{x.label}</button>)}</nav>
      </header>
      <main className="page" key={`${role}-${current.id}-${st.tenantId}`}>{current.render(go)}</main>
      {st.toast && <div className="toast" role="status">{st.toast}</div>}
    </>
  );
}
