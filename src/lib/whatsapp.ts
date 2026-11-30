import "server-only";

/**
 * WhatsApp alerts through Meta's WhatsApp Cloud API.
 * Needs (Vercel → Settings → Environment Variables):
 *   WHATSAPP_TOKEN            permanent access token of the WhatsApp Business app
 *   WHATSAPP_PHONE_NUMBER_ID  the sending number's id (Meta → WhatsApp → API setup)
 *   WHATSAPP_TEMPLATE         name of an approved template with 2 body variables: {{1}} message, {{2}} link
 *   WHATSAPP_TEMPLATE_LANG    template language code, default "en"
 * Business-initiated messages must use an approved template; free-form text only works inside 24h of
 * the person messaging you, so a template is required for alerts.
 */
export const whatsappReady = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE);

export async function sendWhatsApp(phone: string, message: string, link: string) {
  const to = phone.replace(/[^\d]/g, ""); // E.164 digits without "+"
  const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_TEMPLATE,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
        components: [{ type: "body", parameters: [{ type: "text", text: message.slice(0, 900) }, { type: "text", text: link }] }],
      },
    }),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}: ${await res.text()}`);
  return res.json();
}
