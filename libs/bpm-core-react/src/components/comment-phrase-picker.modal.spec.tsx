import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Modal } from '@mezzanine-ui/react';
import {
  deleteCommentPhrase,
  listMyCommentPhrases,
  readCommentPhrasesEnabled,
} from '@rytass/bpm-core-client/workflow';
import { CommentPhrasePicker } from './comment-phrase-picker';

// The real dialogs: the confirmation opens on top of the comment dialog.
Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  // jsdom implements no layout; `Modal` measures itself with this.
  ResizeObserver: class {
    disconnect(): void {
      return undefined;
    }
    observe(): void {
      return undefined;
    }
    unobserve(): void {
      return undefined;
    }
  },
});

jest.mock('@rytass/bpm-core-client/workflow', () => ({
  addCommentPhrase: jest.fn(),
  deleteCommentPhrase: jest.fn(),
  listMyCommentPhrases: jest.fn(),
  readCommentPhrasesEnabled: jest.fn(),
}));

describe('CommentPhrasePicker inside a dialog', (): void => {
  const closeOuter = jest.fn();
  let container: HTMLDivElement;
  let root: Root;

  const Host = (): ReactElement => (
    <Modal
      modalType="standard"
      onClose={(): void => closeOuter()}
      open
      showModalHeader
      title="同意"
    >
      <CommentPhrasePicker onChange={jest.fn()} value="" />
    </Modal>
  );

  const render = async (): Promise<void> => {
    await act(async (): Promise<void> => root.render(<Host />));
  };

  const click = async (name: string): Promise<void> => {
    const found = [...document.querySelectorAll('button')].find(
      (item) => item.textContent === name,
    );

    if (!found) {
      throw new Error(`No button ${name}`);
    }

    await act(async (): Promise<void> => found.click());
  };

  const pressEscape = async (): Promise<void> => {
    await act(async (): Promise<void> => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }),
      );
    });
  };

  beforeEach((): void => {
    jest.resetAllMocks();
    jest.mocked(readCommentPhrasesEnabled).mockResolvedValue(true);
    jest
      .mocked(listMyCommentPhrases)
      .mockResolvedValue([{ id: 'p1', phrase: '請補附件' }]);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  it('keeps Escape to the confirmation, also after the dialog re-renders', async (): Promise<void> => {
    await render();
    await click('編輯');
    await click('請補附件');

    expect(document.body.textContent).toContain('確定刪除「請補附件」？');

    // Re-registers the outer dialog's Escape listener behind the new one.
    await render();

    const laterListener = jest.fn();

    document.addEventListener('keydown', laterListener);
    await pressEscape();
    document.removeEventListener('keydown', laterListener);

    // No `document` listener saw it, so no other dialog can act on it.
    expect(laterListener).not.toHaveBeenCalled();
    expect(closeOuter).not.toHaveBeenCalled();
    expect(deleteCommentPhrase).not.toHaveBeenCalled();

    await pressEscape();

    expect(closeOuter).toHaveBeenCalledTimes(1);
  });
});
