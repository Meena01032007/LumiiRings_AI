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

    const record = payload.record || (payload.user_id ? payload : null)
    if (!record) {
      return new Response('Missing SOS record or user_id in payload', { status: 400 })
    }

    const { 
      id: alertId, 
      user_id, 
      latitude, 
      longitude, 
      audio_url,
      created_at,
      trigger_source,
      event_type
    } = record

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

    // Query trusted_contacts where trusted_contacts.user_id = user_id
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

    const seen = new Set()
    const validContacts = trustedContacts
      .map(c => String(c.telegram_id || '').trim())
      .filter(tid => {
        if (!tid || seen.has(tid)) return false
        seen.add(tid)
        return true
      })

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

    const telegramIds = validContacts
    console.log("Telegram IDs being contacted:", telegramIds)

    let username = "User"
    if (user_id) {
      const { data: profile } = await supabase.from('profiles').select('username').eq('id', user_id).maybeSingle()
      if (profile?.username) {
        username = profile.username
      }
    }

    const locationLink = (latitude !== undefined && latitude !== null && longitude !== undefined && longitude !== null) 
      ? `https://www.google.com/maps?q=${latitude},${longitude}` 
      : 'https://www.google.com/maps?q=0,0'
    const audioStr = audio_url || 'Pending...'
    const createdAtStr = created_at || new Date().toISOString()
      
    let message = ""
    if (event_type === 'ENDED') {
      message = [
        '✅ SOS ENDED',
        '',
        `${username} is no longer in emergency mode.`,
        '',
        'End Time:',
        `${createdAtStr}`
      ].join('\n')
    } else if (event_type === 'UPDATE') {
      message = [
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
      ].join('\n')
    } else if (String(trigger_source || '').toUpperCase() === 'AUTOMATIC') {
      message = [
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
      ].join('\n')
    } else {
      message = [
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
      ].join('\n')
    }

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

        if (result.ok) {
          successCount++
          console.log(`[Telegram] Message sent to ${chatId}`)
        } else {
          failCount++
          console.log(`[Telegram] Failed for ${chatId}`)
          errorDetails.push({
            telegram_id: chatId,
            error: "Telegram API Error",
            description: result.description || "Unknown error from Telegram"
          })
        }
      } catch (err) {
        failCount++
        console.log(`[Telegram] Failed for ${chatId}`)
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
