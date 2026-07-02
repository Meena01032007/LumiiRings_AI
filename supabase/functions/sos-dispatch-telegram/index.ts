// @ts-ignore
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// @ts-ignore
Deno.serve(async (req) => {
  // Handle CORS preflight requests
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
    const { user_id, message, location_link, audio_url, is_audio, clip_number } = body;

    if (!user_id) {
       return Response.json({ error: "Missing user_id" }, { status: 400, headers: corsHeaders })
    }

    // 1. Fetch trusted contacts
    const { data: contacts, error } = await supabase
      .from("trusted_contacts")
      .select("telegram_id")
      .eq("user_id", user_id);

    if (error) {
      console.error("DB error:", error);
      return Response.json({ error: "DB fetch failed" }, { status: 500, headers: corsHeaders });
    }

    if (!contacts || contacts.length === 0) {
      return Response.json({ error: "No trusted contacts found" }, { status: 404, headers: corsHeaders });
    }

    console.log("Contacts found:", contacts);

    let username = "The user";
    if (user_id) {
       const { data: profile } = await supabase.from('profiles').select('username, first_name, full_name').eq('id', user_id).single();
       if (profile) {
           username = profile.username || profile.full_name || profile.first_name || "The user";
       }
    }

    // 2. Prepare SOS message
    let text = "";

    if (is_audio) {
      text = `🎤 Audio Evidence Received\n\nAudio Clip ${clip_number || '1'}\n\n🔗 Audio URL:\n${audio_url}`;
    } else if (message && !message.includes('Your trusted contact needs help immediately')) {
      text = message;
      if (location_link && !text.includes('📍 Live Location') && !text.includes('📍 Location')) {
        text += `\n\n📍 Live Location:\n${location_link}`;
      }
    } else {
      text = `🚨 SOS ALERT!\n\n${username} is in danger and may need immediate assistance.\n\n📍 Live Location:\n${location_link || 'Location unavailable'}\n\nPlease check on them immediately.`;
    }

    // 3. Send Telegram message to all contacts
    const results = [];

    for (const c of contacts) {
      const chatId = c.telegram_id;
      if (!chatId) continue;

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
      console.log("Sent to:", chatId, result);

      results.push({
        chat_id: chatId,
        ok: result.ok,
      });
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
