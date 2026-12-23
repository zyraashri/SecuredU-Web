import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY Edge Function environment variables.');
}

// Public FYP demonstration endpoint. Only explicitly flagged synthetic SOS rows
// and their approved synthetic student profiles are exposed. Keep the service
// role key exclusively in this Edge Function.
const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type SosAlertRow = {
  sosID: string;
  reference_code: string | null;
  user_id: string;
  gpsLocation: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  status: string;
  timestamp: string;
  updated_at: string;
  estimated_arrival_at: string | null;
};

function parseEta(value: unknown, required = false): string | null {
  if (value == null || value === '') {
    if (required) throw new Error('Choose an estimated arrival time.');
    return null;
  }
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) throw new Error('The estimated arrival time is invalid.');
  if (parsed.getTime() <= Date.now()) throw new Error('The estimated arrival time must be in the future.');
  return parsed.toISOString();
}

function formatEta(value: string): string {
  return new Intl.DateTimeFormat('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

async function notifyStudent(userId: string, title: string, message: string, type: string) {
  const { error } = await admin.from('Notification').insert({
    user_id: userId,
    title: title.slice(0, 120),
    message: message.slice(0, 255),
    notificationType: type.slice(0, 50),
  });

  // A notification failure should be visible in Edge Function logs, but should
  // not roll back or misreport a status/ETA that has already been saved.
  if (error) console.error('Could not insert student SOS notification:', error.message);
}

async function requireDemoAlert(sosId: string) {
  if (!sosId || typeof sosId !== 'string') throw new Error('A valid SOS reference is required.');

  const { data: alert, error } = await admin
    .from('SOSAlert')
    .select('sosID, user_id, status, reference_code')
    .eq('sosID', sosId)
    .eq('is_fyp_demo', true)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!alert) throw new Error('This SOS record is not part of the approved fictional FYP dataset.');

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, user_type, is_fyp_demo')
    .eq('id', alert.user_id)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);
  if (!profile || profile.user_type !== 'student' || profile.is_fyp_demo !== true) {
    throw new Error('The linked student profile is not approved for the FYP demonstration.');
  }

  return alert as { sosID: string; user_id: string; status: string; reference_code: string | null };
}

async function listAlerts() {
  const { data: rows, error } = await admin
    .from('SOSAlert')
    .select('sosID, reference_code, user_id, gpsLocation, latitude, longitude, accuracy_m, status, timestamp, updated_at, estimated_arrival_at')
    .eq('is_fyp_demo', true)
    .order('timestamp', { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);
  const alerts = (rows ?? []) as SosAlertRow[];
  if (!alerts.length) return [];

  const userIds = [...new Set(alerts.map((row) => row.user_id))];
  const sosIds = alerts.map((row) => row.sosID);

  const [{ data: profiles, error: profileError }, { data: responses, error: responseError }] = await Promise.all([
    admin.from('profiles')
      .select('id, full_name, phone, user_type, is_fyp_demo')
      .in('id', userIds)
      .eq('user_type', 'student')
      .eq('is_fyp_demo', true),
    admin.from('sos_response_assignments')
      .select('sos_id, assigned_officer_id, assignment_note, acknowledged_at, resolved_at, cancelled_at, estimated_arrival_at, updated_at')
      .in('sos_id', sosIds),
  ]);

  if (profileError) throw new Error(profileError.message);
  if (responseError) throw new Error(responseError.message);

  const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
  const responseRows = responses ?? [];
  const officerIds = [...new Set(responseRows.map((row) => row.assigned_officer_id).filter(Boolean))];
  let officers: Array<Record<string, unknown>> = [];

  if (officerIds.length) {
    const { data, error: officerError } = await admin
      .from('osem_officers')
      .select('id, full_name, role_title, duty_status, is_active')
      .in('id', officerIds);
    if (officerError) throw new Error(officerError.message);
    officers = data ?? [];
  }

  const responseMap = new Map(responseRows.map((row) => [row.sos_id, row]));
  const officerMap = new Map(officers.map((officer) => [officer.id, officer]));

  return alerts
    .filter((alert) => profileMap.has(alert.user_id))
    .map((alert) => {
      const response = responseMap.get(alert.sosID) ?? null;
      return {
        ...alert,
        student: profileMap.get(alert.user_id),
        response,
        estimated_arrival_at: alert.estimated_arrival_at ?? response?.estimated_arrival_at ?? null,
        officer: response?.assigned_officer_id ? officerMap.get(response.assigned_officer_id) ?? null : null,
      };
    });
}

async function listOfficers() {
  const { data, error } = await admin
    .from('osem_officers')
    .select('id, full_name, role_title, duty_status, is_active')
    .eq('is_active', true)
    .eq('duty_status', 'on_duty')
    .order('full_name', { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function recordActivity(entry: {
  sos_id: string;
  action: string;
  old_status?: string | null;
  new_status?: string | null;
  officer_id?: string | null;
  note?: string | null;
}) {
  const { error } = await admin.from('sos_activity_logs').insert(entry);
  if (error) throw new Error(error.message);
}

async function saveEta(sosId: string, eta: string, userId: string) {
  const now = new Date().toISOString();

  const { error: alertError } = await admin
    .from('SOSAlert')
    .update({ estimated_arrival_at: eta, updated_at: now })
    .eq('sosID', sosId)
    .eq('is_fyp_demo', true);
  if (alertError) throw new Error(alertError.message);

  const { error: responseError } = await admin
    .from('sos_response_assignments')
    .upsert({ sos_id: sosId, estimated_arrival_at: eta, updated_at: now }, { onConflict: 'sos_id' });
  if (responseError) throw new Error(responseError.message);

  await recordActivity({
    sos_id: sosId,
    action: 'eta_updated',
    note: `Estimated arrival: ${formatEta(eta)}`,
  });
  await notifyStudent(
    userId,
    'OSEM arrival time updated',
    `OSEM has updated the estimated arrival time for your SOS. Estimated arrival: ${formatEta(eta)}.`,
    'SOS_ETA_UPDATED',
  );

  return { sos_id: sosId, estimated_arrival_at: eta };
}

async function updateStatus(body: Record<string, unknown>) {
  const sosId = String(body.sosId ?? '');
  const nextStatus = String(body.nextStatus ?? '');
  const currentStatus = String(body.currentStatus ?? '');
  const eta = nextStatus === 'acknowledged' ? parseEta(body.estimatedArrivalAt) : null;
  const allowed: Record<string, string[]> = {
    active: ['acknowledged', 'cancelled'],
    acknowledged: ['resolved', 'cancelled'],
  };
  if (!allowed[currentStatus]?.includes(nextStatus)) throw new Error('This SOS status transition is not allowed.');

  const alert = await requireDemoAlert(sosId);
  const now = new Date().toISOString();
  const alertPatch: Record<string, unknown> = { status: nextStatus, updated_at: now };
  if (eta) alertPatch.estimated_arrival_at = eta;

  const { data, error } = await admin
    .from('SOSAlert')
    .update(alertPatch)
    .eq('sosID', sosId)
    .eq('is_fyp_demo', true)
    .eq('status', currentStatus)
    .select('sosID, reference_code, status, updated_at, estimated_arrival_at')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('The alert has changed already. Refresh the page and try again.');

  const responsePatch: Record<string, unknown> = { sos_id: sosId, updated_at: now };
  if (nextStatus === 'acknowledged') responsePatch.acknowledged_at = now;
  if (nextStatus === 'resolved') responsePatch.resolved_at = now;
  if (nextStatus === 'cancelled') responsePatch.cancelled_at = now;
  if (eta) responsePatch.estimated_arrival_at = eta;

  const { error: responseError } = await admin
    .from('sos_response_assignments')
    .upsert(responsePatch, { onConflict: 'sos_id' });
  if (responseError) throw new Error(responseError.message);

  await recordActivity({ sos_id: sosId, action: 'status_changed', old_status: currentStatus, new_status: nextStatus });

  if (nextStatus === 'acknowledged') {
    const etaText = eta
      ? ` OSEM currently estimates arrival at ${formatEta(eta)}.`
      : ' OSEM will send you an estimated arrival time when it is available.';
    await notifyStudent(
      alert.user_id,
      'Your SOS has been acknowledged',
      `OSEM has acknowledged your emergency alert and is coordinating a response.${etaText}`,
      'SOS_ACKNOWLEDGED',
    );
  } else if (nextStatus === 'resolved') {
    await notifyStudent(
      alert.user_id,
      'Your SOS response is complete',
      'OSEM has marked your emergency alert as resolved. If you still need help, please contact campus security.',
      'SOS_RESOLVED',
    );
  } else if (nextStatus === 'cancelled') {
    await notifyStudent(
      alert.user_id,
      'SOS alert cancelled',
      'Your SOS alert has been cancelled by the response team.',
      'SOS_CANCELLED',
    );
  }

  return data;
}

async function assignOfficer(body: Record<string, unknown>) {
  const sosId = String(body.sosId ?? '');
  const officerId = String(body.officerId ?? '');
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
  const eta = parseEta(body.estimatedArrivalAt);
  const alert = await requireDemoAlert(sosId);
  if (!['active', 'acknowledged'].includes(alert.status)) throw new Error('Officers can only be assigned to active or acknowledged alerts.');

  const { data: officer, error: officerError } = await admin
    .from('osem_officers')
    .select('id, full_name, role_title, duty_status, is_active')
    .eq('id', officerId)
    .eq('is_active', true)
    .eq('duty_status', 'on_duty')
    .maybeSingle();
  if (officerError) throw new Error(officerError.message);
  if (!officer) throw new Error('The selected officer is not currently on duty.');

  const now = new Date().toISOString();
  const assignmentPatch: Record<string, unknown> = {
    sos_id: sosId,
    assigned_officer_id: officerId,
    assignment_note: note || null,
    updated_at: now,
  };
  if (eta) assignmentPatch.estimated_arrival_at = eta;

  const { error } = await admin.from('sos_response_assignments').upsert(assignmentPatch, { onConflict: 'sos_id' });
  if (error) throw new Error(error.message);

  if (eta) {
    const { error: alertError } = await admin
      .from('SOSAlert')
      .update({ estimated_arrival_at: eta, updated_at: now })
      .eq('sosID', sosId)
      .eq('is_fyp_demo', true);
    if (alertError) throw new Error(alertError.message);
  }

  await recordActivity({
    sos_id: sosId,
    action: 'officer_assigned',
    officer_id: officerId,
    note: note || null,
  });

  if (eta) {
    await recordActivity({
      sos_id: sosId,
      action: 'eta_updated',
      officer_id: officerId,
      note: `Estimated arrival: ${formatEta(eta)}`,
    });
    await notifyStudent(
      alert.user_id,
      'OSEM officer assigned',
      `${officer.full_name} has been assigned to your SOS response. Estimated arrival: ${formatEta(eta)}.`,
      'SOS_ETA_UPDATED',
    );
  } else {
    await notifyStudent(
      alert.user_id,
      'OSEM officer assigned',
      `${officer.full_name} has been assigned to respond to your SOS alert. An arrival estimate will be shared when available.`,
      'SOS_ACKNOWLEDGED',
    );
  }

  return { sos_id: sosId, officer, estimated_arrival_at: eta };
}

async function updateEta(body: Record<string, unknown>) {
  const sosId = String(body.sosId ?? '');
  const eta = parseEta(body.estimatedArrivalAt, true);
  const alert = await requireDemoAlert(sosId);
  if (!['active', 'acknowledged'].includes(alert.status)) {
    throw new Error('An arrival estimate can only be updated for active or acknowledged alerts.');
  }
  return saveEta(sosId, eta!, alert.user_id);
}

async function addNote(body: Record<string, unknown>) {
  const sosId = String(body.sosId ?? '');
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (!note) throw new Error('Write a response note before saving.');
  if (note.length > 2000) throw new Error('Response notes must be 2,000 characters or fewer.');
  await requireDemoAlert(sosId);
  await recordActivity({ sos_id: sosId, action: 'note_added', note });
  return { saved: true };
}

async function getHistory(body: Record<string, unknown>) {
  const sosId = String(body.sosId ?? '');
  await requireDemoAlert(sosId);
  const { data, error } = await admin
    .from('sos_activity_logs')
    .select('id, sos_id, action, old_status, new_status, officer_id, note, created_at')
    .eq('sos_id', sosId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);

  const officerIds = [...new Set((data ?? []).map((row) => row.officer_id).filter(Boolean))];
  let officers: Array<Record<string, unknown>> = [];
  if (officerIds.length) {
    const { data: officerRows, error: officerError } = await admin
      .from('osem_officers')
      .select('id, full_name, role_title')
      .in('id', officerIds);
    if (officerError) throw new Error(officerError.message);
    officers = officerRows ?? [];
  }
  const officerMap = new Map(officers.map((officer) => [officer.id, officer]));
  return (data ?? []).map((entry) => ({
    ...entry,
    officer: entry.officer_id ? officerMap.get(entry.officer_id) ?? null : null,
  }));
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'SOS management backend is not configured.' }, 500);

  try {
    const body = await request.json();
    const action = String(body.action ?? '');
    let data: unknown;

    switch (action) {
      case 'list': data = await listAlerts(); break;
      case 'officers': data = await listOfficers(); break;
      case 'update_status': data = await updateStatus(body); break;
      case 'assign_officer': data = await assignOfficer(body); break;
      case 'update_eta': data = await updateEta(body); break;
      case 'add_note': data = await addNote(body); break;
      case 'history': data = await getHistory(body); break;
      default: return json({ error: 'Unsupported SOS management action.' }, 400);
    }

    return json({ data });
  } catch (error) {
    console.error('SOS management error:', error);
    return json({ error: error instanceof Error ? error.message : 'Unexpected SOS management error.' }, 400);
  }
});
