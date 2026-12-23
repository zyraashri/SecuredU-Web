import { DEMO, supabase } from './supabase.js';

// Deliberately fictional records for local UI development only.
// They are never returned in a production build.
const DEMO_ALERTS = [
  {
    sosID: 'DEMO-SOS-001',
    user_id: 'demo-student-001',
    gpsLocation: 'IIUM Gombak Campus · Mahallah area',
    latitude: 3.2565,
    longitude: 101.7325,
    status: 'active',
    timestamp: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
  },
  {
    sosID: 'DEMO-SOS-002',
    user_id: 'demo-student-002',
    gpsLocation: 'IIUM Gombak Campus · Main road',
    latitude: 3.251,
    longitude: 101.7345,
    status: 'acknowledged',
    timestamp: new Date(Date.now() - 28 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 19 * 60 * 1000).toISOString(),
  },
  {
    sosID: 'DEMO-SOS-003',
    user_id: 'demo-student-003',
    gpsLocation: 'IIUM Gombak Campus · Academic area',
    latitude: 3.2552,
    longitude: 101.736,
    status: 'resolved',
    timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    updated_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
];

function assertAuthorisedStaff(session) {
  if (!session?.user) {
    throw new Error(
      'No authenticated OSEM session was found. Live SOS access must be opened with an authorised Supabase staff session.',
    );
  }

  const role = session.user.app_metadata?.role;
  if (!['staff', 'admin'].includes(role)) {
    throw new Error(
      'This account does not have an authorised OSEM staff/admin role. Ask the OSEM system administrator to grant access.',
    );
  }
}

async function getAuthorisedSession() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check the website environment settings.');
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);

  assertAuthorisedStaff(data.session);
  return data.session;
}

export async function getSosAlerts() {
  if (DEMO) return DEMO_ALERTS.map((alert) => ({ ...alert }));

  await getAuthorisedSession();

  const { data, error } = await supabase
    .from('SOSAlert')
    .select('sosID, user_id, gpsLocation, latitude, longitude, status, timestamp, updated_at')
    .order('timestamp', { ascending: false })
    .limit(200);

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function updateSosStatus(sosId, nextStatus, currentStatus) {
  if (!['acknowledged', 'resolved'].includes(nextStatus)) {
    throw new Error('Unsupported SOS status change.');
  }

  if (DEMO) {
    return {
      sosID: sosId,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    };
  }

  await getAuthorisedSession();

  const { data, error } = await supabase
    .from('SOSAlert')
    .update({ status: nextStatus })
    .eq('sosID', sosId)
    .eq('status', currentStatus)
    .select('sosID, status, updated_at')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) {
    throw new Error(
      'The SOS alert was not updated. It may have changed already, or your database permissions do not allow this action.',
    );
  }

  return data;
}

export function subscribeToSosAlerts(onChange) {
  if (DEMO || !supabase) return () => {};

  const channel = supabase
    .channel('osem-sos-alerts')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'SOSAlert' },
      onChange,
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
