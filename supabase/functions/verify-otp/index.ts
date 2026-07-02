import { createClient } from '@supabase/supabase-js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseServiceKey) {
      return Response.json({ error: 'Server configuration missing' }, { status: 500, headers: corsHeaders });
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { userId, otp } = await req.json();

    if (!userId || !otp) {
      return Response.json({ error: 'userId and otp are required' }, { status: 400, headers: corsHeaders });
    }

    // Find matching, unexpired OTP (no `verified` column — dropped from schema)
    const { data: otps, error: selectError } = await supabase
      .from('otp_verifications')
      .select('id')
      .eq('user_id', userId)
      .eq('otp_code', otp)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1);

    if (selectError) throw new Error(`DB query error: ${selectError.message}`);

    if (!otps || otps.length === 0) {
      return Response.json(
        { verified: false, error: 'OTP is invalid or expired' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Delete the used OTP (prevents reuse — replaces the old verified=true pattern)
    await supabase.from('otp_verifications').delete().eq('id', otps[0].id);

    // Mark profile as verified
    await supabase.from('profiles').update({ is_verified: true }).eq('id', userId);

    // Auto-confirm email in Supabase Auth (so signInWithPassword works without email link)
    const { error: authUpdateError } = await supabase.auth.admin.updateUserById(userId, {
      email_confirm: true,
    });
    if (authUpdateError) {
      console.warn(`Could not auto-confirm email: ${authUpdateError.message}`);
    }

    return Response.json({ verified: true }, { headers: corsHeaders });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders }
    );
  }
});
