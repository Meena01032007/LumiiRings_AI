// @ts-ignore
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// @ts-ignore
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!BOT_TOKEN || !supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing environment variables');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const body = await req.json();
    const { user_id, latitude, longitude, audio_url, created_at, timestamp, trigger_source, event_type } = body;

    if (!user_id) {
       return Response.json({ error: "Missing user_id" }, { status: 400, headers: corsHeaders })
    }

    let alert = null;
    const { data: alertsData } = await supabase.from('sos_alerts').select('*').eq('user_id', user_id).order('created_at', { ascending: false }).limit(1);
    if (alertsData && alertsData.length > 0) {
      alert = alertsData[0];
    }

    const lat = latitude ?? alert?.latitude;
    const lon = longitude ?? alert?.longitude;
    const audioUrl = audio_url ?? alert?.audio_url;
    const createdAtStr = created_at ?? timestamp ?? alert?.created_at ?? new Date().toISOString();
    const triggerSource = trigger_source ?? alert?.trigger_source ?? 'MANUAL';

    // 1. Fetch trusted contacts
    const { data: contacts, error } = await supabase
      .from("trusted_contacts")
      .select("telegram_id")
      .eq("user_id", user_id);

    if (error) {
      console.error("DB error:", error);
      return Response.json({ error: "DB fetch failed" }, { status: 500, headers: corsHeaders });
    }

    const seen = new Set();
    const validContacts = (contacts || [])
      .map(c => String(c.telegram_id || '').trim())
      .filter(tid => {
        if (!tid || seen.has(tid)) return false;
        seen.add(tid);
        return true;
      });

    if (validContacts.length === 0) {
      return Response.json({ error: "No trusted contacts found" }, { status: 404, headers: corsHeaders });
    }

    let username = "User";
    const { data: profile } = await supabase.from('profiles').select('username').eq('id', user_id).maybeSingle();
    if (profile?.username) {
      username = profile.username;
    }

    const locationLink = (lat !== undefined && lat !== null && lon !== undefined && lon !== null)
      ? `https://www.google.com/maps?q=${lat},${lon}`
      : 'https://www.google.com/maps?q=0,0';
    const audioStr = audioUrl || 'Pending...';

    // 2. Prepare SOS message
    let text = "";
    if (event_type === 'ENDED') {
      text = [
        '✅ SOS ENDED',
        '',
        `${username} is no longer in emergency mode.`,
        '',
        'End Time:',
        `${createdAtStr}`
      ].join('\n');
    } else if (event_type === 'UPDATE') {
      text = [
        '🚨 SOS UPDATE 🚨',
        '',
        `${username} is still in danger.`,
        '',
        'Time:',
        `${createdAtStr}`,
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
    } else {
      text = [
        '🚨 SOS ALERT 🚨',
        '',
        `${username} is in danger and needs your help.`,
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
    }

    // 3. Send Telegram message to all contacts
    const results = [];

    for (const chatId of validContacts) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: text,
            }),
          }
        );

        const result = await response.json();

        if (result.ok) {
          console.log(`[Telegram] Message sent to ${chatId}`);
          results.push({ chat_id: chatId, ok: true });
        } else {
          console.log(`[Telegram] Failed for ${chatId}`);
          results.push({ chat_id: chatId, ok: false });
        }
      } catch (err) {
        console.log(`[Telegram] Failed for ${chatId}`);
        results.push({ chat_id: chatId, ok: false });
      }
    }

    return Response.json({
      success: true,
      sent_to: results,
    }, { status: 200, headers: corsHeaders });

  } catch (err) {
    console.error("SOS ERROR:", err);
    return Response.json(
      { error: "Internal server error" }, 
      { status: 500, headers: corsHeaders }
    );
  }
})
