import { supabase } from './supabase.js';

const FUNCTION_NAME = 'announcements-management';

async function readFunctionError(error) {
  const context = error?.context;

  if (context && typeof context.clone === 'function') {
    const status = context.status;

    try {
      const body = await context.clone().json();
      const message = body?.error || body?.message || body?.msg;

      if (message) {
        return status ? `${message} (HTTP ${status})` : message;
      }

      if (body && Object.keys(body).length > 0) {
        return `${JSON.stringify(body)}${status ? ` (HTTP ${status})` : ''}`;
      }
    } catch {
      try {
        const text = (await context.clone().text()).trim();
        if (text) {
          return status ? `${text} (HTTP ${status})` : text;
        }
      } catch {
        // Fall back to the Supabase Functions error message below.
      }
    }

    if (status) {
      return `${error.message || 'Announcement request failed.'} (HTTP ${status})`;
    }
  }

  return error?.message || 'Announcement service is unavailable.';
}

async function invoke(action, payload = {}) {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
    body: { action, ...payload },
  });

  if (error) {
    throw new Error(await readFunctionError(error));
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.data;
}

export async function getAnnouncements() {
  return invoke('list');
}

export async function createAnnouncement(announcement) {
  return invoke('create', {
    title: announcement.title,
    message: announcement.message,
    category: announcement.category,
  });
}

export async function updateAnnouncement(id, announcement) {
  return invoke('update', {
    id,
    title: announcement.title,
    message: announcement.message,
    category: announcement.category,
  });
}

export async function publishAnnouncement(id) {
  return invoke('publish', { id });
}

export async function scheduleAnnouncement(id, scheduledAt) {
  return invoke('schedule', { id, scheduledAt });
}

export async function cancelScheduleAnnouncement(id) {
  return invoke('cancel-schedule', { id });
}

export async function unpublishAnnouncement(id) {
  return invoke('unpublish', { id });
}

export async function deleteAnnouncement(id) {
  return invoke('delete', { id });
}
