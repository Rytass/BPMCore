import { act, type ReactElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PDFPreview } from './pdf-preview';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

jest.mock('react-pdf', () => ({
  Document: (): null => null,
  Page: (): null => null,
  pdfjs: { GlobalWorkerOptions: {} },
}));
// The real button: whether it draws its icon is what is under test.
jest.mock('@mezzanine-ui/react', () => ({
  Button: jest.requireActual('@mezzanine-ui/react/Button').default,
  Typography: (props: Readonly<{ children?: ReactNode }>): ReactElement => (
    <span>{props.children}</span>
  ),
}));

describe('PDFPreview toolbar', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach((): void => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act((): void => {
      root.render(<PDFPreview filename="a.pdf" fileUrl="blob:a" />);
    });
  });

  afterEach((): void => {
    act((): void => root.unmount());
    container.remove();
  });

  it.each([
    ['上一頁', 'ChevronLeftIcon'],
    ['下一頁', 'ChevronRightIcon'],
    ['縮小', 'ZoomOutIcon'],
    ['放大', 'ZoomInIcon'],
  ])('draws the icon of %s', (label, icon) => {
    const drawn = container.querySelector(
      `button[aria-label="${label}"] [data-icon-name]`,
    );

    expect(drawn?.getAttribute('data-icon-name')).toBe(icon);
  });
});
