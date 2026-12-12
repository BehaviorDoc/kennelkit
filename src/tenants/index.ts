import type { TenantConfig } from '../core/tenant';
import { pawsAndPlay } from './paws-and-play';
import { summitHounds } from './summit-hounds';

/** Register each client here. Pick one at runtime with ?tenant=<id>. */
export const TENANTS: TenantConfig[] = [pawsAndPlay, summitHounds];
export const DEFAULT_TENANT = pawsAndPlay.id;
