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
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const audioUrl = String(body.audio_url ?? '');
    const createdAt = String(body.created_at ?? new Date().toISOString());

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return Response.json(
        { error: 'latitude and longitude are required' },
        { status: 400, headers: corsHeaders },
      );
    }

    // Build recipient list from request body only — NO hardcoded fallback IDs.
    // Recipients must be provided as: [{ chatId: "...", name: "..." }]
    const recipients: Array<{ chatId: string; name?: string }> = [];

    if (Array.isArray(body.recipients) && body.recipients.length > 0) {
      for (const r of body.recipients) {
        if (r.chatId) {
          recipients.push({ chatId: String(r.chatId), name: r.name ?? '' });
        }
      }
    }

    if (recipients.length === 0) {
      return Response.json(
        { error: 'No trusted contacts with a Telegram ID found. Please add contacts with a Telegram ID.' },
        { status: 400, headers: corsHeaders },
      );
    }


    const locationLink = `https://maps.google.com/?q=${latitude},${longitude}`;
    const audioLine = audioUrl && audioUrl !== 'pending'
      ? `\n🎵 Audio: ${audioUrl}`
      : '';

    const text = [
      '🚨 Lumiiring SOS Alert',
      '',
      '⚠️ User is in danger and needs help!',
      '',
      `📍 Location: ${locationLink}`,
      `🕐 Time: ${createdAt}`,
      audioLine,
    ].join('\n');

    // Send to every trusted contact
    const results = await Promise.allSettled(
      recipients.map(async (recipient) => {
        const telegramResponse = await fetch(
          `https://api.telegram.org/bot${telegramBotToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              chat_id: recipient.chatId,
              text,
              disable_web_page_preview: false,
            }),
          },
        );

        const payload = await telegramResponse.json().catch(() => ({}));
        if (!telegramResponse.ok) {
          throw new Error(payload.description ?? `Telegram delivery failed for chat ${recipient.chatId}`);
        }

        return { chatId: recipient.chatId, name: recipient.name, status: 'sent' };
      }),
    );

    const sent = results
      .filter((r) => r.status === 'fulfilled')
      .map((r) => (r as PromiseFulfilledResult<{ chatId: string; name?: string; status: string }>).value);

    const failed = results
      .filter((r) => r.status === 'rejected')
      .map((r, i) => ({
        chatId: recipients[i]?.chatId,
        error: (r as PromiseRejectedResult).reason?.message ?? 'Unknown error',
      }));

    return Response.json(
      {
        sent: sent.length,
        failed: failed.length,
        total: recipients.length,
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