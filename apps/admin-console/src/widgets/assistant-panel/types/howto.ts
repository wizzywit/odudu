// One record of console steps as `console_howto` answers it, read from the
// tool's result and never from the model's words.
export type HowtoVariant = 'own-capability' | 'act-off' | 'cross-tenant';

export interface HowtoRecord {
  id: string;
  kind: 'human-only' | 'not-yet';
  area: string;
  path: string;
  steps: string[];
  needs: string;
  prepare:
    | { kind: 'form'; fields: string[]; shownOnce: string | null }
    | { kind: 'link' }
    | { kind: 'none' };
  reason: string;
  // The variant the server chose for this person and conversation, or none.
  variant: HowtoVariant | null;
  variants: { when: HowtoVariant; steps: string[] }[];
}

// A step as drawn: plain words, and the control names the console shows.
export interface HowtoSegment {
  text: string;
  control: boolean;
}

// What the view draws of one record.
export interface HowtoCard {
  id: string;
  heading: string;
  steps: HowtoSegment[][];
  // What the person needs to hold, or that they do not hold it.
  note: string;
  // Why the assistant does not make the change.
  reason: string;
  // What was prepared for them, or null where nothing was.
  prepared: string | null;
  // The page the steps start from, or null where there is none to open.
  href: string | null;
  openLabel: string;
}
