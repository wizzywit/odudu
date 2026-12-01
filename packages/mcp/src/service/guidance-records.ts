import type { Guidance } from '@odudu/contracts/admin';
import { HUMAN_ONLY_GUIDANCE } from '#/service/guidance-human-only';
import { NOT_YET } from '#/service/guidance-not-yet';

// Every record of console steps, from the files that hold them alone, so a
// reader that needs only the records does not load the tool catalogue.
export const GUIDANCE_RECORDS: readonly Guidance[] = [
  ...Object.values<Guidance>(HUMAN_ONLY_GUIDANCE),
  ...NOT_YET.map((entry) => entry.guidance),
];
