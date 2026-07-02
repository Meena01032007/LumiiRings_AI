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

    // Read the webhook payload
    const body = await req.json();
    const record = body.record;

    if (!record || !record.session_id || !record.user_id) {
      return Response.json(
        { error: 'Invalid webhook payload: Missing record, session_id, or user_id' },
        { status: 400, headers: corsHeaders }
      );
    }

    const sessionId = record.session_id;
    const userId = record.user_id;

    // Step 1: Fetch Latest SOS Alert
    const { data: alertsData, error: alertError } = await supabase
      .from('sos_alerts')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (alertError) throw alertError;

    const alert = alertsData?.[0];

    if (!alert) {
      throw new Error('SOS alert not found');
    }

    // Step 3: Get Trusted Contacts
    const { data: trustedContacts, error: contactsError } = await supabase
      .from('trusted_contacts')
      .select('chat_id, telegram_id')
      .eq('user_id', userId);

    if (contactsError) throw contactsError;

    const recipients = (trustedContacts || [])
      .filter(c => c.chat_id || c.telegram_id)
      .map(c => c.chat_id || c.telegram_id);

    if (recipients.length === 0) {
      console.log('No Telegram recipients found for user:', userId);
      return Response.json({ success: true, message: 'No recipients to notify' }, { headers: corsHeaders });
    }

    // Step 2: Build Emergency Message
    const message = `
🚨 AUTOMATIC SOS ALERT 🚨

📍 Location:
https://maps.google.com/?q=${alert.latitude},${alert.longitude}

⚠️ Risk Level:
${alert.risk_level || 'UNKNOWN'}

🎤 Audio Evidence:
${alert.audio_url || 'Processing...'}

🕒 Time:
${alert.created_at}

This is an automatic emergency trigger. Please respond immediately.
`;

    // Step 4: Send Telegram Alerts (Auto Delivery)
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
        } else {
          const errBody = await res.text();
          console.error(`Telegram send failed for ${chatId}`, errBody);
          failedCount++;
        }
      } catch (err) {
        console.error(`Telegram fetch failed for ${chatId}`, err);
        failedCount++;
      }
    }

    // Step 5: Logging (Mandatory)
    console.log('AUTO SOS TRIGGERED');
    console.log('SESSION ID:', sessionId);
    console.log('ALERT ID:', alert.id);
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
