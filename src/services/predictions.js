import { DEMO, supabase } from './supabase.js';

export async function getPrediction(horizon) {
  if (import.meta.env.DEV && DEMO) return (await import('./demoData.js')).demoPrediction(horizon);
  if (!supabase) throw new Error('Supabase is not set up. Check .env.local.');
  const { data, error } = await supabase.from('predictions').select('generated_at, payload').eq('horizon', horizon).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('No forecast yet. Run python src/ml/predict.py first.');
  return { generatedAt: data.generated_at, ...data.payload };
}
