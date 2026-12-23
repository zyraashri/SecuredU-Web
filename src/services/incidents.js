import { supabase } from './supabase.js';

const PAGE_SIZE = 10;
const STORAGE_BUCKET = 'incident-evidence';

export const INCIDENT_STATUSES = [
  'submitted',
  'under_review',
  'in_progress',
  'resolved',
  'rejected',
];

export const INCIDENT_STATUS_LABELS = {
  submitted: 'Submitted',
  under_review: 'Under review',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

function getClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }

  return supabase;
}

// ------------------------------------------
// INCIDENT STATISTICS
// ------------------------------------------

export async function getIncidentStats() {
  const db = getClient();

  const countFor = async (status) => {
    let query = db
      .from('incident_reports')
      .select('id', { count: 'exact', head: true });

    if (status) query = query.eq('status', status);

    const { count, error } = await query;
    if (error) throw new Error(error.message);
    return count ?? 0;
  };

  const [total, submitted, under_review, in_progress, resolved, rejected] = await Promise.all([
    countFor(null),
    countFor('submitted'),
    countFor('under_review'),
    countFor('in_progress'),
    countFor('resolved'),
    countFor('rejected'),
  ]);

  return { total, submitted, under_review, in_progress, resolved, rejected };
}

// ------------------------------------------
// OFFICERS
// ------------------------------------------

export async function getOfficers({ includeInactive = false } = {}) {
  const db = getClient();
  let query = db
    .from('osem_officers')
    .select('id, full_name, role_title, duty_status, is_active')
    .order('full_name', { ascending: true });

  if (!includeInactive) query = query.eq('is_active', true);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

// ------------------------------------------
// INCIDENT RECORDS
// ------------------------------------------

export async function getIncidents({
  status = 'all',
  category = 'all',
  location = 'all',
  search = '',
  page = 1,
} = {}) {
  const db = getClient();

  let query = db
    .from('incident_reports')
    .select(
      `id,
       case_id,
       title,
       category_code,
       location_code,
       incident_at,
       status,
       assigned_officer_id,
       created_at`,
      { count: 'exact' },
    )
    .order('created_at', { ascending: false });

  if (status !== 'all') query = query.eq('status', status);
  if (category !== 'all') query = query.eq('category_code', category);
  if (location !== 'all') query = query.eq('location_code', location);

  const term = search.trim();
  if (term) {
    // Search by case ID and title. Remove PostgREST filter delimiters from user input.
    const safeTerm = term.replace(/[(),]/g, ' ').trim();
    if (safeTerm) {
      query = query.or(`case_id.ilike.%${safeTerm}%,title.ilike.%${safeTerm}%`);
    }
  }

  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  const { data, error, count } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);

  const rows = data ?? [];
  const officerIds = [...new Set(rows.map((row) => row.assigned_officer_id).filter(Boolean))];
  let officerById = {};

  if (officerIds.length) {
    const { data: officers, error: officerError } = await db
      .from('osem_officers')
      .select('id, full_name')
      .in('id', officerIds);
    if (officerError) throw new Error(officerError.message);
    officerById = Object.fromEntries((officers ?? []).map((officer) => [officer.id, officer]));
  }

  return {
    rows: rows.map((row) => ({
      ...row,
      assigned_officer: officerById[row.assigned_officer_id] ?? null,
    })),
    total: count ?? 0,
    pageSize: PAGE_SIZE,
  };
}

// ------------------------------------------
// INCIDENT DETAILS, EVIDENCE AND HISTORY
// ------------------------------------------

export async function getIncidentDetails(reportId) {
  const db = getClient();

  const { data: report, error: reportError } = await db
    .from('incident_reports')
    .select(`
      id,
      case_id,
      user_id,
      title,
      category_code,
      location_code,
      description,
      incident_at,
      status,
      contact_name,
      contact_email,
      assigned_officer_id,
      created_at
    `)
    .eq('id', reportId)
    .maybeSingle();

  if (reportError) throw new Error(reportError.message);
  if (!report) throw new Error('Incident report not found.');

  const profilePromise = report.user_id
    ? db
      .from('profiles')
      .select('id, full_name, user_type')
      .eq('id', report.user_id)
      .maybeSingle()
    : Promise.resolve({ data: null, error: null });

  const [profileResult, evidenceResult, statusResult, assignmentResult, officers] = await Promise.all([
    profilePromise,
    db
      .from('incident_evidence')
      .select('id, report_id, kind, file_name, storage_path, size_bytes, created_at')
      .eq('report_id', report.id)
      .order('created_at', { ascending: true }),
    db
      .from('incident_status_history')
      .select('id, previous_status, new_status, notes, created_at')
      .eq('report_id', report.id)
      .order('created_at', { ascending: true }),
    db
      .from('incident_assignment_history')
      .select('id, previous_officer_id, new_officer_id, notes, created_at')
      .eq('report_id', report.id)
      .order('created_at', { ascending: true }),
    getOfficers({ includeInactive: true }),
  ]);

  if (profileResult.error) throw new Error(profileResult.error.message);
  if (evidenceResult.error) throw new Error(evidenceResult.error.message);
  if (statusResult.error) throw new Error(statusResult.error.message);
  if (assignmentResult.error) throw new Error(assignmentResult.error.message);

  const evidence = await Promise.all((evidenceResult.data ?? []).map(async (item) => {
    const { data, error } = await db.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(item.storage_path, 5 * 60);

    return { ...item, signedUrl: error ? null : data?.signedUrl ?? null };
  }));

  const officerById = Object.fromEntries(officers.map((officer) => [officer.id, officer]));
  const assignedOfficer = officerById[report.assigned_officer_id] ?? null;
  const assignmentHistory = (assignmentResult.data ?? []).map((entry) => ({
    ...entry,
    previous_officer: entry.previous_officer_id
      ? officerById[entry.previous_officer_id] ?? null
      : null,
    new_officer: entry.new_officer_id
      ? officerById[entry.new_officer_id] ?? null
      : null,
  }));

  return {
    ...report,
    reporter_profile: profileResult.data ?? null,
    assigned_officer: assignedOfficer,
    evidence,
    status_history: statusResult.data ?? [],
    assignment_history: assignmentHistory,
    officers,
  };
}

// ------------------------------------------
// SEQUENTIAL STATUS WORKFLOW
// ------------------------------------------

export async function updateIncidentStatus(reportId, nextStatus, notes = '') {
  if (!INCIDENT_STATUSES.includes(nextStatus) || nextStatus === 'submitted') {
    throw new Error('Unsupported incident status change.');
  }

  const db = getClient();
  const { data, error } = await db.rpc('advance_incident_case', {
    p_report_id: reportId,
    p_next_status: nextStatus,
    p_notes: notes.trim() || null,
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.message || 'The case status could not be updated.');
  return data;
}

// ------------------------------------------
// OFFICER ASSIGNMENT AND REASSIGNMENT
// ------------------------------------------

export async function assignIncidentOfficer(reportId, officerId, notes = '') {
  const db = getClient();
  const { data, error } = await db.rpc('assign_incident_officer', {
    p_report_id: reportId,
    p_officer_id: officerId || null,
    p_notes: notes.trim() || null,
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.message || 'The officer assignment could not be saved.');
  return data;
}

// ------------------------------------------
// REALTIME SUBSCRIPTION
// ------------------------------------------

export function subscribeToIncidents(onChange) {
  if (!supabase) return () => {};

  const channel = supabase
    .channel('osem-incident-management')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incident_reports' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incident_evidence' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incident_status_history' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'incident_assignment_history' }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export const INCIDENT_PAGE_SIZE = PAGE_SIZE;
