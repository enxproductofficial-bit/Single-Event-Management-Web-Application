import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";

export type NotificationEventType =
  | "REGISTRATION_CONFIRMATION"
  | "PAYMENT_SUCCESS"
  | "PAYMENT_FAILURE"
  | "PASS_GENERATED"
  | "EVENT_INSTRUCTIONS"
  | "EVENT_REMINDER"
  | "STUDENT_OTP";

function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendEmailNotification(params: {
  registrationId?: string;
  toEmail: string;
  eventType: NotificationEventType;
  subject: string;
  html: string;
  text: string;
  forceSend?: boolean;
}): Promise<{ status: "SENT" | "SKIPPED" | "FAILED"; error?: string }> {
  if (!isEmailConfigured()) {
    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientEmail: params.toEmail,
        channel: "EMAIL",
        eventType: params.eventType,
        subject: params.subject,
        messagePreview: params.text.slice(0, 500),
        status: "SKIPPED",
        errorMessage: "SMTP credentials not configured (SMTP_HOST / SMTP_USER / SMTP_PASS).",
      },
    });
    return { status: "SKIPPED", error: "SMTP not configured" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: params.toEmail,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientEmail: params.toEmail,
        channel: "EMAIL",
        eventType: params.eventType,
        subject: params.subject,
        messagePreview: params.text.slice(0, 500),
        status: "SENT",
        providerResponse: info.messageId,
        sentAt: new Date(),
      },
    });
    return { status: "SENT" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown SMTP error";
    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientEmail: params.toEmail,
        channel: "EMAIL",
        eventType: params.eventType,
        subject: params.subject,
        messagePreview: params.text.slice(0, 500),
        status: "FAILED",
        errorMessage: message,
      },
    });
    return { status: "FAILED", error: message };
  }
}

export async function sendWhatsAppNotification(params: {
  registrationId?: string;
  toPhone: string;
  eventType: NotificationEventType;
  message: string;
  eventWhatsAppEnabled: boolean;
}): Promise<{ status: "SENT" | "SKIPPED" | "FAILED"; error?: string }> {
  if (!params.eventWhatsAppEnabled || !isWhatsAppConfigured()) {
    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientPhone: params.toPhone,
        channel: "WHATSAPP",
        eventType: params.eventType,
        messagePreview: params.message.slice(0, 500),
        status: "SKIPPED",
        errorMessage: !params.eventWhatsAppEnabled
          ? "WhatsApp notifications disabled in Event Settings."
          : "WhatsApp Business API credentials not configured.",
      },
    });
    return { status: "SKIPPED" };
  }

  try {
    const version = process.env.WHATSAPP_API_VERSION || "v21.0";
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
    const cleanPhone = params.toPhone.replace(/[^\d]/g, "");

    const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: cleanPhone,
        type: "text",
        text: { body: params.message },
      }),
    });

    const data = await response.text();
    if (!response.ok) {
      throw new Error(`WhatsApp API error ${response.status}: ${data}`);
    }

    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientPhone: params.toPhone,
        channel: "WHATSAPP",
        eventType: params.eventType,
        messagePreview: params.message.slice(0, 500),
        status: "SENT",
        providerResponse: data.slice(0, 500),
        sentAt: new Date(),
      },
    });
    return { status: "SENT" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "WhatsApp send failed";
    await prisma.notification.create({
      data: {
        registrationId: params.registrationId ?? null,
        recipientPhone: params.toPhone,
        channel: "WHATSAPP",
        eventType: params.eventType,
        messagePreview: params.message.slice(0, 500),
        status: "FAILED",
        errorMessage: message,
      },
    });
    return { status: "FAILED", error: message };
  }
}
