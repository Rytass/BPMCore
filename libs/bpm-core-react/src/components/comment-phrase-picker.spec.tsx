import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  addCommentPhrase,
  deleteCommentPhrase,
  listMyCommentPhrases,
  readCommentPhrasesEnabled,
} from '@rytass/bpm-core-client/workflow';
import {
  CommentPhrasePicker,
  insertCommentPhrase,
} from './comment-phrase-picker';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('@mezzanine-ui/icons', () => ({ CloseIcon: {}, PlusIcon: {} }));
jest.mock('@mezzanine-ui/react', () => ({
  Button: ({
    'aria-label': ariaLabel,
    children,
    disabled,
    onClick,
  }: {
    readonly 'aria-label'?: string;
    readonly children: ReactNode;
    readonly disabled?: boolean;
    readonly onClick: () => void;
  }): ReactElement => (
    <button aria-label={ariaLabel} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
  Typography: ({
    children,
  }: {
    readonly children: ReactNode;
  }): ReactElement => <p role="alert">{children}</p>,
  Modal: ({
    children,
    onCancel,
    onConfirm,
    open,
  }: {
    readonly children: ReactNode;
    readonly onCancel: () => void;
    readonly onConfirm: () => void;
    readonly open: boolean;
  }): ReactElement | null =>
    open ? (
      <div role="dialog">
        {children}
        <button onClick={onCancel}>取消</button>
        <button onClick={onConfirm}>刪除</button>
      </div>
    ) : null,
}));
jest.mock('../lib/responsive', () => ({
  useCompactViewport: (): boolean => false,
}));
jest.mock('@rytass/bpm-core-client/workflow', () => ({
  addCommentPhrase: jest.fn(),
  deleteCommentPhrase: jest.fn(),
  listMyCommentPhrases: jest.fn(),
  readCommentPhrasesEnabled: jest.fn(),
}));

const listMock = jest.mocked(listMyCommentPhrases);
const addMock = jest.mocked(addCommentPhrase);
const deleteMock = jest.mocked(deleteCommentPhrase);

describe('insertCommentPhrase', (): void => {
  it('fills an empty comment and goes on a new line after a typed one', (): void => {
    expect(insertCommentPhrase('  ', '同意')).toBe('同意');
    expect(insertCommentPhrase('金額已核對 ', '同意')).toBe('金額已核對\n同意');
  });
});

describe('CommentPhrasePicker', (): void => {
  let container: HTMLDivElement;
  let root: Root;
  const onChange = jest.fn();

  const render = async (value: string, disabled = false): Promise<void> => {
    await act(async (): Promise<void> => {
      root.render(
        <CommentPhrasePicker
          disabled={disabled}
          onChange={onChange}
          value={value}
        />,
      );
    });
  };

  const button = (text: string): HTMLButtonElement => {
    const found = [...container.querySelectorAll('button')].find(
      (item) => item.textContent === text,
    );

    if (!found) {
      throw new Error(`No button ${text}`);
    }

    return found;
  };

  const click = async (text: string): Promise<void> => {
    await act(async (): Promise<void> => button(text).click());
  };

  beforeEach((): void => {
    jest.resetAllMocks();
    jest.mocked(readCommentPhrasesEnabled).mockResolvedValue(true);
    listMock.mockResolvedValue([
      { id: 'p1', phrase: '同意' },
      { id: 'p2', phrase: '請補附件' },
    ]);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  it('puts the clicked phrase into the comment', async (): Promise<void> => {
    await render('金額已核對');
    await click('請補附件');

    expect(onChange).toHaveBeenCalledWith('金額已核對\n請補附件');
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('keeps what is typed, unless it is blank, kept already or too long', async (): Promise<void> => {
    addMock.mockResolvedValue({ id: 'p3', phrase: '已核對' });
    await render('');
    expect(button('存成常用意見').disabled).toBe(true);
    await render('同意');
    expect(button('存成常用意見').disabled).toBe(true);
    await render('字'.repeat(201));
    expect(button('存成常用意見').disabled).toBe(true);
    await render(' 已核對 ');
    await click('存成常用意見');

    expect(addMock).toHaveBeenCalledWith('已核對');
    expect(button('已核對')).toBeDefined();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('deletes instead of inserting while editing', async (): Promise<void> => {
    deleteMock.mockResolvedValue(true);
    await render('');
    await click('編輯');
    await click('同意');

    // Nothing is deleted before the member confirms.
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      '確定刪除「同意」？',
    );
    expect(deleteMock).not.toHaveBeenCalled();
    await click('取消');
    expect(deleteMock).not.toHaveBeenCalled();
    expect(button('同意')).toBeDefined();

    await click('同意');
    await click('刪除');

    expect(deleteMock).toHaveBeenCalledWith('p1');
    expect(onChange).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain('同意');
    await click('完成');
    await click('請補附件');
    expect(onChange).toHaveBeenCalledWith('請補附件');
  });

  it('says why a phrase was not kept', async (): Promise<void> => {
    addMock.mockRejectedValue(new Error('常用意見最多存 30 句'));
    await render('已核對');
    await click('存成常用意見');

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '常用意見最多存 30 句',
    );
  });

  it('shows nothing when the list cannot be read', async (): Promise<void> => {
    listMock.mockRejectedValue(new Error('Cannot query field'));
    await render('同意');

    expect(container.innerHTML).toBe('');
  });

  it.each([
    ['the host left phrases off', (): Promise<boolean> => Promise.resolve(false)],
    [
      'the API is older',
      (): Promise<boolean> => Promise.reject(new Error('Cannot query field')),
    ],
  ])('shows and asks for nothing when %s', async (_, answer): Promise<void> => {
    jest.mocked(readCommentPhrasesEnabled).mockImplementation(answer);
    await render('同意');

    expect(listMock).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe('');
  });

  it('locks every button while the decision is being sent', async (): Promise<void> => {
    await render('已核對', true);

    expect(
      [...container.querySelectorAll('button')].every((item) => item.disabled),
    ).toBe(true);
  });
});
