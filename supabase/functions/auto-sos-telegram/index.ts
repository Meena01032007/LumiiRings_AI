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
      throw new Error('Server config missing: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or TELEGRAM_BOT_TOKEN');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const record = body.record || body;

    if (!record || !record.user_id) {
      return Response.json(
        { error: 'Invalid webhook payload: Missing record or user_id' },
        { status: 400, headers: corsHeaders }
      );
    }

    const sessionId = record.session_id;
    const userId = record.user_id;

    // Step 1: Fetch Latest SOS Alert
    let alert = null;
    let query = supabase.from('sos_alerts').select('*').eq('user_id', userId);
    if (sessionId) {
      query = query.eq('session_id', sessionId);
    }
    const { data: alertsData, error: alertError } = await query.order('created_at', { ascending: false }).limit(1);

    if (alertError) throw alertError;
    alert = alertsData?.[0] || record;

    let username = "User";
    const { data: profile } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
    if (profile?.username) {
      username = profile.username;
    }

    // Step 3: Get Trusted Contacts
    const { data: trustedContacts, error: contactsError } = await supabase
      .from('trusted_contacts')
      .select('telegram_id')
      .eq('user_id', userId);

    if (contactsError) throw contactsError;

    const seen = new Set();
    const recipients = (trustedContacts || [])
      .map(c => String(c.telegram_id || '').trim())
      .filter(tid => {
        if (!tid || seen.has(tid)) return false;
        seen.add(tid);
        return true;
      });

    if (recipients.length === 0) {
      console.log('No Telegram recipients found for user:', userId);
      return Response.json({ success: true, message: 'No recipients to notify' }, { headers: corsHeaders });
    }

    const latitude = alert.latitude;
    const longitude = alert.longitude;
    const locationLink = (latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null)
      ? `https://www.google.com/maps?q=${latitude},${longitude}`
      : 'https://www.google.com/maps?q=0,0';
    const audioStr = alert.audio_url || 'Pending...';
    const createdAtStr = alert.created_at || new Date().toISOString();

    const message = [
      '🚨 AUTOMATIC SOS ALERT 🚨',
      '',
      `${username} is in danger and needs your help.`,
      '',
      'Automatic emergency detection has been triggered.',
      '',
      'Time:',
      `${createdAtStr}`,
      '',
      'Live Location:',
      `${locationLink}`,
      '',
      'Audio Recording:',
      `${audioStr}`,
      '',
      'Please respond immediately.'
    ].join('\n');

    let successCount = 0;
    let failedCount = 0;

    for (const chatId of recipients) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message
          })
        });

        if (res.ok) {
          successCount++;
          console.log(`[Telegram] Message sent to ${chatId}`);
        } else {
          failedCount++;
          console.log(`[Telegram] Failed for ${chatId}`);
        }
      } catch (err) {
        failedCount++;
        console.log(`[Telegram] Failed for ${chatId}`);
      }
    }

    console.log('AUTO SOS TRIGGERED');
    console.log('RECIPIENTS:', recipients.length);
    console.log('SUCCESS:', successCount);
    console.log('FAILED:', failedCount);

    return Response.json(
      { success: true, successCount, failedCount, recipients: recipients.length },
      { headers: corsHeaders }
    );

  } catch (error) {
    console.error('Webhook processing error:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders }
    );
  }
});
