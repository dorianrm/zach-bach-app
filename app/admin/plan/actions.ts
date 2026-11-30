'use server';

import { refresh } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/db';
import { PLAN_VIEWS } from '@/lib/itinerary';

// Sets what Plan shows every guest. Guest phones pick it up on their next load.
export async function setPlanView(form: FormData): Promise<void> {
  await requireAdmin('/admin/plan');
  const view = PLAN_VIEWS.find((v) => v === form.get('view'));
  if (!view) return;
  const { error } = await db().from('settings').upsert({ key: 'plan_view', value: view });
  if (error) throw error;
  refresh();
}
