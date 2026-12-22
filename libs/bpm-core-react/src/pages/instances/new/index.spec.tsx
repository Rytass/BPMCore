import type { ReactElement } from 'react';
import type { InstanceNewViewProps } from '../../../views/instances/new';
import InstanceNewPage from '.';

// Only what the page hands the view is under test, so the view is a stub.
jest.mock('../../../views/instances/new', () => ({
  InstanceNewView: (): null => null,
}));

async function readViewProps(
  searchParams: Awaited<Parameters<typeof InstanceNewPage>[0]['searchParams']>,
): Promise<InstanceNewViewProps> {
  const element = (await InstanceNewPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement<InstanceNewViewProps>;

  return element.props;
}

describe('InstanceNewPage', () => {
  it('hands the view the case to copy from `?copyFrom=`', async (): Promise<void> => {
    expect(
      await readViewProps({ copyFrom: 'case-1', templateId: 'tpl-1' }),
    ).toEqual({ copyFromInstanceId: 'case-1', templateId: 'tpl-1' });
  });

  it('hands it no case on a plain launch', async (): Promise<void> => {
    expect(await readViewProps({})).toEqual({
      copyFromInstanceId: null,
      templateId: null,
    });
  });
});
