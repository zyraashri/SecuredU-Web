
import { supabase } from './supabase.js';

// ==========================================
// SOS MANAGEMENT API
// ==========================================

async function invokeManagement(body) {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }

  const { data, error } = await supabase.functions.invoke(
    'sos-management',
    { body }
  );

  if (error) {
    let detail = '';

    try {
      const response = error.context;

      if (response && typeof response.json === 'function') {
        const payload = await response.json();
        detail = payload?.error || payload?.message || '';
      }
    } catch {
      // Keep the SDK's original error message.
    }

    throw new Error(
      detail ||
      error.message ||
      'The SOS management service could not be reached.'
    );
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data?.data ?? data;
}

// ==========================================
// GET ALL SOS ALERTS
// ==========================================

export async function getSosAlerts() {
  return invokeManagement({
    action: 'list',
  });
}

// ==========================================
// GET OSEM OFFICERS
// ==========================================

export async function getSosOfficers() {
  return invokeManagement({
    action: 'officers',
  });
}

// ==========================================
// UPDATE SOS STATUS
// ==========================================

export async function updateSosStatus(
  sosId,
  nextStatus,
  currentStatus,
  estimatedArrivalAt = null
) {
  const transitions = {
    active: ['acknowledged', 'cancelled'],
    acknowledged: ['resolved', 'cancelled'],
  };

  if (!transitions[currentStatus]?.includes(nextStatus)) {
    throw new Error(
      `The transition from ${currentStatus} to ${nextStatus} is not allowed.`
    );
  }

  return invokeManagement({
    action: 'update_status',
    sosId,
    nextStatus,
    currentStatus,
    estimatedArrivalAt,
  });
}

// ==========================================
// ASSIGN OSEM OFFICER
// ==========================================

export async function assignSosOfficer(
  sosId,
  officerName,
  note = '',
  estimatedArrivalAt = null
) {
  if (!officerName.trim()) {
    throw new Error('Type the officer name first.');
  }

  return invokeManagement({
    action: 'assign_officer',
    sosId,
    officerName: officerName.trim(),
    note: note.trim(),
    estimatedArrivalAt,
  });
}

// ==========================================
// ADD INVESTIGATION NOTE
// ==========================================

export async function addSosNote(sosId, note) {
  const cleanNote = note.trim();

  if (!cleanNote) {
    throw new Error('Write a note before saving.');
  }

  if (cleanNote.length > 2000) {
    throw new Error('Notes must be 2,000 characters or fewer.');
  }

  return invokeManagement({
    action: 'add_note',
    sosId,
    note: cleanNote,
  });
}

// ==========================================
// GET SOS ACTIVITY HISTORY
// ==========================================

export async function getSosHistory(sosId) {
  return invokeManagement({
    action: 'history',
    sosId,
  });
}

// ==========================================
// UPDATE ESTIMATED ARRIVAL TIME
// ==========================================

export async function updateSosEta(sosId, estimatedArrivalAt) {
  if (!estimatedArrivalAt) {
    throw new Error('Choose an estimated arrival time first.');
  }

  return invokeManagement({
    action: 'update_eta',
    sosId,
    estimatedArrivalAt,
  });
}

// ==========================================
// REALTIME SOS SUBSCRIPTION
// ==========================================

export function subscribeToSosAlerts(onChange) {
  if (!supabase) {
    console.error('Supabase is not configured.');
    return () => {};
  }

  const channel = supabase
    .channel('sos-alerts-live')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'SOSAlert',
      },
      (payload) => {
        onChange?.(payload);
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'sos_response_assignments',
      },
      (payload) => {
        onChange?.(payload);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
