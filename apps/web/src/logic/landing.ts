import {
  LANDING_FLOW_STATE,
  APP_FLOW_STATE,
  POSSESSION_PLAYER_FLOW_STATE,
  type FlowState,
} from './flow';

/** Viewport width, in CSS px, from which the page counts as a laptop. */
export const LAPTOP_MIN_WIDTH = 900;

/** The sentence the one-device demo screeches. */
export const SAMPLE_TEXT = 'The dead can text now.';

export const SAMPLE_HONESTY_NOTE =
  'Decoded from the same sound inside this page. With a second device, it travels through the air.';

/** True when the address carries the `app` flag (`?app`, `?app=1`). */
export function hasAppFlag(search: string): boolean {
  try {
    return new URLSearchParams(search).has('app');
  } catch {
    return false;
  }
}

/** True when the address carries `?play=possession`. */
export function hasPossessionPlayFlag(search: string): boolean {
  try {
    return new URLSearchParams(search).get('play') === 'possession';
  } catch {
    return false;
  }
}
/** First flow state: the Possession player for `?play=possession`, Awaken for `?app`, else the landing page. */
export function startFlowState(search: string): FlowState {
  if (hasPossessionPlayFlag(search)) return POSSESSION_PLAYER_FLOW_STATE;
  return hasAppFlag(search) ? APP_FLOW_STATE : LANDING_FLOW_STATE;
}
/** The address the Possession start screen shows as a QR: this site with `?play=possession`. */
export function possessionPlayAddress(origin: string, pathname: string): string {
  return `${origin}${pathname}?play=possession`;
}

/** True when a viewport of this width is shown the laptop layout. */
export function isLaptopWidth(width: number): boolean {
  return Number.isFinite(width) && width >= LAPTOP_MIN_WIDTH;
}

/**
 * The address a phone should open: this site with `?app` added. The fragment is dropped,
 * any other query is kept. Falls back to the input when it is not a URL.
 */
export function appAddress(href: string): string {
  try {
    const url = new URL(href);
    url.hash = '';
    if (!url.searchParams.has('app')) url.searchParams.set('app', '');
    return url.toString().replace(/([?&])app=(?=&|$)/, '$1app');
  } catch {
    return href;
  }
}

export const GITHUB_URL = 'https://github.com/KevStatic/Screech';

/** Address of the 3-minute video. Null until it exists; the footer then says "coming soon". */
export const VIDEO_URL: string | null = null;
