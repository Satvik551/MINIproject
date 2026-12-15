const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
  const user = process.env.SMTP_EMAIL;
  const pass = process.env.SMTP_APP_PASSWORD;
  if (!user || !pass) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass }
    });
  }
  return transporter;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function bookingDetails(booking) {
  return [
    `Booking ID: ${booking.bookingCode}`,
    `Faculty: ${booking.facultyId?.name || 'Faculty'} (${booking.facultyId?.email || ''})`,
    `Room/Lab: ${booking.resourceName || booking.resourceCode}${booking.resourceNumber ? `, ${booking.resourceNumber}` : ''} (${booking.resourceCode})`,
    `Date: ${booking.bookingDate}`,
    `Time: ${booking.startTime} - ${booking.endTime}`,
    `Purpose: ${booking.purpose}`,
    `Status: ${booking.status}`,
    ...(booking.rejectionReason ? [`Reason: ${booking.rejectionReason}`] : [])
  ].join('\n');
}

async function sendBookingEmails(booking) {
  const mailer = getTransporter();
  if (!mailer) return { configured: false };

  const recipient = booking.facultyId?.email;
  const auditRecipients = [...new Set([
    process.env.FACULTY_EMAIL_1 || 'niyasnadaf@gmail.com',
    process.env.FACULTY_EMAIL_2 || 'satvikpc217@gmail.com'
  ].map((email) => email.trim().toLowerCase()).filter(Boolean))];
  const approved = booking.status === 'APPROVED';
  const subject = approved
    ? 'RoomSync – Your Booking Has Been Automatically Approved'
    : 'RoomSync – Your Booking Has Been Automatically Rejected';
  const details = bookingDetails(booking);
  const summaryHtml = `<h2>RoomSync booking ${escapeHtml(booking.status)}</h2><pre>${escapeHtml(details)}</pre>`;

  await mailer.sendMail({
    from: process.env.SMTP_EMAIL,
    to: auditRecipients.join(','),
    subject: `RoomSync – New Booking Request ${booking.status}: ${booking.bookingCode}`,
    text: details,
    html: summaryHtml
  });
  if (recipient) {
    await mailer.sendMail({ from: process.env.SMTP_EMAIL, to: recipient, subject, text: details, html: summaryHtml });
  }
  return { configured: true, delivered: Boolean(recipient) };
}

async function sendHodTakeoverEmail({ recipient, originalBooking, hodBooking, reason }) {
  const mailer = getTransporter();
  if (!mailer) return { configured: false };
  if (!recipient) return { configured: true, delivered: false };

  const details = [
    `Your booking ${originalBooking.bookingCode} was taken over by HOD ${hodBooking.facultyId?.name || 'HOD'}.`,
    `New HOD booking ID: ${hodBooking.bookingCode}`,
    `Room/Lab: ${originalBooking.resourceName || originalBooking.resourceId?.name || originalBooking.resourceCode}${originalBooking.resourceNumber ? `, ${originalBooking.resourceNumber}` : ''} (${originalBooking.resourceCode})`,
    `Date: ${originalBooking.bookingDate}`,
    `Time: ${originalBooking.startTime} - ${originalBooking.endTime}`,
    `Purpose: ${hodBooking.purpose}`,
    `Reason: ${reason}`
  ].join('\n');
  await mailer.sendMail({
    from: process.env.SMTP_EMAIL,
    to: recipient,
    subject: 'RoomSync – HOD Has Taken Over Your Booking',
    text: details,
    html: `<h2>HOD booking update</h2><pre>${escapeHtml(details)}</pre>`
  });
  return { configured: true, delivered: true };
}

module.exports = { sendBookingEmails, sendHodTakeoverEmail };
