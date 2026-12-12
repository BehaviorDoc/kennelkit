// Fictional demo data. No real customer records are used in development.
import { addDays, weekday } from '../core/dates';
import type { AppState, Booking, Household, ISODate, Pet, VaccineRecord } from '../core/types';

const vax = (exp: ISODate, verified = true): VaccineRecord[] => [
  { name: 'Rabies', expires: exp, verified },
  { name: 'DHPP', expires: exp, verified },
  { name: 'Bordetella', expires: exp, verified },
];

/** Next date on or after `from` with the given weekday. */
const nextWd = (from: ISODate, wd: number) => addDays(from, (wd - weekday(from) + 7) % 7);

export function seed(today: ISODate): AppState {
  const households: Household[] = [
    { id: 'h1', ownerName: 'Sarah Kim', altOwnerName: 'Daniel Kim', email: 'sarah@example.com', phone: '(970) 555-0141', address: '412 Riverview Dr', town: 'Glenwood Springs', isReturning: true, emergencyContact: 'Ana Kim (970) 555-0199', homeAccess: 'Side gate code 2468, leashes on hook by door' },
    { id: 'h2', ownerName: 'Tom Alvarez', email: 'tom@example.com', phone: '(970) 555-0175', address: '88 Prince Creek Rd', town: 'Carbondale', isReturning: true, homeAccess: 'Garage keypad 1357' },
    { id: 'h3', ownerName: 'Priya Shah', email: 'priya@example.com', phone: '(970) 555-0112', address: '19 Willits Ln', town: 'El Jebel', isReturning: true, specialRatePct: 10, homeAccess: 'Key under blue pot' },
    { id: 'h4', ownerName: 'Megan Ross', email: 'megan@example.com', phone: '(970) 555-0133', address: '7 Cedar Ct', town: 'Glenwood Springs', isReturning: false },
    { id: 'h5', ownerName: 'Luis Ortega', email: 'luis@example.com', phone: '(970) 555-0188', address: '230 Two Rivers Rd', town: 'Basalt', isReturning: true },
    { id: 'h6', ownerName: 'Jen & Chris Park', email: 'jen@example.com', phone: '(970) 555-0164', address: '55 Blake Ave', town: 'Glenwood Springs', isReturning: true, homeAccess: 'Front door code 9090' },
  ];
  const fillerTowns = ['Glenwood Springs', 'Glenwood Springs', 'Carbondale', 'New Castle', 'Glenwood Springs', 'Silt', 'Glenwood Springs', 'Glenwood Springs'];
  fillerTowns.forEach((town, i) =>
    households.push({ id: `hf${i}`, ownerName: ['Ava Lee', 'Ben Carter', 'Cora Diaz', 'Drew Fox', 'Ella Gray', 'Finn Hart', 'Gia Ivers', 'Hank Jules'][i], email: `client${i}@example.com`, phone: '(970) 555-0100', address: `${100 + i} Main St`, town, isReturning: true }),
  );

  const pet = (p: Partial<Pet> & Pick<Pet, 'id' | 'householdId' | 'name' | 'breed'>): Pet => ({
    birthDate: '2021-05-01', weightLbs: 50, sex: 'F', photo: '🐕', description: '', care: { feeding: '1 cup kibble AM and PM', medications: 'None' },
    vaccines: vax(addDays(today, 240)), ownerOffLeash: true, businessOffLeash: true, approval: 'approved', internalNotes: [], ...p,
  });

  const pets: Pet[] = [
    pet({ id: 'p1', householdId: 'h1', name: 'Bella', breed: 'Labrador mix', photo: '🦮', sex: 'F', weightLbs: 58, description: 'Yellow lab mix, white chest blaze', care: { feeding: 'Breakfast: 1 cup kibble\nDinner: 1 cup kibble + salmon oil', medications: 'None' },
      internalNotes: [{ id: 'n1', kind: 'permanent', text: 'Feed separately from Moose, guards her bowl.', author: 'Marie', date: '2026-08-14' }] }),
    pet({ id: 'p2', householdId: 'h1', name: 'Moose', breed: 'Bernese mountain dog', photo: '🐕', sex: 'M', weightLbs: 96, birthDate: '2026-04-20', description: 'Big fluffy puppy, red collar', businessOffLeash: false,
      care: { feeding: '2 cups puppy food, 3 meals', medications: 'Joint chew with dinner' },
      internalNotes: [{ id: 'n2', kind: 'permanent', text: 'Not yet approved off leash. Recall still unreliable near water.', author: 'Loki', date: '2026-11-02' }] }),
    pet({ id: 'p3', householdId: 'h2', name: 'Juniper', breed: 'Australian shepherd', photo: '🐕‍🦺', description: 'Blue merle, one blue eye' }),
    pet({ id: 'p4', householdId: 'h3', name: 'Chai', breed: 'Vizsla', photo: '🐕', description: 'Rust coat, very fast' }),
    pet({ id: 'p5', householdId: 'h4', name: 'Pepper', breed: 'Border collie', photo: '🐕', approval: 'pending_screening', vaccines: vax(addDays(today, 300), false), description: 'Black and white, shy at first' }),
    pet({ id: 'p6', householdId: 'h5', name: 'Otis', breed: 'Boxer', photo: '🐶', sex: 'M', ownerOffLeash: false, description: 'Fawn boxer', internalNotes: [{ id: 'n3', kind: 'permanent', text: 'Escape risk: tries the front door at pickup time.', author: 'Marie', date: '2026-06-30' }] }),
    pet({ id: 'p7', householdId: 'h6', name: 'Luna', breed: 'Husky', photo: '🐺', vaccines: [{ name: 'Rabies', expires: addDays(today, 9), verified: true }, { name: 'DHPP', expires: addDays(today, 200), verified: true }, { name: 'Bordetella', expires: addDays(today, 200), verified: true }], description: 'Grey and white, howls hello' }),
    pet({ id: 'p8', householdId: 'h6', name: 'Biscuit', breed: 'Corgi', photo: '🐕', sex: 'M', weightLbs: 28, description: 'Tri-color corgi' }),
  ];
  const fillerNames = ['Rocky', 'Daisy', 'Maple', 'Scout', 'Ziggy', 'Rosie', 'Hazel', 'Remy', 'Nala', 'Koda', 'Willow', 'Tucker', 'Sadie', 'Bear'];
  fillerNames.forEach((name, i) => pets.push(pet({ id: `pf${i}`, householdId: `hf${i % 8}`, name, breed: 'Mixed breed', photo: '🐕' })));

  let n = 0;
  const booking = (b: Partial<Booking> & Pick<Booking, 'householdId' | 'petIds'>): Booking => ({
    id: `b${++n}`, daycareDates: [], hikes: [], transport: false, treatsPerDay: 0, notes: '', status: 'confirmed', reasons: [], hikeAssignments: {},
    estimateTotal: 0, createdAt: `${addDays(today, -5)}T15:00:00Z`, createdBy: 'customer', daycareArrival: '08:00', daycareDeparture: '17:30', ...b,
  });

  const christmasEve = today <= '2026-12-24' ? '2026-12-23' : addDays(today, 10);
  const bookings: Booking[] = [
    booking({ householdId: 'h1', petIds: ['p1', 'p2'], daycareDates: [addDays(today, 1), addDays(today, 2)], estimateTotal: 160 }),
    booking({ householdId: 'h2', petIds: ['p3'], hikes: [{ date: nextWd(addDays(today, 1), 4), pref: 'pm' }], estimateTotal: 34 }),
    booking({ householdId: 'h6', petIds: ['p7', 'p8'], boarding: { checkIn: addDays(today, 3), checkOut: addDays(today, 6), arrivalTime: '09:00', departureTime: '16:00' }, estimateTotal: 371 }),
    // Holiday week is nearly full: 17 dogs boarding over Christmas
    ...fillerNames.map((_, i) => booking({ householdId: `hf${i % 8}`, petIds: [`pf${i}`], boarding: { checkIn: christmasEve, checkOut: addDays(christmasEve, 4), arrivalTime: '10:00', departureTime: '11:00' }, estimateTotal: 290 })),
    booking({ householdId: 'h2', petIds: ['p3'], boarding: { checkIn: christmasEve, checkOut: addDays(christmasEve, 4), arrivalTime: '10:00', departureTime: '11:00' }, estimateTotal: 290 }),
    booking({ householdId: 'h3', petIds: ['p4'], boarding: { checkIn: christmasEve, checkOut: addDays(christmasEve, 4), arrivalTime: '10:00', departureTime: '11:00' }, estimateTotal: 290 }),
    booking({ householdId: 'h6', petIds: ['p8'], boarding: { checkIn: christmasEve, checkOut: addDays(christmasEve, 4), arrivalTime: '10:00', departureTime: '11:00' }, estimateTotal: 290 }),
    // Waiting on Marie
    booking({ householdId: 'h4', petIds: ['p5'], daycareDates: [addDays(today, 4)], status: 'pending', createdAt: `${today}T14:10:00Z`,
      reasons: [{ kind: 'approval', code: 'pet_screening', message: 'Pepper is new: screening and a meet-and-greet come first.' }, { kind: 'approval', code: 'vaccine_unverified', message: 'Pepper: Rabies record is waiting for staff verification.' }], estimateTotal: 48 }),
    booking({ householdId: 'h5', petIds: ['p6'], hikes: [{ date: nextWd(addDays(today, 1), 2), pref: 'am' }], status: 'pending', createdAt: `${today}T16:42:00Z`,
      reasons: [{ kind: 'approval', code: 'zone_minimum', message: 'Extended valley hikes need a second booking in the same group. We\'ll confirm the group rate as soon as one comes in, or offer a private hike.' }], estimateTotal: 38 }),
  ];

  return {
    households,
    pets,
    bookings,
    recurring: [
      { id: 'r1', householdId: 'h1', petId: 'p1', weekday: 1, pref: 'am', startDate: addDays(today, -60), skips: [], paused: false },
      { id: 'r2', householdId: 'h1', petId: 'p1', weekday: 3, pref: 'pm', startDate: addDays(today, -60), skips: [], paused: false },
      { id: 'r3', householdId: 'h1', petId: 'p1', weekday: 5, pref: 'either', startDate: addDays(today, -60), skips: [], paused: false },
      { id: 'r4', householdId: 'h3', petId: 'p4', weekday: 3, pref: 'pm', startDate: addDays(today, -90), skips: [], paused: false },
      { id: 'r5', householdId: 'h2', petId: 'p3', weekday: 1, pref: 'am', startDate: addDays(today, -30), skips: [], paused: false },
      ...['pf0', 'pf1', 'pf2', 'pf3', 'pf4', 'pf5', 'pf6', 'pf7', 'pf8'].map((p, i) => ({ id: `rf${i}`, householdId: `hf${i % 8}`, petId: p, weekday: 1, pref: 'am' as const, startDate: addDays(today, -30), skips: [], paused: false })),
      { id: 'r6', householdId: 'h6', petId: 'p7', weekday: 3, pref: 'either', startDate: addDays(today, -30), skips: [], paused: false },
    ],
    blocks: [
      { id: 'k1', from: nextWd(today, 6), to: nextWd(today, 6), rule: 'no_dropoff_pickup', startTime: '12:00', endTime: '15:00', label: 'Vet appointment' },
      { id: 'k2', from: '2026-12-31', to: '2027-01-01', rule: 'returning_only', label: 'New Year' },
      { id: 'k3', from: '2026-12-25', to: '2026-12-25', rule: 'no_hikes', label: 'Christmas Day' },
    ],
    hikeProgress: {},
    hikeOverrides: {},
  };
}
