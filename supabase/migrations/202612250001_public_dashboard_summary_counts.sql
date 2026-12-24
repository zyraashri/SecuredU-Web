
CREATE OR REPLACE FUNCTION public.public_dashboard_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$

WITH incident_stats AS (
    SELECT
        COUNT(*)::integer AS total_cases,

        COUNT(*) FILTER (
            WHERE status = 'submitted'
        )::integer AS submitted_cases,

        COUNT(*) FILTER (
            WHERE status = 'under_review'
        )::integer AS under_review_cases,

        COUNT(*) FILTER (
            WHERE status = 'in_progress'
        )::integer AS in_progress_cases,

        COUNT(*) FILTER (
            WHERE status = 'resolved'
        )::integer AS resolved_cases,

        COUNT(*) FILTER (
            WHERE status = 'rejected'
        )::integer AS rejected_cases,

        COUNT(*) FILTER (
            WHERE status IN ('submitted', 'under_review')
        )::integer AS pending_cases

    FROM public.incident_reports
),

sos_stats AS (
    SELECT
        COUNT(*)::integer AS total_sos,

        COUNT(*) FILTER (
            WHERE status = 'active'
        )::integer AS active_sos,

        COUNT(*) FILTER (
            WHERE status = 'acknowledged'
        )::integer AS acknowledged_sos,

        COUNT(*) FILTER (
            WHERE status = 'resolved'
        )::integer AS resolved_sos,

        COUNT(*) FILTER (
            WHERE status = 'cancelled'
        )::integer AS cancelled_sos

    FROM public."SOSAlert"
),

days AS (
    SELECT generated_day::date AS activity_date
    FROM generate_series(
        (current_date - 6)::timestamp,
        current_date::timestamp,
        interval '1 day'
    ) AS generated_day
),

weekly_counts AS (
    SELECT
        d.activity_date,
        COUNT(ir.id)::integer AS report_count

    FROM days d

    LEFT JOIN public.incident_reports ir
        ON ir.created_at >= d.activity_date
        AND ir.created_at < d.activity_date + 1

    GROUP BY d.activity_date
)

SELECT jsonb_build_object(

    'success', true,
    'generatedAt', now(),

    -- INCIDENT STATISTICS
    'totalCases', i.total_cases,
    'totalCasesSuppressed', false,

    'submittedCases', i.submitted_cases,
    'submittedCasesSuppressed', false,

    'underReviewCases', i.under_review_cases,
    'underReviewCasesSuppressed', false,

    'inProgressCases', i.in_progress_cases,
    'inProgressCasesSuppressed', false,

    'resolvedCases', i.resolved_cases,
    'resolvedCasesSuppressed', false,

    'rejectedCases', i.rejected_cases,
    'rejectedCasesSuppressed', false,

    'pendingCases', i.pending_cases,
    'pendingCasesSuppressed', false,

    -- SOS STATISTICS
    'totalSosAlerts', s.total_sos,
    'totalSosAlertsSuppressed', false,

    'activeSosAlerts', s.active_sos,
    'activeSosAlertsSuppressed', false,

    'acknowledgedSosAlerts', s.acknowledged_sos,
    'acknowledgedSosAlertsSuppressed', false,

    'resolvedSosAlerts', s.resolved_sos,
    'resolvedSosAlertsSuppressed', false,

    'cancelledSosAlerts', s.cancelled_sos,
    'cancelledSosAlertsSuppressed', false,

    -- WEEKLY ACTIVITY
    'weeklyActivity', (
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'date', activity_date,
                    'day', to_char(activity_date, 'Dy'),
                    'value', report_count,
                    'suppressed', false
                )
                ORDER BY activity_date
            ),
            '[]'::jsonb
        )
        FROM weekly_counts
    )
)

FROM incident_stats i
CROSS JOIN sos_stats s;

$function$;
