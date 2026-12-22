import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { FormDefinitionSchema } from '@rytass/bpm-core-shared/form';
import type {
  UserTaskNode,
  WorkflowDefinition,
} from '@rytass/bpm-core-shared/workflow';
import { ExcludeFormMembersPanel } from './ExcludeFormMembersPanel';
import type { ExcludeFormMembersPanelProps } from './ExcludeFormMembersPanel';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'tight' },
  FormFieldLayout: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));

jest.mock('@mezzanine-ui/react', () => ({
  FormField: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div data-field={props.name as string}>
      {props.children as ReactNode}
      <span>{props.hintText as string}</span>
    </div>
  ),
  Select: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div>
      {(props.options as readonly { id: string; name: string }[]).map(
        (option) => (
          <button
            key={option.id}
            onClick={(): void =>
              (props.onChange as (value: unknown) => void)(
                props.mode === 'multiple' ? [option] : option,
              )
            }
            type="button"
          >
            {option.name}
          </button>
        ),
      )}
    </div>
  ),
  Toggle: (props: Readonly<Record<string, unknown>>): ReactElement => (
    <input
      checked={props.checked as boolean}
      onChange={props.onChange as () => void}
      type="checkbox"
    />
  ),
}));

const SCHEMA = {
  fields: [
    { fieldKey: 'subject', label: '異動人員', required: false, type: 'member' },
  ],
} as unknown as FormDefinitionSchema;

function nodeWith(data: Readonly<Record<string, unknown>>): UserTaskNode {
  return {
    data: {
      approverResolver: { memberIds: ['member-1'], type: 'DIRECT' },
      label: '原部門主管',
      ...data,
    },
    id: 'task',
    position: { x: 0, y: 0 },
    type: 'userTask',
  } as unknown as UserTaskNode;
}

describe('ExcludeFormMembersPanel', (): void => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  function render(
    node: UserTaskNode,
    onChange: ExcludeFormMembersPanelProps['onChange'],
  ): void {
    act((): void =>
      root.render(
        <ExcludeFormMembersPanel
          definition={
            { edges: [], nodes: [node] } as unknown as WorkflowDefinition
          }
          node={node}
          onChange={onChange}
          schema={SCHEMA}
        />,
      ),
    );
  }

  function click(label: string): void {
    const target = [...container.querySelectorAll('button')].find(
      (button) => button.textContent === label,
    );

    act((): void => target?.click());
  }

  it('turns the setting on with the manager rule', (): void => {
    const onChange = jest.fn();

    render(nodeWith({}), onChange);
    act((): void => container.querySelector('input')?.click());

    expect(onChange).toHaveBeenCalledWith({
      formPaths: [],
      whenEmpty: 'EXCLUDED_APPROVER_MANAGER',
    });
  });

  it('picks fields and the rule, and turns off', (): void => {
    const onChange = jest.fn();
    const config = { formPaths: ['subject'], whenEmpty: 'FAIL' };

    render(nodeWith({ excludeFormMembers: config }), onChange);
    expect(container.textContent).toContain('沒填或沒顯示時，這條規則不會生效');

    click('異動人員');
    click('略過這一關');
    act((): void => container.querySelector('input')?.click());

    expect(onChange.mock.calls).toEqual([
      [{ formPaths: ['subject'], whenEmpty: 'FAIL' }],
      [{ formPaths: ['subject'], whenEmpty: 'SKIP_NODE' }],
      [null],
    ]);
  });
});
