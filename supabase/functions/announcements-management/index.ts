
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const categories = [
  'general',
  'safety_alert',
  'campus_event',
  'emergency',
  'maintenance',
];

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });
}

function requiredText(value: unknown, field: string, max: number) {
  const result = String(value ?? '').trim();

  if (!result) throw new Error(`${field} is required.`);
  if (result.length > max) {
    throw new Error(`${field} must not exceed ${max} characters.`);
  }

  return result;
}

function validCategory(value: unknown) {
  const category = String(value ?? 'general').toLowerCase();

  if (!categories.includes(category)) {
    throw new Error('Invalid announcement category.');
  }

  return category;
}

function truncateMessage(value: string, max = 255) {
  const characters = Array.from(value);

  if (characters.length <= max) return value;

  return `${characters.slice(0, max - 3).join('')}...`;
}

async function getAnnouncement(db: any, id: string) {
  const { data, error } = await db
    .from('announcements')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

// Send one announcement notification per fictional student.
// The unique database index makes retries duplicate-safe.
async function notifyDemoStudents(db: any, announcement: any) {
  const { data: students, error: studentError } = await db
    .from('profiles')
    .select('id')
    .ilike('user_type', 'student')
    .eq('is_fyp_demo', true);

  if (studentError) throw studentError;

  const rows = (students ?? []).map((student: any) => ({
    user_id: student.id,
    announcement_id: announcement.id,
    title: announcement.title,
    message: truncateMessage(announcement.message),
    notificationType: 'announcement',
  }));

  if (rows.length > 0) {
    const { error } = await db
      .from('Notification')
      .upsert(rows, {
        onConflict: 'announcement_id,user_id',
        ignoreDuplicates: true,
      });

    if (error) throw error;
  }

  const { count, error: countError } = await db
    .from('Notification')
    .select('notificationID', {
      count: 'exact',
      head: true,
    })
    .eq('announcement_id', announcement.id);

  if (countError) throw countError;

  return count ?? 0;
}

// Shared publishing logic for manual and scheduled publication.
async function publishOne(db: any, id: string) {
  const announcement = await getAnnouncement(db, id);

  if (announcement.is_published) {
    return {
      announcement,
      notifiedCount: 0,
      alreadyPublished: true,
    };
  }

  // Create notifications first. If publication fails, a retry is safe
  // because announcement_id + user_id is unique.
  const notifiedCount = await notifyDemoStudents(db, announcement);
  const publishedAt = new Date().toISOString();

  const { data: published, error } = await db
    .from('announcements')
    .update({
      is_published: true,
      published_at: publishedAt,
      scheduled_at: null,
      updated_at: publishedAt,
    })
    .eq('id', id)
    .eq('is_published', false)
    .select()
    .maybeSingle();

  if (error) throw error;

  if (!published) {
    const current = await getAnnouncement(db, id);

    if (current.is_published) {
      return {
        announcement: current,
        notifiedCount: 0,
        alreadyPublished: true,
      };
    }

    throw new Error('Announcement could not be published.');
  }

  return {
    announcement: published,
    notifiedCount,
    alreadyPublished: false,
  };
}

// Process all announcements whose scheduled time has arrived.
async function processScheduled(db: any) {
  const now = new Date().toISOString();

  const { data: due, error } = await db
    .from('announcements')
    .select('*')
    .eq('is_published', false)
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', now)
    .order('scheduled_at', { ascending: true })
    .limit(50);

  if (error) throw error;

  let publishedCount = 0;
  let notifiedCount = 0;
  const failures: { id: string; error: string }[] = [];

  for (const item of due ?? []) {
    try {
      const result = await publishOne(db, item.id);

      if (!result.alreadyPublished) {
        publishedCount++;
        notifiedCount += result.notifiedCount;
      }
    } catch (err) {
      console.error('Scheduled announcement failed:', item.id, err);

      failures.push({
        id: item.id,
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }

  return {
    checkedCount: due?.length ?? 0,
    publishedCount,
    notifiedCount,
    failures,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return response({ error: 'Method not allowed.' }, 405);
  }

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!url || !serviceKey) {
      throw new Error('Supabase server configuration is missing.');
    }

    const db = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const body = await req.json();
    const action = String(body.action ?? '');

    // LIST
    if (action === 'list') {
      const { data, error } = await db
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      return response({ data });
    }

    // CREATE DRAFT
    if (action === 'create') {
      const title = requiredText(body.title, 'Title', 180);
      const message = requiredText(body.message, 'Message', 10000);
      const category = validCategory(body.category);

      const { data, error } = await db
        .from('announcements')
        .insert({
          title,
          message,
          category,
          is_published: false,
          scheduled_at: null,
        })
        .select()
        .single();

      if (error) throw error;

      return response({ data });
    }

    // UPDATE
    if (action === 'update') {
      const id = requiredText(body.id, 'Announcement ID', 100);
      const title = requiredText(body.title, 'Title', 180);
      const message = requiredText(body.message, 'Message', 10000);
      const category = validCategory(body.category);

      const { data, error } = await db
        .from('announcements')
        .update({
          title,
          message,
          category,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return response({ data });
    }

    // SCHEDULE
    if (action === 'schedule') {
      const id = requiredText(body.id, 'Announcement ID', 100);
      const scheduledAt = new Date(body.scheduledAt);

      if (!body.scheduledAt || Number.isNaN(scheduledAt.getTime())) {
        throw new Error('A valid scheduled date and time is required.');
      }

      if (scheduledAt.getTime() <= Date.now()) {
        throw new Error('Scheduled time must be in the future.');
      }

      const current = await getAnnouncement(db, id);

      if (current.is_published) {
        throw new Error(
          'Unpublish this announcement before scheduling it again.'
        );
      }

      const { data, error } = await db
        .from('announcements')
        .update({
          scheduled_at: scheduledAt.toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('is_published', false)
        .select()
        .single();

      if (error) throw error;

      return response({ data });
    }

    // CANCEL SCHEDULE
    if (action === 'cancel-schedule') {
      const id = requiredText(body.id, 'Announcement ID', 100);
      const current = await getAnnouncement(db, id);

      if (current.is_published || !current.scheduled_at) {
        throw new Error('This announcement is not currently scheduled.');
      }

      const { data, error } = await db
        .from('announcements')
        .update({
          scheduled_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('is_published', false)
        .select()
        .single();

      if (error) throw error;

      return response({ data });
    }

    // PUBLISH NOW
    if (action === 'publish') {
      const id = requiredText(body.id, 'Announcement ID', 100);
      const result = await publishOne(db, id);

      return response({ data: result });
    }

    // AUTOMATIC SCHEDULED PUBLISHING
    if (action === 'process-scheduled') {
      const result = await processScheduled(db);

      return response({ data: result });
    }

    // UNPUBLISH
    if (action === 'unpublish') {
      const id = requiredText(body.id, 'Announcement ID', 100);

      const { data, error } = await db
        .from('announcements')
        .update({
          is_published: false,
          published_at: null,
          scheduled_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return response({ data });
    }

    // DELETE
    if (action === 'delete') {
      const id = requiredText(body.id, 'Announcement ID', 100);

      const { error } = await db
        .from('announcements')
        .delete()
        .eq('id', id);

      if (error) throw error;

      return response({ data: { success: true } });
    }

    return response({ error: 'Unknown announcement action.' }, 400);
  } catch (error) {
    // Supabase/PostgREST errors are often plain objects, not Error instances.
    // Log diagnostic fields server-side and return the actual message so the
    // dashboard can show why a create/update/schedule request failed.
    const dbError = error && typeof error === 'object'
      ? error as {
          message?: unknown;
          code?: unknown;
          details?: unknown;
          hint?: unknown;
        }
      : null;

    const message = error instanceof Error
      ? error.message
      : typeof dbError?.message === 'string'
        ? dbError.message
        : typeof error === 'string'
          ? error
          : 'An unexpected error occurred.';

    console.error('Announcement management error:', {
      message,
      code: dbError?.code,
      details: dbError?.details,
      hint: dbError?.hint,
      error,
    });

    return response({ error: message }, 400);
  }
});
