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
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

    if (!supabaseUrl || !supabaseServiceKey || !telegramBotToken) {
      return Response.json(
        { error: `Server config missing: ${!telegramBotToken ? 'TELEGRAM_BOT_TOKEN not set in Supabase secrets' : 'other'}` },
        { status: 500, headers: corsHeaders }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const body = await req.json();
    const { userId, telegramChatId: bodyTelegramChatId } = body;

    if (!userId) {
      return Response.json({ error: 'userId is required' }, { status: 400, headers: corsHeaders });
    }

    // Resolve Telegram Chat ID: from request body first, then profile
    let targetChatId = bodyTelegramChatId?.toString().trim();

    if (!targetChatId) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('telegram_chat_id, phone')
        .eq('id', userId)
        .maybeSingle();
      targetChatId = profile?.telegram_chat_id || profile?.phone;
    }

    if (!targetChatId) {
      return Response.json(
        { error: 'No Telegram chat ID found. Please include your Telegram ID during signup.' },
        { status: 400, headers: corsHeaders }
      );
    }

    // Generate 6-digit OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    // Insert OTP — no `verified` column (dropped from schema)
    const { error: dbError } = await supabase
      .from('otp_verifications')
      .insert({ user_id: userId, otp_code: otp, purpose: 'REGISTER', expires_at: expiresAt });

    if (dbError) throw new Error(`DB insert error: ${dbError.message}`);

    // Send via Telegram
    const text = `🔐 *LumiiRing Verification*\n\nYour OTP code is:\n\`\`\`\n${otp}\n\`\`\`\nExpires in 5 minutes. Do not share it.`;
    const tgRes = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: targetChatId, text, parse_mode: 'Markdown' }),
    });

    if (!tgRes.ok) {
      const tgErr = await tgRes.json().catch(() => ({}));
      throw new Error(`Telegram error: ${tgErr.description ?? 'Failed to send'}`);
    }

    return Response.json({ sent: true, debugOtp: otp }, { headers: corsHeaders });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders }
    );
  }
});
