import type { EmailMessage } from '../providers/email-provider.js';

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A one-button transactional email, in PaySplit's brand colour. */
export function actionEmail(input: {
  subject: string;
  intro: string;
  action: string;
  url: string;
  outro: string;
}): Omit<EmailMessage, 'to'> {
  const html = `<!doctype html><html><body style="margin:0;background:#f5f7fa;font-family:Arial,sans-serif;color:#1d2939">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table width="100%" style="max-width:480px;background:#fff;border-radius:12px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;color:#33a7f5;padding-bottom:24px">PaySplit</td></tr>
<tr><td style="font-size:15px;line-height:22px;padding-bottom:24px">${escape(input.intro)}</td></tr>
<tr><td style="padding-bottom:24px"><a href="${escape(input.url)}" style="display:inline-block;background:#33a7f5;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:bold">${escape(input.action)}</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#667085">${escape(input.outro)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${input.intro}\n\n${input.action}: ${input.url}\n\n${input.outro}`;
  return { subject: input.subject, html, text };
}
