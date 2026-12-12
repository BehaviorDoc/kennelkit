// Everything that differs between client businesses lives in a TenantConfig.
// To launch a new client: copy a file in src/tenants/, change the values, register it.

import type { ISODate } from './types';

export type ModuleId =
  | 'daycare'
  | 'boarding'
  | 'hikes'
  | 'recurringHikes'
  | 'serviceZones'
  | 'transport'
  | 'treats'
  | 'autoConfirm'
  | 'waitlist'
  | 'vaccines'
  | 'internalNotes'
  | 'driverBoard';

export interface ModuleInfo {
  id: ModuleId;
  name: string;
  description: string;
  requires?: ModuleId[];
}

export const MODULES: ModuleInfo[] = [
  { id: 'daycare', name: 'Daycare', description: 'Book day stays by date with arrival and pickup times.' },
  { id: 'boarding', name: 'Boarding', description: 'Overnight stays with check-in and check-out.' },
  { id: 'hikes', name: 'Group outings', description: 'AM/PM group outings with virtual van seats and leash limits.' },
  { id: 'recurringHikes', name: 'Recurring outings', description: 'Standing weekly seats with skip and pause.', requires: ['hikes'] },
  { id: 'serviceZones', name: 'Service zones', description: 'Extended-area outings need a second booking in the zone.', requires: ['hikes'] },
  { id: 'transport', name: 'Transportation', description: 'Pickup and drop-off for daycare and boarding.' },
  { id: 'treats', name: 'Enrichment add-ons', description: 'Sell treats or add-ons per day.' },
  { id: 'autoConfirm', name: 'Auto-confirm', description: 'Confirm routine requests instantly. Off = every request is reviewed.' },
  { id: 'waitlist', name: 'Waitlist', description: 'Offer a waitlist when the house is full.' },
  { id: 'vaccines', name: 'Vaccine tracking', description: 'Track expiry per vaccine and flag bookings.' },
  { id: 'internalNotes', name: 'Private staff notes', description: 'Permanent, per-stay and daily notes customers never see.' },
  { id: 'driverBoard', name: 'Driver board', description: 'Mobile view for the outing driver.', requires: ['hikes'] },
];

export interface Brand {
  name: string;
  tagline: string;
  /** Inline SVG markup or an emoji. */
  logo: string;
  colors: {
    primary: string;
    primaryText: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    muted: string;
  };
  font: string;
  radius: number;
}

export interface Terms {
  pet: string;
  pets: string;
  hike: string;
  hikes: string;
  treat: string;
  admin: string;
  driver: string;
}

export interface ServiceRate {
  newClient: number;
  returning: number;
}

export interface Pricing {
  daycarePerDay: ServiceRate;
  boardingPerNight: ServiceRate;
  hikeOffLeash: ServiceRate;
  hikeLeashed: ServiceRate;
  privateHike: number;
  /** % off for each additional pet on the same day/night. */
  multiPetDiscountPct: number;
  puppyMaxMonths: number;
  puppySurcharge: number;
  holidaySurchargePerNight: number;
  holidays: { date: ISODate; name: string }[];
  /** Boarding pickup after this time adds the extended-care fee. */
  checkoutTime: string;
  extendedCareFee: number;
  transportPerTrip: number;
  treatPrice: number;
  /** Electronic payments (Venmo/Zelle) vs cash. Positive = electronic costs more. */
  electronicAdjustPct: number;
}

export interface Operations {
  houseCapacity: number;
  vanSeats: number;
  maxLeashedPerGroup: number;
  hours: { open: string; close: string };
  hikeTimes: { am: string; pm: string };
  zones: { id: string; name: string; towns: string[]; needsSecondBooking: boolean }[];
  transportWeekdaysOnly: boolean;
  transportTowns: string[];
  requiredVaccines: string[];
  hikeBookingWindowDays: number;
}

export interface TenantConfig {
  id: string;
  brand: Brand;
  terms: Terms;
  modules: Record<ModuleId, boolean>;
  pricing: Pricing;
  ops: Operations;
  copy: {
    welcome: string;
    termsVersion: string;
    pricingNote: string;
  };
  demoPersonas: { customerHouseholdId: string; adminName: string; driverName: string };
}

export function isOn(cfg: TenantConfig, id: ModuleId): boolean {
  if (!cfg.modules[id]) return false;
  const info = MODULES.find((m) => m.id === id);
  return (info?.requires ?? []).every((r) => isOn(cfg, r));
}

export function applyTheme(cfg: TenantConfig) {
  const r = document.documentElement.style;
  const c = cfg.brand.colors;
  r.setProperty('--primary', c.primary);
  r.setProperty('--primary-text', c.primaryText);
  r.setProperty('--accent', c.accent);
  r.setProperty('--bg', c.background);
  r.setProperty('--surface', c.surface);
  r.setProperty('--text', c.text);
  r.setProperty('--muted', c.muted);
  r.setProperty('--font', cfg.brand.font);
  r.setProperty('--radius', `${cfg.brand.radius}px`);
  document.title = `${cfg.brand.name} · Book`;
}
