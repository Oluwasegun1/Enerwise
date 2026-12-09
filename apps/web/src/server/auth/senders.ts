import nodemailer from 'nodemailer';

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly metadata?: Readonly<Record<string, string>>;
}

export interface SmsMessage {
  readonly to: string;
  readonly text: string;
  readonly metadata?: Readonly<Record<string, string>>;
}

export interface EmailSender {
  sendEmail(message: EmailMessage): Promise<void>;
}

export interface SmsSender {
  sendSms(message: SmsMessage): Promise<void>;
}

export type CapturedNotification =
  | ({ readonly channel: 'email'; readonly sentAt: string } & EmailMessage)
  | ({ readonly channel: 'sms'; readonly sentAt: string } & SmsMessage);

const capturedOutbox: CapturedNotification[] = [];

function shouldCaptureOutbox(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.CAPTURE_AUTH_OUTBOX === '1';
}

export function getCapturedOutbox(): readonly CapturedNotification[] {
  return [...capturedOutbox];
}

export function clearCapturedOutbox(): void {
  capturedOutbox.length = 0;
}

export class ConsoleEmailSender implements EmailSender {
  async sendEmail(message: EmailMessage): Promise<void> {
    if (shouldCaptureOutbox()) {
      capturedOutbox.push({
        channel: 'email',
        sentAt: new Date().toISOString(),
        ...message,
      });
    }
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[Enerwise Email -> ${message.to}] ${message.subject}\n${message.text}`);
    }
  }
}

export class SmtpEmailSender implements EmailSender {
  private readonly transporter: nodemailer.Transporter;
  private readonly fromAddress: string;

  constructor(options: {
    host: string;
    port: number;
    secure: boolean;
    user?: string;
    pass?: string;
    from: string;
  }) {
    this.fromAddress = options.from;
    this.transporter = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      ...(options.user && options.pass ? { auth: { user: options.user, pass: options.pass } } : {}),
    });
  }

  async sendEmail(message: EmailMessage): Promise<void> {
    if (shouldCaptureOutbox()) {
      capturedOutbox.push({
        channel: 'email',
        sentAt: new Date().toISOString(),
        ...message,
      });
    }
    await this.transporter.sendMail({
      from: this.fromAddress,
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }
}

export class ConsoleSmsSender implements SmsSender {
  async sendSms(message: SmsMessage): Promise<void> {
    if (shouldCaptureOutbox()) {
      capturedOutbox.push({
        channel: 'sms',
        sentAt: new Date().toISOString(),
        ...message,
      });
    }
    if (process.env.NODE_ENV !== 'test') {
      console.info(`[Enerwise SMS -> ${message.to}] ${message.text}`);
    }
  }
}

let cachedSenders: { email: EmailSender; sms: SmsSender } | null = null;

export function getNotificationSenders(): { email: EmailSender; sms: SmsSender } {
  if (cachedSenders) return cachedSenders;

  const smtpHost = process.env.SMTP_HOST?.trim();
  const emailSender: EmailSender = smtpHost
    ? new SmtpEmailSender({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT ?? '587'),
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: process.env.SMTP_FROM ?? 'no-reply@enerwise.local',
      })
    : new ConsoleEmailSender();

  cachedSenders = {
    email: emailSender,
    sms: new ConsoleSmsSender(),
  };
  return cachedSenders;
}
