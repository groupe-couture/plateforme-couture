const HOST = 'mail.smtp2go.com';
const FROM = 'noreply@groupecouture.ca';
const ADDRESS = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+$/i;

export function makeMontrealTransport({createTransport, password, username = FROM}) {
  if (typeof password !== 'string' || !password || !ADDRESS.test(username)) return null;
  const smtp = createTransport({
    host: HOST, port: 2525, secure: false, requireTLS: true,
    tls: {servername: HOST, rejectUnauthorized: true, minVersion: 'TLSv1.2'},
    auth: {user: username, pass: password}, connectionTimeout: 6000,
    greetingTimeout: 6000, socketTimeout: 10000, logger: false,
    debug: false, disableFileAccess: true, disableUrlAccess: true
  });
  return async ({to, subject, text, html}) => {
    if (typeof to !== 'string' || to.length > 254 || !ADDRESS.test(to) ||
        typeof subject !== 'string' || subject.length > 180 || /[\r\n]/.test(subject) ||
        typeof text !== 'string' || !text || text.length > 12000 ||
        (html !== undefined && (typeof html !== 'string' || html.length > 30000))) {
      return {status: 'failed', reason: 'invalid_message'};
    }
    try {
      const receipt = await smtp.sendMail({
        envelope: {from: FROM, to: [to]}, from: {name: 'Montréal Mitsubishi', address: FROM},
        to, subject, text, html
      });
      const accepted = receipt.accepted;
      if (accepted?.length === 1 && accepted[0].toLowerCase() === to.toLowerCase()) {
        return {status: 'accepted'};
      }
      return {status: 'uncertain', reason: 'recipient_not_confirmed'};
    } catch (error) {
      const code = String(error?.code || ''), n = Number(error?.responseCode);
      if (code === 'EAUTH' || n === 535 || n === 534) return {status: 'failed', reason: 'smtp_auth'};
      if (/CERT|TLS/.test(code)) return {status: 'failed', reason: 'smtp_tls'};
      if (n >= 400 && n <= 599) return {status: 'failed', reason: 'smtp_rejected'};
      // A timeout/disconnect after DATA may already have been accepted; never auto-retry.
      return {status: 'uncertain', reason: 'smtp_unconfirmed'};
    }
  };
}
