// Domain types shared by every tenant. Nothing in here is specific to one business.

export type ISODate = string; // 'YYYY-MM-DD'
export type HikePref = 'am' | 'pm' | 'either';
export type HikeGroup = 'am' | 'pm';

export interface Household {
  id: string;
  ownerName: string;
  email: string;
  altOwnerName?: string;
  phone: string;
  address: string;
  town: string;
  isReturning: boolean;
  /** Special or grandfathered client rate, as a % off the subtotal. */
  specialRatePct?: number;
  emergencyContact?: string;
  homeAccess?: string;
}

export interface VaccineRecord {
  name: string;
  expires: ISODate;
  verified: boolean;
}

export interface CareInstructions {
  feeding: string;
  medications: string;
}

export interface InternalNote {
  id: string;
  kind: 'permanent' | 'stay' | 'daily';
  text: string;
  author: string;
  date: ISODate;
}

export type ApprovalStatus = 'approved' | 'pending_screening' | 'meet_and_greet' | 'do_not_book';

export interface Pet {
  id: string;
  householdId: string;
  name: string;
  breed: string;
  birthDate: ISODate;
  weightLbs: number;
  sex: 'F' | 'M';
  photo: string; // emoji or image URL
  description: string;
  care: CareInstructions;
  vaccines: VaccineRecord[];
  /** Owner-side permission. Never overridden by the business. */
  ownerOffLeash: boolean;
  /** Business-side approval, set by staff after building rapport. */
  businessOffLeash: boolean;
  approval: ApprovalStatus;
  /** Private staff notes. Never shown to or editable by customers. */
  internalNotes: InternalNote[];
}

export interface BoardingStay {
  checkIn: ISODate;
  checkOut: ISODate;
  arrivalTime: string; // 'HH:MM'
  departureTime: string;
}

export interface HikeRequest {
  date: ISODate;
  pref: HikePref;
}

export type BookingStatus = 'confirmed' | 'pending' | 'waitlisted' | 'declined' | 'cancelled';

export interface Booking {
  id: string;
  householdId: string;
  petIds: string[];
  daycareDates: ISODate[];
  daycareArrival?: string;
  daycareDeparture?: string;
  boarding?: BoardingStay;
  hikes: HikeRequest[];
  transport: boolean;
  treatsPerDay: number;
  notes: string;
  status: BookingStatus;
  /** Why the booking was not auto-confirmed. Kept even after approval. */
  reasons: Reason[];
  /** Assigned hike group per `${date}|${petId}`. */
  hikeAssignments: Record<string, HikeGroup>;
  estimateTotal: number;
  createdAt: string;
  createdBy: 'customer' | 'admin';
  adminNote?: string;
}

export interface RecurringHike {
  id: string;
  householdId: string;
  petId: string;
  weekday: number; // 0 = Sunday
  pref: HikePref;
  startDate: ISODate;
  endDate?: ISODate;
  skips: ISODate[];
  paused: boolean;
}

export type BlockRule =
  | 'closed'
  | 'no_dropoff_pickup'
  | 'returning_only'
  | 'locals_only'
  | 'boarding_only'
  | 'no_new_daycare'
  | 'no_hikes';

export interface AvailabilityBlock {
  id: string;
  from: ISODate;
  to: ISODate;
  rule: BlockRule;
  /** For no_dropoff_pickup: the blocked window. */
  startTime?: string;
  endTime?: string;
  label: string;
}

export type ReasonKind = 'approval' | 'waitlist' | 'unavailable';

export interface Reason {
  kind: ReasonKind;
  code: string;
  message: string;
}

export type HikeProgress = 'scheduled' | 'picked_up' | 'hiked' | 'returned';

export interface AppState {
  households: Household[];
  pets: Pet[];
  bookings: Booking[];
  recurring: RecurringHike[];
  blocks: AvailabilityBlock[];
  /** Driver progress per `${date}|${group}|${petId}`. */
  hikeProgress: Record<string, HikeProgress>;
  /** Driver overrides of group assignment per `${date}|${petId}`. */
  hikeOverrides: Record<string, HikeGroup | 'removed'>;
}
