import { GoogleGenAI } from '@google/genai';
import type { Order, SystemIntegrationStatus } from '../src/types.ts';
import { db } from './db.ts';
import { ORDER_STATUS_LABELS } from '../src/types.ts';

let firebaseProjectId: string | null = null;
try {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (parsed?.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = String(parsed.projectId);
    }
  }
} catch {
  firebaseProjectId = null;
}

export function getSystemStatus(): SystemIntegrationStatus {
  const adminCountRow = db.prepare('SELECT COUNT(*) AS count FROM admin_users').get() as { count: number };
  const hasEnvBootstrap = Boolean(process.env.ADMIN_BOOTSTRAP_CODE?.trim());

  const smsProvider = process.env.SMS_PROVIDER?.trim() || null;
  const smsApiKey = process.env.SMS_API_KEY?.trim() || null;
  const smtpHost = process.env.SMTP_HOST?.trim() || null;
  const smtpUser = process.env.SMTP_USER?.trim() || null;
  const paymentProvider = process.env.PAYMENT_GATEWAY_PROVIDER?.trim() || null;
  const paymentMerchant = process.env.PAYMENT_MERCHANT_ID?.trim() || null;

  return {
    smsConfigured: Boolean(smsProvider && smsApiKey),
    smsProviderName: smsProvider && smsApiKey ? smsProvider : null,
    smsTestMode: process.env.ALLOW_SMS_TEST_MODE === 'true',
    emailConfigured: Boolean(smtpHost && smtpUser),
    paymentGatewayConfigured: Boolean(paymentProvider && paymentMerchant),
    paymentGatewayName: paymentProvider && paymentMerchant ? paymentProvider : null,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    scheduledReminderConfigured: false,
    adminBootstrapRequired: adminCountRow.count === 0 && !hasEnvBootstrap,
    firebaseProjectId,
  };
}

export async function dispatchSmsOtp(
  phone: string,
  otpCode: string
): Promise<{ ok: boolean; status: 'sent' | 'not_configured' | 'failed'; detail: string }> {
  const provider = process.env.SMS_PROVIDER?.trim();
  const apiKey = process.env.SMS_API_KEY?.trim();

  if (!provider || !apiKey) {
    return {
      ok: false,
      status: 'not_configured',
      detail: 'درگاه پیامکی تنظیم نشده است.',
    };
  }

  try {
    if (provider.toLowerCase() === 'kavenegar') {
      const template = process.env.SMS_TEMPLATE_ID?.trim() || 'verify';
      const url = new URL(`https://api.kavenegar.com/v1/${encodeURIComponent(apiKey)}/verify/lookup.json`);
      url.searchParams.set('receptor', phone);
      url.searchParams.set('token', otpCode);
      url.searchParams.set('template', template);
      const res = await fetch(url.toString(), { method: 'GET' });
      if (!res.ok) {
        return { ok: false, status: 'failed', detail: `خطای سرویس پیامکی (${res.status})` };
      }
      return { ok: true, status: 'sent', detail: 'پیامک کد تأیید ارسال شد.' };
    }

    if (provider.toLowerCase() === 'webhook') {
      const webhookUrl = process.env.SMS_WEBHOOK_URL?.trim();
      if (!webhookUrl) {
        return { ok: false, status: 'not_configured', detail: 'آدرس وب‌هوک پیامک تنظیم نشده است.' };
      }
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ receptor: phone, code: otpCode, sender: process.env.SMS_SENDER || '' }),
      });
      if (!res.ok) {
        return { ok: false, status: 'failed', detail: `خطای وب‌هوک پیامکی (${res.status})` };
      }
      return { ok: true, status: 'sent', detail: 'پیامک کد تأیید ارسال شد.' };
    }

    return { ok: false, status: 'not_configured', detail: 'ارائه‌دهنده پیامک پشتیبانی‌نشده است.' };
  } catch {
    return { ok: false, status: 'failed', detail: 'ارتباط با سرویس پیامکی برقرار نشد.' };
  }
}

export async function dispatchOrderNotification(
  phone: string,
  email: string,
  orderNumber: string,
  message: string
): Promise<{ smsStatus: 'sent' | 'failed' | 'not_configured'; emailStatus: 'sent' | 'failed' | 'not_configured' }> {
  let smsStatus: 'sent' | 'failed' | 'not_configured' = 'not_configured';
  let emailStatus: 'sent' | 'failed' | 'not_configured' = 'not_configured';

  const smsProvider = process.env.SMS_PROVIDER?.trim();
  const smsApiKey = process.env.SMS_API_KEY?.trim();
  if (smsProvider && smsApiKey) {
    try {
      if (smsProvider.toLowerCase() === 'webhook' && process.env.SMS_WEBHOOK_URL?.trim()) {
        const res = await fetch(process.env.SMS_WEBHOOK_URL.trim(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${smsApiKey}`,
          },
          body: JSON.stringify({ receptor: phone, orderNumber, message }),
        });
        smsStatus = res.ok ? 'sent' : 'failed';
      } else {
        smsStatus = 'not_configured';
      }
    } catch {
      smsStatus = 'failed';
    }
  }

  const smtpWebhook = process.env.EMAIL_WEBHOOK_URL?.trim();
  if (smtpWebhook && email) {
    try {
      const res = await fetch(smtpWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: email,
          subject: `به‌روزرسانی سفارش ${orderNumber} | کارت عروسی برتر`,
          text: message,
        }),
      });
      emailStatus = res.ok ? 'sent' : 'failed';
    } catch {
      emailStatus = 'failed';
    }
  }

  return { smsStatus, emailStatus };
}

export async function generateInternalDesignBrief(order: Order): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const promptPayload = {
    orderNumber: order.orderNumber,
    status: ORDER_STATUS_LABELS[order.status],
    isUrgentWedding: order.isUrgentWedding,
    urgencyWarning: order.urgencyWarning,
    weddingDateJalali: order.ceremonyInfo.weddingDateJalali,
    desiredDeliveryJalali: order.cardText.desiredDeliveryJalali,
    items: order.items.map((i) => ({
      sku: i.sku,
      name: i.name,
      quantity: i.quantity,
      options: i.selectedOptions,
      itemNotes: i.itemNotes,
    })),
    designPreferences: {
      style: order.cardText.designStyle,
      colors: order.cardText.suggestedColors,
      language: order.cardText.cardLanguage,
      font: order.cardText.preferredFont,
      mood: order.cardText.desiredMood,
      designerNotes: order.cardText.designerNotes,
    },
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction:
      'تو دستیار داخلی هماهنگی طراحی در فروشگاه «کارت عروسی برتر» هستی. فقط یک خلاصه اجرایی کوتاه و دقیق به فارسی برای طراح بنویس که نکات فنی، تعداد، متریال انتخابی، سبک بصری، رنگ‌ها و ضرب‌الاجل تحویل را دسته‌بندی کند. هرگز متن چاپی کارت را بازنویسی، ویرایش یا تولید نکن و این خلاصه را طرح نهایی معرفی نکن.',
    input: `اطلاعات فنی سفارش برای خلاصه‌سازی داخلی طراح:\n${JSON.stringify(promptPayload, null, 2)}`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }
  return text;
}
