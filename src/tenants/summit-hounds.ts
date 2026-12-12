import type { TenantConfig } from '../core/tenant';
import { pawsAndPlay } from './paws-and-play';

// A second, fictional client to show the same base reskinned with different modules on:
// a city daycare with no outings, no zones, no transport.
export const summitHounds: TenantConfig = {
  ...pawsAndPlay,
  id: 'summit-hounds',
  brand: {
    name: 'Summit Hounds',
    tagline: 'Daycare and overnight stays, downtown',
    logo: `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M4 54 L24 18 L34 34 L42 24 L60 54 Z"/><circle cx="48" cy="14" r="5"/></svg>`,
    colors: {
      primary: '#3b3f8f',
      primaryText: '#ffffff',
      accent: '#14a39a',
      background: '#f2f4fa',
      surface: '#ffffff',
      text: '#1b1d3a',
      muted: '#5e6285',
    },
    font: `'Inter', 'Segoe UI', system-ui, sans-serif`,
    radius: 6,
  },
  terms: { ...pawsAndPlay.terms, hike: 'adventure', hikes: 'adventures', treat: 'Puzzle toys', admin: 'the front desk', driver: 'the driver' },
  modules: {
    ...pawsAndPlay.modules,
    hikes: false,
    recurringHikes: false,
    serviceZones: false,
    transport: false,
    driverBoard: false,
  },
  pricing: { ...pawsAndPlay.pricing, daycarePerDay: { newClient: 55, returning: 50 }, boardingPerNight: { newClient: 85, returning: 80 }, electronicAdjustPct: 0 },
  demoPersonas: { customerHouseholdId: 'h1', adminName: 'Front desk', driverName: 'Driver' },
  copy: {
    welcome: 'Good to see you. Pick dates and we will hold a spot.',
    termsVersion: '1.0',
    pricingNote: 'Estimate only. Pay at check-in.',
  },
};
