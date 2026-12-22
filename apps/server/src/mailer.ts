export interface Mailer {
  /** True when links are really emailed (false = logged for development). */
  readonly delivers: boolean;
  sendMagicLink(to: string, link: string): Promise<void>;
}

export class ConsoleMailer implements Mailer {
  readonly delivers = false;
  async sendMagicLink(to: string, link: string) {
    console.log(`\n✉️  Magic link for ${to}:\n   ${link}\n`);
  }
}

export class ResendMailer implements Mailer {
  readonly delivers = true;
  constructor(
    private apiKey: string,
    private from: string,
  ) {}
  async sendMagicLink(to: string, link: string) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: this.from,
        to,
        subject: "Your PickFlix sign-in link",
        text: `Tap to sign in to PickFlix and keep your movie history:\n\n${link}\n\nThe link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.`,
        html: `<p>Tap to sign in to PickFlix and keep your movie history:</p><p><a href="${link}">Sign in to PickFlix</a></p><p style="color:#666">The link works once and expires in 20 minutes. If you didn't ask for it, ignore this email.</p>`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend responded ${res.status}: ${await res.text().catch(() => "")}`);
  }
}
