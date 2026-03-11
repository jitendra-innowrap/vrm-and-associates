import { Resend } from 'resend';
import {
  jobApplicationEmailHtml,
  jobApplicationEmailText,
  jobApplicationAutoReplyHtml,
  jobApplicationAutoReplyText,
  type JobApplicationData,
} from '../src/emails/jobApplicationEmail';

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

    const data: JobApplicationData = {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      mobile: body.mobile,
      qualification: body.qualification,
    };

    // Parse base64 resume attachment if provided
    const attachments: { filename: string; content: string }[] = [];
    if (body.attachmentBase64 && body.attachmentName) {
      const base64Content = body.attachmentBase64.split(',')[1] || body.attachmentBase64;
      attachments.push({ content: base64Content, filename: body.attachmentName });
    }

    // 1. Internal notification to VRM staff with resume attached
    const { error: notifyError } = await resend.emails.send({
      from: `VRM Careers <${FROM_EMAIL}>`,
      to: [TO_EMAIL],
      replyTo: data.email,
      subject: `New Application: ${data.firstName} ${data.lastName}`,
      html: jobApplicationEmailHtml(data),
      text: jobApplicationEmailText(data),
      attachments,
    });

    if (notifyError) {
      console.error('Resend notify error:', notifyError);
      return new Response(JSON.stringify({ error: notifyError.message }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. Auto-reply thank-you email to the applicant (fire & forget)
    // Note: Free Resend accounts can only send to verified addresses,
    // so we catch failures to avoid blocking the user-facing response.
    resend.emails.send({
      from: `VRM Associates <${FROM_EMAIL}>`,
      to: [data.email],
      subject: 'Your application to VRM Associates — Received',
      html: jobApplicationAutoReplyHtml(data),
      text: jobApplicationAutoReplyText(data),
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
