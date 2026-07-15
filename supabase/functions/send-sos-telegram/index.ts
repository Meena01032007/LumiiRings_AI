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
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

    if (!telegramBotToken) {
      return Response.json(
        { error: 'TELEGRAM_BOT_TOKEN is not configured' },
        { status: 500, headers: corsHeaders },
      );
    }

    const body = await req.json();
    const userId = body.user_id;

    let supabase = null;
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (supabaseUrl && supabaseServiceKey) {
      supabase = createClient(supabaseUrl, supabaseServiceKey);
    }

    let alert = null;
    if (supabase && userId) {
      const { data } = await supabase.from('sos_alerts').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1);
      alert = data?.[0] || null;
    }

    const latitude = body.latitude ?? alert?.latitude;
    const longitude = body.longitude ?? alert?.longitude;
    const audioUrl = body.audio_url ?? alert?.audio_url;
    const createdAt = body.created_at ?? body.timestamp ?? alert?.created_at ?? new Date().toISOString();
    const triggerSource = body.trigger_source ?? alert?.trigger_source ?? 'MANUAL';
    const eventType = body.event_type;

    let username = "User";
    if (supabase && userId) {
      const { data: profile } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
      if (profile?.username) {
        username = profile.username;
      }
    }

    const recipients: Array<{ chatId: string; name?: string }> = [];

    if (Array.isArray(body.recipients) && body.recipients.length > 0) {
      for (const r of body.recipients) {
        if (r.chatId) {
          recipients.push({ chatId: String(r.chatId).trim(), name: r.name ?? '' });
        }
      }
    }

    if (supabase && userId) {
      const { data: trustedContacts } = await supabase.from('trusted_contacts').select('telegram_id, name').eq('user_id', userId);
      for (const c of (trustedContacts || [])) {
        if (c.telegram_id) {
          recipients.push({ chatId: String(c.telegram_id).trim(), name: c.name ?? '' });
        }
      }
    }

    const seen = new Set();
    const validRecipients = recipients.filter(r => {
      if (!r.chatId || seen.has(r.chatId)) return false;
      seen.add(r.chatId);
      return true;
    });

    if (validRecipients.length === 0) {
      return Response.json(
        { error: 'No trusted contacts with a Telegram ID found. Please add contacts with a Telegram ID.' },
        { status: 400, headers: corsHeaders },
      );
    }

    const locationLink = (latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null)
      ? `https://www.google.com/maps?q=${latitude},${longitude}`
      : 'https://www.google.com/maps?q=0,0';
    const audioStr = audioUrl || 'Pending...';

    let text = "";
    if (eventType === 'ENDED') {
      text = [
        '✅ SOS ENDED',
        '',
        `${username} is no longer in emergency mode.`,
        '',
        'End Time:',
        `${createdAt}`
      ].join('\n');
    } else if (eventType === 'UPDATE') {
      text = [
        '🚨 SOS UPDATE 🚨',
        '',
        `${username} is still in danger.`,
        '',
        'Time:',
        `${createdAt}`,
        '',
        'Latest Audio:',
        `${audioStr}`,
        '',
        'Live Location:',
        `${locationLink}`
      ].join('\n');
    } else if (String(triggerSource || '').toUpperCase() === 'AUTOMATIC') {
      text = [
        '🚨 AUTOMATIC SOS ALERT 🚨',
        '',
        `${username} is in danger and needs your help.`,
        '',
        'Automatic emergency detection has been triggered.',
        '',
        'Time:',
        `${createdAt}`,
        '',
        'Live Location:',
        `${locationLink}`,
        '',
        'Audio Recording:',
        `${audioStr}`,
        '',
        'Please respond immediately.'
      ].join('\n');
    } else {
      text = [
        '🚨 SOS ALERT 🚨',
        '',
        `${username} is in danger and needs your help.`,
        '',
        'Time:',
        `${createdAt}`,
        '',
        'Live Location:',
        `${locationLink}`,
        '',
        'Audio Recording:',
        `${audioStr}`,
        '',
        'Please respond immediately.'
      ].join('\n');
    }

    // Send to every trusted contact
    const results = await Promise.allSettled(
      validRecipients.map(async (recipient) => {
        try {
          const telegramResponse = await fetch(
            `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
            {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                chat_id: recipient.chatId,
                text,
              }),
            },
          );

          const payload = await telegramResponse.json().catch(() => ({}));
          if (!telegramResponse.ok) {
            throw new Error(payload.description ?? `Telegram delivery failed for chat ${recipient.chatId}`);
          }
          console.log(`[Telegram] Message sent to ${recipient.chatId}`);
          return { chatId: recipient.chatId, name: recipient.name, status: 'sent' };
        } catch (err) {
          console.log(`[Telegram] Failed for ${recipient.chatId}`);
          throw err;
        }
      }),
    );

    const sent = results
      .filter((r) => r.status === 'fulfilled')
      .map((r) => (r as PromiseFulfilledResult<{ chatId: string; name?: string; status: string }>).value);

    const failed = results
      .filter((r) => r.status === 'rejected')
      .map((r, i) => ({
        chatId: validRecipients[i]?.chatId,
        error: (r as PromiseRejectedResult).reason?.message ?? 'Unknown error',
      }));

    return Response.json(
      {
        sent: sent.length,
        failed: failed.length,
        total: validRecipients.length,
        recipients: sent,
        errors: failed,
        locationLink,
      },
      { headers: corsHeaders },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders },
    );
  }
});