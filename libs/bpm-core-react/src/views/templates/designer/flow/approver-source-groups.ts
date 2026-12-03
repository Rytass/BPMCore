/** A source as the resolver model lists it (an id this build may not know). */
export type ApproverSourceOption = Readonly<{ id: string; name: string }>;

export type ApproverSourceGroup = Readonly<{
  label: string;
  options: readonly ApproverSourceOption[];
}>;

const GROUP_LABELS = ['依組織關係', '指定對象', '依申請內容'] as const;

// Every source the resolver model offers, placed in one of the three groups of
// the design. The label of an option stays the model's, so the wording on the
// canvas, in the panel and in lint messages is the same.
const GROUP_OF_SOURCE: Readonly<Record<string, 0 | 1 | 2>> = {
  DIRECT: 1,
  DYNAMIC_FORM: 2,
  NODE_ACTOR: 2,
  ORG_MANAGER: 0,
  ORG_MANAGER_CHAIN: 0,
  ORG_UNIT_MANAGER: 0,
  ORG_UNIT_MEMBER: 1,
  ORG_UNIT_POSITION: 1,
  POSITION: 1,
};

/**
 * The 簽核人 sources split into the design's three groups. A source this
 * build does not know (a newer template's) goes to 指定對象 so it is never
 * dropped from the list.
 */
export function readApproverSourceGroups(
  options: readonly ApproverSourceOption[],
): readonly ApproverSourceGroup[] {
  return GROUP_LABELS.map(
    (label, index): ApproverSourceGroup => ({
      label,
      options: options.filter(
        (option) => (GROUP_OF_SOURCE[option.id] ?? 1) === index,
      ),
    }),
  ).filter((group) => group.options.length > 0);
}
