import { supabase } from './supabase.js';
import { getPrediction } from './predictions.js';

/**
 * Public dashboard data:
 * - incident/SOS counts come from the aggregate-only SQL RPC
 * - map markers use area-level prediction zones only
 * - raw heat points (which can represent precise incident coordinates) are not returned
 */
export async function getPublicDashboardSummary() {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    );
  }

  const { data, error } = await supabase.rpc('public_dashboard_summary');

  if (error) throw new Error(error.message);
  if (!data?.success) {
    throw new Error('The public dashboard summary could not be loaded.');
  }

  return data;
}

export async function getPublicDashboardData() {
  const summary = await getPublicDashboardSummary();

  // The forecast service provides campus-area centroids and risk bands.
  // Do not expose its raw heat array because those points can be precise.
  let zones = [];
  let mapError = '';

  try {
    const prediction = await getPrediction(30);
    zones = (prediction?.zones ?? [])
      .filter((zone) => (
        zone
        && typeof zone.name === 'string'
        && Number.isFinite(Number(zone.lat))
        && Number.isFinite(Number(zone.lng))
      ))
      .map((zone) => ({
        name: zone.name,
        level: ['High', 'Medium', 'Low'].includes(zone.level) ? zone.level : 'Low',
        lat: Number(zone.lat),
        lng: Number(zone.lng),
      }));
  } catch (error) {
    mapError = error?.message || 'Campus area map data is unavailable.';
  }

  return { summary, zones, mapError };
}
