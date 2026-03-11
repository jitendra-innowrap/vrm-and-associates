import { Resend } from 'resend';
import {
  contactEnquiryEmailHtml,
  contactEnquiryEmailText,
  contactAutoReplyHtml,
  contactAutoReplyText,
  type ContactEnquiryData,
} from '../src/emails/contactEnquiryEmail';

export const config = {
  runtime: 'edge',
};

const resend = new Resend(process.env.RESEND_API_KEY);

// Free tier: must send from onboarding@resend.dev to your verified email only
const FROM_EMAIL = 'onboarding@resend.dev';
const TO_EMAIL = 'jitendra@innowrap.com';

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();

    const data: ContactEnquiryData = {
      name: body.name,
      email: body.email,
      phone: body.phone || undefined,
      service: body.service || undefined,
      message: body.message,
    };

    // 1. Internal notification to VRM staff
    const { error: notifyError } = await resend.emails.send({
      from: `VRM Website <${FROM_EMAIL}>`,
      to: [TO_EMAIL],
      replyTo: data.email,
      subject: `New Contact Enquiry from ${data.name}`,
      html: contactEnquiryEmailHtml(data),
      text: contactEnquiryEmailText(data),
    });

    if (notifyError) {
      console.error('Resend notify error:', notifyError);
      return new Response(JSON.stringify({ error: notifyError.message }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Auto-reply thank-you email to the enquirer (fire & forget)
    // Note: Free Resend accounts can only send to verified addresses,
    // so we catch failures to avoid blocking the user-facing response.
    resend.emails.send({
      from: `VRM Associates <${FROM_EMAIL}>`,
      to: [data.email],
      subject: "We've received your enquiry — VRM Associates",
      html: contactAutoReplyHtml(data),
      text: contactAutoReplyText(data),
    }).catch((err) => console.warn('Auto-reply failed (domain not verified?):', err));

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    console.error('API Route Error:', error);
    return new Response(JSON.stringify({ error: error.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
