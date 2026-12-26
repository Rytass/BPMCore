import { APPROVER_RESOLVER_MODE_OPTIONS } from '../approver-resolver-model';
import { readApproverSourceGroups } from './approver-source-groups';

describe('readApproverSourceGroups', () => {
  it('places every source in exactly one group', () => {
    const groups = readApproverSourceGroups(APPROVER_RESOLVER_MODE_OPTIONS);

    expect(groups.map((group) => group.label)).toEqual([
      '組織關係',
      '指定對象',
      '申請內容',
    ]);
    expect(groups.flatMap((group) => group.options.map((o) => o.id)).sort()).toEqual(
      APPROVER_RESOLVER_MODE_OPTIONS.map((option) => option.id).sort(),
    );
  });

  it('offers the applicant next to the other sources read from the case', () => {
    expect(
      readApproverSourceGroups(APPROVER_RESOLVER_MODE_OPTIONS)
        .find((group) => group.label === '申請內容')
        ?.options.map((o) => o.id),
    ).toContain('INITIATOR');
  });

  it('keeps an unknown source under 指定對象', () => {
    const groups = readApproverSourceGroups([
      ...APPROVER_RESOLVER_MODE_OPTIONS,
      { id: 'FUTURE', name: '未來來源' },
    ]);

    expect(
      groups.find((group) => group.label === '指定對象')?.options.map((o) => o.id),
    ).toContain('FUTURE');
  });
});
