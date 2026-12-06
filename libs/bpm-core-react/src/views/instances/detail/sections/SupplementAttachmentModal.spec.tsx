import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as workflowApi from '@rytass/bpm-core-client/workflow';
import { SupplementAttachmentModal } from './SupplementAttachmentModal';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/core/form', () => ({
  FormFieldDensity: { TIGHT: 'tight' },
  FormFieldLayout: { HORIZONTAL: 'horizontal', VERTICAL: 'vertical' },
}));

jest.mock('@mezzanine-ui/react', () => {
  const Container = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <div>{props.children as ReactNode}</div>
  );
  const Modal = (
    props: Readonly<Record<string, unknown>>,
  ): ReactElement | null => {
    const confirmButtonProps = (props.confirmButtonProps ?? {}) as {
      readonly disabled?: boolean;
    };

    return props.open ? (
      <div>
        {props.children as ReactNode}
        <button
          data-role="confirm"
          disabled={Boolean(confirmButtonProps.disabled)}
          onClick={props.onConfirm as () => void}
          type="button"
        >
          {props.confirmText as string}
        </button>
        <button
          data-role="cancel"
          onClick={props.onCancel as () => void}
          type="button"
        >
          {props.cancelText as string}
        </button>
      </div>
    ) : null;
  };
  // Picks `window.__picked` as if the user chose it, through the same two
  // callbacks the real `Upload` calls.
  const Upload = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <button
      data-role="pick"
      onClick={(): void => {
        const picked = (globalThis as { __picked?: File[] }).__picked ?? [];
        const results = (
          props.onUpload as (files: File[]) => { status: string }[]
        )(picked);

        (props.onChange as (files: unknown[]) => void)(results);
      }}
      type="button"
    >
      pick
    </button>
  );
  const Textarea = (props: Readonly<Record<string, unknown>>): ReactElement => (
    <textarea
      data-role="note"
      onChange={props.onChange as () => void}
      value={props.value as string}
    />
  );

  return {
    FormField: Container,
    Modal,
    Textarea,
    Typography: (props: Readonly<Record<string, unknown>>): ReactElement => (
      <span role={props.role as string | undefined}>
        {props.children as ReactNode}
      </span>
    ),
    Upload,
  };
});

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  supplementInstanceAttachment: jest.fn(),
}));

const api = workflowApi as jest.Mocked<typeof workflowApi>;

describe('SupplementAttachmentModal', () => {
  let container: HTMLDivElement;
  let root: Root;
  const onClose = jest.fn();
  const onSupplemented = jest.fn();

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    onClose.mockReset();
    onSupplemented.mockReset();
    api.supplementInstanceAttachment.mockReset();
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
    delete (globalThis as { __picked?: File[] }).__picked;
  });

  function render(): void {
    act((): void => {
      root.render(
        <SupplementAttachmentModal
          instanceId="inst-1"
          onClose={onClose}
          onSupplemented={onSupplemented}
          open
        />,
      );
    });
  }

  const byRole = (role: string): HTMLElement =>
    container.querySelector(`[data-role="${role}"]`) as HTMLElement;

  function pick(...files: File[]): void {
    (globalThis as { __picked?: File[] }).__picked = files;
    act((): void => byRole('pick').click());
  }

  it('keeps the confirm button off until a file is picked', () => {
    render();

    expect((byRole('confirm') as HTMLButtonElement).disabled).toBe(true);

    pick(new File(['x'], 'a.txt'));

    expect((byRole('confirm') as HTMLButtonElement).disabled).toBe(false);
  });

  it('refuses a file over 10 MB without enabling the confirm button', () => {
    render();
    pick(new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.bin'));

    expect((byRole('confirm') as HTMLButtonElement).disabled).toBe(true);
  });

  it('sends the file and the note, then reports success', async () => {
    const supplement = api.supplementInstanceAttachment.mockResolvedValue(
      {} as workflowApi.AttachmentRecord,
    );
    const file = new File(['x'], 'a.txt');

    render();
    pick(file);
    act((): void => {
      const note = byRole('note') as HTMLTextAreaElement;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set;

      setter?.call(note, 'late contract');
      note.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async (): Promise<void> => {
      byRole('confirm').click();
    });

    expect(supplement).toHaveBeenCalledWith({
      file,
      instanceId: 'inst-1',
      note: 'late contract',
    });
    expect(onSupplemented).toHaveBeenCalledTimes(1);
  });

  it('shows the failure and stays open when the server refuses', async () => {
    api.supplementInstanceAttachment.mockRejectedValue(new Error('forbidden'));

    render();
    pick(new File(['x'], 'a.txt'));
    await act(async (): Promise<void> => {
      byRole('confirm').click();
    });

    expect(container.querySelector('[role="alert"]')).not.toBe(null);
    expect(onSupplemented).not.toHaveBeenCalled();
  });

  it('closes from cancel without sending', () => {
    const supplement = api.supplementInstanceAttachment;

    render();
    act((): void => byRole('cancel').click());

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(supplement).not.toHaveBeenCalled();
  });
});
