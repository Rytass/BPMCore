import type {
  OrgUnitRecord,
  PositionRecord,
} from '@rytass/bpm-core-client/organization';

export type OrgUnitOption = Readonly<{
  id: string;
  name: string;
}>;

export type PositionOption = Readonly<{
  id: string;
  name: string;
}>;

// Without a cap the Mezzanine dropdown grows with its options and never
// mounts its scrollbar, so a long org-unit, position or member list runs off
// the viewport with no way to reach the items below the fold.
export const PICKER_MENU_MAX_HEIGHT = 320;

export function readOrgUnitOption(orgUnit: OrgUnitRecord): OrgUnitOption {
  return { id: orgUnit.id, name: `${orgUnit.name} · ${orgUnit.code}` };
}

export function readPositionOption(position: PositionRecord): PositionOption {
  return { id: position.id, name: `${position.name} · ${position.code}` };
}
