'use client';

import { useEffect, useState, type ReactElement } from 'react';
import { CloseIcon, PlusIcon } from '@mezzanine-ui/icons';
import { Button, Modal, Typography } from '@mezzanine-ui/react';
import {
  addCommentPhrase,
  deleteCommentPhrase,
  listMyCommentPhrases,
  readCommentPhrasesEnabled,
  type CommentPhraseRecord,
} from '@rytass/bpm-core-client/workflow';
import { COMMENT_PHRASE_MAX_LENGTH } from '@rytass/bpm-core-shared/status';
import { useCompactViewport } from '../lib/responsive';
import styles from './comment-phrase-picker.module.scss';

interface CommentPhrasePickerProps {
  /** The decision is being sent: the comment must not change under it. */
  readonly disabled?: boolean;
  readonly onChange: (comment: string) => void;
  readonly value: string;
}

/** The comment with the phrase put in: alone, or on a line of its own. */
export function insertCommentPhrase(comment: string, phrase: string): string {
  return comment.trim() ? `${comment.trimEnd()}\n${phrase}` : phrase;
}

/**
 * The member's own reusable comments, under a comment box: a click puts one
 * in, 存成常用意見 keeps what is typed, 編輯 turns the clicks into deletions,
 * each confirmed first.
 * Turned off, or a list that cannot be read (an older API, a failed request),
 * shows nothing,
 * so it never stands in the way of a decision.
 */
export function CommentPhrasePicker({
  disabled = false,
  onChange,
  value,
}: CommentPhrasePickerProps): ReactElement | null {
  const [phrases, setPhrases] = useState<readonly CommentPhraseRecord[] | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CommentPhraseRecord | null>(null);
  const compactViewport = useCompactViewport();
  const confirming = removing !== null;

  // Escape closes the confirmation only. This runs before every overlay's own
  // listener on `document`: the comment dialog underneath must not take the
  // same key press and lose what was typed.
  useEffect((): (() => void) | undefined => {
    if (!confirming) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }

      event.preventDefault();
      event.stopImmediatePropagation();
      setRemoving(null);
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return (): void =>
      window.removeEventListener('keydown', handleKeyDown, true);
  }, [confirming]);

  useEffect((): (() => void) => {
    let cancelled = false;

    async function load(): Promise<void> {
      try {
        const loaded = (await readCommentPhrasesEnabled())
          ? await listMyCommentPhrases()
          : null;

        if (!cancelled) {
          setPhrases(loaded);
        }
      } catch {
        // Stays hidden; see above.
      }
    }

    void load();

    return (): void => {
      cancelled = true;
    };
  }, []);

  if (phrases === null) {
    return null;
  }

  const comment = value.trim();
  const canKeep =
    comment !== '' &&
    [...comment].length <= COMMENT_PHRASE_MAX_LENGTH &&
    !phrases.some((item) => item.phrase === comment);
  const editingShown = editing && phrases.length > 0;

  async function run(change: () => Promise<void>): Promise<void> {
    setSaving(true);
    setError(null);

    try {
      await change();
    } catch (requestError: unknown) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : '常用意見沒有更新，請再試一次',
      );
    } finally {
      setSaving(false);
    }
  }

  const handleKeep = (): Promise<void> =>
    run(async (): Promise<void> => {
      const kept = await addCommentPhrase(comment);

      setPhrases((current) => [
        ...(current ?? []).filter((item) => item.id !== kept.id),
        kept,
      ]);
    });

  const handleDelete = (id: string): Promise<void> =>
    run(async (): Promise<void> => {
      await deleteCommentPhrase(id);
      setPhrases((current) => (current ?? []).filter((item) => item.id !== id));
    });

  return (
    <div aria-label="常用意見" className={styles.host} role="group">
      {phrases.map((item) => (
        <Button
          aria-label={editingShown ? `刪除常用意見：${item.phrase}` : undefined}
          className={styles.phrase}
          disabled={disabled || saving}
          key={item.id}
          onClick={(): void => {
            if (editingShown) {
              setRemoving(item);
            } else {
              onChange(insertCommentPhrase(value, item.phrase));
            }
          }}
          size="minor"
          title={item.phrase}
          type="button"
          variant={editingShown ? 'destructive-secondary' : 'base-secondary'}
          {...(editingShown
            ? { icon: CloseIcon, iconType: 'trailing' as const }
            : {})}
        >
          <span>{item.phrase}</span>
        </Button>
      ))}
      {editingShown ? null : (
        <Button
          disabled={disabled || saving || !canKeep}
          icon={PlusIcon}
          iconType="leading"
          onClick={(): void => void handleKeep()}
          size="minor"
          type="button"
          variant="base-text-link"
        >
          存成常用意見
        </Button>
      )}
      {phrases.length > 0 ? (
        <Button
          disabled={disabled || saving}
          onClick={(): void => setEditing(!editingShown)}
          size="minor"
          type="button"
          variant="base-text-link"
        >
          {editingShown ? '完成' : '編輯'}
        </Button>
      ) : null}
      {error ? (
        <Typography color="text-error" role="alert" variant="caption">
          {error}
        </Typography>
      ) : null}
      <Modal
        cancelText="取消"
        confirmButtonProps={{ variant: 'destructive-primary' }}
        confirmText="刪除"
        fullScreen={compactViewport}
        modalStatusType="error"
        modalType="standard"
        onCancel={(): void => setRemoving(null)}
        onClose={(): void => setRemoving(null)}
        onConfirm={(): void => {
          setRemoving(null);

          if (removing) {
            void handleDelete(removing.id);
          }
        }}
        open={confirming}
        showModalFooter
        showModalHeader
        size="tight"
        title="刪除常用意見"
      >
        <Typography color="text-neutral" variant="body">
          {removing ? `確定刪除「${removing.phrase}」？` : ''}
        </Typography>
      </Modal>
    </div>
  );
}
