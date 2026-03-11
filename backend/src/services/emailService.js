const sgMail = require('@sendgrid/mail');

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

async function sendApprovalEmail({ to, userName, campaignName, ad, token }) {
  const approveUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/api/email/approval-response?token=${token}&action=approve`;
  const rejectUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/api/email/approval-response?token=${token}&action=reject`;

  const subject = `New Ad Awaiting Your Approval - Agent Ad Buy`;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333; }
    .header { background: #1a73e8; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
    .content { padding: 20px; border: 1px solid #e0e0e0; }
    .ad-preview { background: #f5f5f5; padding: 15px; border-radius: 8px; margin: 15px 0; }
    .ad-preview h3 { margin: 0 0 10px; }
    .ad-preview .headline { font-size: 18px; font-weight: bold; color: #1a73e8; }
    .ad-preview .copy { margin: 10px 0; }
    .ad-preview .cta { background: #1a73e8; color: white; padding: 8px 16px; border-radius: 4px; display: inline-block; }
    .buttons { margin: 20px 0; }
    .btn-approve { background: #34a853; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin-right: 10px; font-weight: bold; }
    .btn-reject { background: #ea4335; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold; }
    .footer { padding: 15px; color: #666; font-size: 12px; text-align: center; }
    hr { border: none; border-top: 1px solid #e0e0e0; margin: 20px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h1 style="margin:0;">Agent Ad Buy</h1>
    <p style="margin:5px 0 0;">New Ad Awaiting Approval</p>
  </div>
  <div class="content">
    <p>Hi ${userName},</p>
    <p>We've generated a new Facebook ad for your <strong>${campaignName}</strong> campaign.</p>
    <hr>
    <div class="ad-preview">
      <h3>AD PREVIEW</h3>
      <div class="headline">${ad.headline}</div>
      <div class="copy">${ad.ad_copy}</div>
      ${ad.image_url ? `<img src="${ad.image_url}" alt="Ad Image" style="max-width:100%; border-radius:4px; margin:10px 0;">` : ''}
      <div class="cta">${ad.cta_button}</div>
    </div>
    <p><strong>Estimated Daily Budget:</strong> $${ad.estimated_daily_budget || 'Based on campaign settings'}</p>
    <hr>
    <p>Would you like to approve this ad for deployment?</p>
    <div class="buttons">
      <a href="${approveUrl}" class="btn-approve">APPROVE</a>
      <a href="${rejectUrl}" class="btn-reject">REJECT</a>
    </div>
    <p style="font-size:13px; color:#666;">
      If you approve, the ad will be live on your Facebook account within 30 minutes.<br>
      If you reject, we'll generate an alternative version and send it to you.
    </p>
    <hr>
    <p style="font-size:12px; color:#999;">
      Approval Token: ${token}<br>
      This link expires in 48 hours.
    </p>
  </div>
  <div class="footer">
    Questions? Reply to this email or log into
    <a href="${process.env.FRONTEND_URL}">Agent Ad Buy Dashboard</a>
  </div>
</body>
</html>
  `;

  const textContent = `
Hi ${userName},

New ad awaiting approval for campaign: ${campaignName}

HEADLINE: ${ad.headline}
COPY: ${ad.ad_copy}
CTA: ${ad.cta_button}

Approve: ${approveUrl}
Reject: ${rejectUrl}

This link expires in 48 hours.
  `;

  if (!process.env.SENDGRID_API_KEY) {
    // Log to console in development
    console.log('=== APPROVAL EMAIL (dev mode - no SendGrid key) ===');
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(textContent);
    console.log('================================================');
    return;
  }

  await sgMail.send({
    to,
    from: process.env.SENDGRID_FROM_EMAIL || 'noreply@agentadbuy.com',
    subject,
    text: textContent,
    html: htmlContent,
  });
}

async function sendPerformanceAlert({ to, adId, campaignName, alert }) {
  const subject = `Performance Alert: ${alert.type.replace(/_/g, ' ').toUpperCase()} - ${campaignName}`;

  const text = `
Performance Alert for Campaign: ${campaignName}

Alert Type: ${alert.type}
Message: ${alert.message}
Action Taken: ${alert.action}

View your dashboard: ${process.env.FRONTEND_URL}/dashboard
  `;

  if (!process.env.SENDGRID_API_KEY) {
    console.log('=== PERFORMANCE ALERT (dev mode) ===');
    console.log(`To: ${to}`);
    console.log(text);
    return;
  }

  await sgMail.send({
    to,
    from: process.env.SENDGRID_FROM_EMAIL || 'noreply@agentadbuy.com',
    subject,
    text,
  });
}

module.exports = { sendApprovalEmail, sendPerformanceAlert };
