import type { ComponentPropsWithRef, ReactElement } from 'react';
import styles from './page-container.module.scss';

export type BPMPageContainerProps = ComponentPropsWithRef<'div'>;

/**
 * Root wrapper of a BPM page. Turns the page into a CSS size container named
 * `bpm-page`, so page styles can use `bpm-container-below(regular)` and
 * friends from `lib/responsive/_breakpoints.scss`. Pass `ref` to read the
 * container width with `useContainerWidth` or tier with `useContainerTier`.
 */
export function BPMPageContainer({
  className,
  ...rest
}: BPMPageContainerProps): ReactElement {
  const merged = className
    ? `${styles.pageContainer} ${className}`
    : styles.pageContainer;

  return <div {...rest} className={merged} />;
}
