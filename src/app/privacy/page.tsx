import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { createPageMetadata } from '@/lib/seo';
import { SITE_CONFIG } from '@/lib/site-config';

export const metadata = createPageMetadata({
  title: 'Privacy Policy',
  description:
    'How Merit handles candidate DAF details, live interview audio, optional webcam posture snapshots, and payment records.',
  path: '/privacy',
  useDefaultSocialImages: true,
});

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <SiteHeader />

      <main id="main-content" className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">Privacy</p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            Privacy Policy
          </h1>
          <p className="text-xs text-[#71717A] font-mono">
            Last updated: December 4, 2026 · {SITE_CONFIG.operatorName}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-7 text-xs sm:text-sm text-[#3F3F46] leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">1. Information You Provide</h2>
            <p>
              When you configure a mock interview on Merit, you enter candidate profile details
              (Detailed Application Form / DAF fields such as your name, academic degree, stream,
              hometown, state, hobbies, preferred bank, and optional pasted resume text). This
              information is used solely to personalize your pre-interview dossier, panel questions,
              and scorecard feedback.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              2. Live Voice Audio &amp; Optional Webcam Snapshots
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-[#3F3F46]">
              <li>
                <strong className="text-[#18181B]">Microphone Audio:</strong> During an active interview, your microphone audio
                is streamed in real time to Google Gemini Live API models to generate panelist
                speech and verbatim transcripts.
              </li>
              <li>
                <strong className="text-[#18181B]">Optional Webcam Snapshots:</strong> If you keep your camera enabled during
                an interview, up to 3 periodic JPEG frame snapshots may be captured and sent with
                your transcript to generate communication and posture observations on your
                scorecard. You can disable your camera at any time using the camera toggle in the
                interview room.
              </li>
              <li>
                <strong className="text-[#18181B]">No Biometric Identification:</strong> Webcam frames are never used for
                facial recognition, biometric profiling, or sold to third parties.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              3. Browser Storage &amp; API Keys
            </h2>
            <p>
              Merit stores your local practice attempt history, question-rotation memory, and
              disclaimer acknowledgment in your browser&apos;s{' '}
              <code className="font-mono text-xs text-[#18181B] bg-[#F4F4F5] px-1 py-0.5 rounded">localStorage</code> /{' '}
              <code className="font-mono text-xs text-[#18181B] bg-[#F4F4F5] px-1 py-0.5 rounded">sessionStorage</code> so you can
              reopen scorecards and avoid repeated questions across rounds. If you voluntarily enter
              a custom Gemini API key, it is saved only in your browser&apos;s local storage and
              forwarded only with your own requests.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">4. Payments &amp; Billing Data</h2>
            <p>
              Paid packs are processed via third-party payment gateways such as Razorpay. Merit does
              not collect or store your full card numbers, CVV, bank passwords, or UPI PINs. We
              receive only transaction identifiers (such as Order ID, Payment ID, payment status,
              and pack details) needed to credit your account and resolve support or refund
              requests.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">
              5. Data Retention, Deletion &amp; Contact
            </h2>
            <p>
              You can clear your browser-stored attempt history anytime from the History modal on
              the home page. For account-level deletion requests, billing inquiries, or privacy
              questions, contact{' '}
              <a
                href={`mailto:${SITE_CONFIG.supportEmail}`}
                className="text-[#4F46E5] hover:underline font-medium"
              >
                {SITE_CONFIG.supportEmail}
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-lg text-[#18181B]">6. Analytics Cookies</h2>
            <p>
              When site measurement is enabled, Merit loads Google Analytics and, if advertising
              measurement is turned on, a Google Ads tag. Those services may store cookies or
              similar identifiers in your browser (for example <code className="font-mono text-xs text-[#18181B] bg-[#F4F4F5] px-1 py-0.5 rounded">_ga</code>)
              to understand how the site is used and to measure events such as sign-in, the free
              mock interview with 1 panelist, checkout, and purchases. They are not loaded when measurement is
              turned off. Interview audio, webcam frames, and payment card details are not sent to
              these tags. You can block or delete these cookies in your browser settings.
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
