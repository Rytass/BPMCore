const UUID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const ORG_UNIT_OPERAND = `"(${UUID})" in subject\\.orgUnitIds`;
const POSITION_OPERAND = '"[^"]+" in subject\\.positionIds';

// The two shapes the designer's 誰可以發起 cards write (指定組織 and
// 指定職位); anything else, a hand-written expression included, is not read.
const ORG_UNIT_POLICY_PATTERN = new RegExp(
  `^\\(\\s*${ORG_UNIT_OPERAND}(?:\\s*\\|\\|\\s*${ORG_UNIT_OPERAND})*\\s*\\)(?:\\s*&&\\s*${POSITION_OPERAND})?$`,
  'u',
);
const ORG_UNIT_OPERAND_PATTERN = new RegExp(ORG_UNIT_OPERAND, 'gu');

/**
 * The organisation unit ids an `initiatorPolicyCel` written by the designer
 * lists (lower-cased, each once), or an empty list when the expression is
 * absent or is not one of the designer's organisation shapes.
 */
export function readInitiatorPolicyOrgUnitIds(
  initiatorPolicyCel: string | null | undefined,
): readonly string[] {
  const expression = initiatorPolicyCel?.trim();

  if (!expression || !ORG_UNIT_POLICY_PATTERN.test(expression)) {
    return [];
  }

  return [
    ...new Set(
      [...expression.matchAll(ORG_UNIT_OPERAND_PATTERN)].map((match) =>
        (match[1] ?? '').toLowerCase(),
      ),
    ),
  ];
}
