'use client';

import { useEffect, useRef, useState } from 'react';
import type { ClientFlag } from '@/lib/flag-dto';
import { toExcerpt } from '@/lib/flags';
import { ASPECTS, STANCES } from '@/lib/harness/types';
import { chatErrorMessage, stanceLabel } from '@/lib/ui';

const COMMENT_MAX = 1000;

type Props = {
  ticker: string;
  companyName: string;
  firmName: string;
  excerpt: string;
  onClose: () => void;
  onSaved: (flag: ClientFlag) => void;
};

export function FlagDialog({ ticker, companyName, firmName, excerpt, onClose, onSaved }: Props) {
  const [aspect, setAspect] = useState('');
  const [stance, setStance] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false); // state updates are async; this stops a fast double click
  const firstField = useRef<HTMLSelectElement>(null);
  const text = toExcerpt(excerpt);

  useEffect(() => {
    firstField.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inFlight.current) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function save() {
    if (inFlight.current || !aspect || !stance) return;
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/flags', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticker, aspect, stance, ...(comment.trim() && { comment: comment.trim() }), excerpt: text }),
      });
      if (res.status !== 202) {
        const err = Object.assign(new Error(await res.text()), { statusCode: res.status });
        throw err;
      }
      onSaved((await res.json()) as ClientFlag);
      onClose();
    } catch (err) {
      setError(chatErrorMessage(err) === 'The answer could not be completed. Try again.' ? 'The flag could not be saved. Try again.' : chatErrorMessage(err));
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && !inFlight.current && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="flag-title" className="w-full max-w-lg rounded-lg bg-white p-4 text-sm shadow-xl dark:bg-neutral-900">
        <h2 id="flag-title" className="mb-3 text-base font-semibold">
          Flag this answer to {firmName} memory
        </h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="flex gap-2">
            <span className="w-20 shrink-0 text-neutral-500">Company</span>
            <span className="font-medium">
              {ticker} — {companyName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="flag-aspect" className="w-20 shrink-0 text-neutral-500">
              Aspect
            </label>
            <select
              id="flag-aspect"
              ref={firstField}
              required
              value={aspect}
              onChange={(e) => setAspect(e.target.value)}
              className="rounded-md border border-neutral-300 bg-white px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950"
            >
              <option value="" disabled>
                Choose…
              </option>
              {ASPECTS.map((a) => (
                <option key={a} value={a}>
                  {a.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <span className="text-xs text-neutral-500">(required)</span>
          </div>
          <fieldset className="flex gap-2">
            <legend className="sr-only">Stance (required)</legend>
            <span className="w-20 shrink-0 text-neutral-500" aria-hidden>
              Stance
            </span>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {STANCES.map((s) => (
                <label key={s} className="flex items-center gap-1">
                  <input type="radio" name="flag-stance" value={s} required checked={stance === s} onChange={() => setStance(s)} />
                  {stanceLabel(s).toLowerCase()}
                </label>
              ))}
              <span className="text-xs text-neutral-500">(required)</span>
            </div>
          </fieldset>
          <div className="flex gap-2">
            <label htmlFor="flag-comment" className="w-20 shrink-0 pt-1 text-neutral-500">
              Comment
            </label>
            <div className="flex-1">
              <textarea
                id="flag-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, COMMENT_MAX))}
                maxLength={COMMENT_MAX}
                rows={3}
                className="w-full rounded-md border border-neutral-300 bg-white px-2 py-1 dark:border-neutral-700 dark:bg-neutral-950"
              />
              <div className="text-right text-xs text-neutral-500">
                {comment.length}/{COMMENT_MAX}
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <label htmlFor="flag-excerpt" className="w-20 shrink-0 pt-1 text-neutral-500">
              Excerpt
            </label>
            <div className="flex-1">
              <textarea
                id="flag-excerpt"
                readOnly
                value={text}
                rows={5}
                className="w-full rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs text-neutral-700 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-300"
              />
              <div className="text-xs text-neutral-500">Read-only, first 2000 characters.</div>
            </div>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">Visible to: {firmName} analysts only</p>
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-md border border-neutral-300 px-3 py-1.5 disabled:opacity-40 dark:border-neutral-700">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !aspect || !stance}
              className="rounded-md bg-neutral-900 px-3 py-1.5 text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900"
            >
              {saving ? 'Saving…' : 'Save flag'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
