// @ts-ignore
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// @ts-ignore
Deno.serve(async (req) => {
  try {
    // Check if it's a valid request
    if (req.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405 })
    }

    // Parse the webhook payload
    const payload = await req.json()
    console.log("Incoming webhook payload:", JSON.stringify(payload, null, 2))

    // Ensure it's an INSERT operation (from Supabase Database Webhooks)
    if (payload.type !== 'INSERT' || !payload.record) {
      return new Response('Not an INSERT event', { status: 400 })
    }

    const { 
      id: alertId, 
      user_id, 
      latitude, 
      longitude, 
      audio_url,
      message: recordMessage,
      created_at
    } = payload.record

    if (!user_id) {
      return new Response(JSON.stringify({ error: "Missing user_id in payload" }), { status: 400 })
    }

    // Read environment variables
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const telegramBotToken = Deno.env.get('TELEGRAM_BOT_TOKEN')

    if (!supabaseUrl || !supabaseServiceKey || !telegramBotToken) {
      const errorMsg = 'Missing environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or TELEGRAM_BOT_TOKEN'
      console.error(errorMsg)
      throw new Error(errorMsg)
    }

    // Initialize Supabase Client with the Service Role Key to bypass RLS
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Query trusted_contacts where trusted_contacts.user_id = payload.record.user_id
    const { data: trustedContacts, error: contactsError } = await supabase
      .from('trusted_contacts')
      .select('telegram_id')
      .eq('user_id', user_id)

    if (contactsError) {
      console.error("Database query failure:", contactsError)
      throw new Error(`Failed to fetch trusted contacts: ${contactsError.message}`)
    }

    if (!trustedContacts || trustedContacts.length === 0) {
      console.log(`Number of trusted contacts found: 0 for user ${user_id}`)
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "No trusted contacts found", 
          successCount: 0, 
          failCount: 0,
          errorDetails: []
        }), 
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    }

    console.log(`Number of trusted contacts found: ${trustedContacts.length}`)

    // Filter contacts to only those with a telegram_id
    const validContacts = trustedContacts.filter(c => c.telegram_id)

    if (validContacts.length === 0) {
      console.log("No valid telegram_ids found for the trusted contacts.")
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "No trusted contacts with Telegram ID found", 
          successCount: 0, 
          failCount: 0,
          errorDetails: []
        }), 
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    }

    const telegramIds = validContacts.map(c => c.telegram_id)
    console.log("Telegram IDs being contacted:", telegramIds)

    function formatTimestamp(dateStr?: string) {
      const date = dateStr ? new Date(dateStr) : new Date();
      if (isNaN(date.getTime())) return dateStr || 'Unknown time';
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const day = String(date.getDate()).padStart(2, '0');
      const month = months[date.getMonth()];
      const year = date.getFullYear();

      let hours = date.getHours();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      const hh = String(hours).padStart(2, '0');
      const mm = String(date.getMinutes()).padStart(2, '0');
      const ss = String(date.getSeconds()).padStart(2, '0');

      let tz = 'IST';
      try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date);
        const tzPart = parts.find(p => p.type === 'timeZoneName');
        if (tzPart && tzPart.value) {
          tz = tzPart.value;
        }
      } catch (e) { }

      return `${day} ${month} ${year}, ${hh}:${mm}:${ss} ${ampm} ${tz}`;
    }

    let username = "User";
    if (user_id) {
       const { data: profile } = await supabase.from('profiles').select('username').eq('id', user_id).single();
       if (profile?.username) {
           username = profile.username;
       }
    }

    const locationLink = (latitude && longitude) 
      ? `https://maps.google.com/?q=${latitude},${longitude}` 
      : 'https://maps.google.com/?q=0,0';
    const timestampStr = formatTimestamp(created_at);
    const audioStr = audio_url || 'Pending...';
      
    const message = recordMessage || `🚨🚨🚨 ALERT 🚨🚨🚨\n\n⚠️⚠️⚠️ ${username} is in danger ⚠️⚠️⚠️\n\n🕒 Timestamp: ${timestampStr}\n\n📍 Live Location:\n${locationLink}\n\n🎤 Audio Recording:\n${audioStr}\n\nPlease check on them immediately.`;

    let successCount = 0
    let failCount = 0
    const errorDetails: any[] = []

    // Loop through every trusted contact and send Telegram message
    for (const chatId of telegramIds) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: message,
            }),
          }
        )

        const result = await response.json()
        console.log(`Telegram API response for chatId ${chatId}:`, JSON.stringify(result))

        if (result.ok) {
          successCount++
        } else {
          failCount++
          errorDetails.push({
            telegram_id: chatId,
            error: "Telegram API Error",
            description: result.description || "Unknown error from Telegram"
          })
        }
      } catch (err) {
        console.error(`Telegram API failure for chatId ${chatId}:`, err)
        failCount++
        errorDetails.push({
          telegram_id: chatId,
          error: "Fetch Error",
          message: err instanceof Error ? err.message : String(err)
        })
      }
    }

    console.log(`Final Results - Success count: ${successCount}, Failure count: ${failCount}`)

    return new Response(
      JSON.stringify({ 
        success: true, 
        successCount, 
        failCount, 
        errorDetails 
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    )

  } catch (error) {
    console.error("Fatal Error in Edge Function:", error)
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error instanceof Error ? error.message : String(error)
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }
})
