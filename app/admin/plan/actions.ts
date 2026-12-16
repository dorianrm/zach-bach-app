'use server';

import { refresh } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { cards } from '@/content/itinerary';
import { applyEdits, PLAN_VIEWS, sameAsContent, validateEdit, withEdit, type CardEdit } from '@/lib/itinerary';
import { SURPRISE_KEY } from '@/lib/groom';
import { readEdits } from '@/lib/itinerary-edits';

// Sets what Plan shows every guest. Guest phones pick it up on their next load.
export async function setPlanView(form: FormData): Promise<void> {
  await requireAdmin('/admin/plan');
  const view = PLAN_VIEWS.find((v) => v === form.get('mode'));
  if (!view) return;
  const { error } = await db().from('settings').upsert({ key: 'plan_view', value: view });
  if (error) throw error;
  refresh();
}

// Zach's surprise: On hides the plan and the tabs from him until the weekend starts. Off shows
// him everything, for a wrong reveal or if he asks. His phone picks it up on its next load.
export async function setSurprise(form: FormData): Promise<void> {
  await requireAdmin('/admin/plan');
  const mode = form.get('mode');
  if (mode !== 'on' && mode !== 'off') return;
  const { error } = await db().from('settings').upsert({ key: SURPRISE_KEY, value: mode === 'on' });
  if (error) throw error;
  refresh();
}

// What the edit form shows after a save or a reset.
export type EditResult = { message?: string; error?: string };

// Saves one event's start, end, place and address, or (Reset) puts back the content's.
// Saving the content's own values is a reset too, so the event is not marked as edited.
export async function saveCardEdit(_prev: EditResult, form: FormData): Promise<EditResult> {
  await requireAdmin('/admin/plan');
  const card = cards.find((c) => c.tag === form.get('tag'));
  if (!card) return { error: 'That event is no longer in the plan.' };
  const reset = form.get('intent') === 'reset';
  const edits = await readEdits();

  let edit: CardEdit | null = null;
  if (!reset) {
    const fields = {
      start: form.get('start'),
      end: form.get('end'),
      place: form.get('place'),
      address: form.get('address'),
    };
    const checked = validateEdit(card, fields, applyEdits(cards, edits));
    if ('error' in checked) return { error: checked.error };
    edit = sameAsContent(card, checked.edit) ? null : checked.edit;
  }

  // Only the organizer writes this row, so read, change one card, write is safe.
  const next = withEdit(edits, card.tag, edit, Date.now());
  const { error } = await db().from('settings').upsert({ key: 'itinerary_edits', value: next });
  if (error) throw error;
  refresh();
  return { message: edit ? 'Saved. Phones get it on their next load.' : 'Back to the original times and place.' };
}
