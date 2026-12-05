import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { createPageMetadata, SITE_URL } from '@/lib/seo';
import { SITE_CONFIG } from '@/lib/site-config';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

const TITLE = 'IBPS & SBI PO Interview: Marks, Format, Documents';
const DESCRIPTION =
  'How the IBPS PO (80:20) and SBI PO (GE 20 + Interview 30) interviews are scored, what to carry, and the 2026 dates, from the official notices.';
const PATH = '/guides/ibps-sbi-po-interview-format-weightage-documents';

const baseMetadata = createPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
  useDefaultSocialImages: true,
});

export const metadata: Metadata = {
  ...baseMetadata,
  openGraph: {
    ...baseMetadata.openGraph,
    type: 'article',
    publishedTime: '2026-12-05',
    modifiedTime: '2026-12-05',
  },
};

const FAQS = [
  {
    q: 'How much does the IBPS PO interview count in the final score?',
    a: 'The IBPS PO/MT-XVI interview is out of 100 marks, with a minimum qualifying score of not less than 40% (35% for SC/ST/OBC/PwBD candidates). The Online Main Exam and the interview are weighted 80:20 in the final score. Preliminary marks are not added.',
  },
  {
    q: 'How is the SBI PO interview scored?',
    a: "SBI's Phase III has a Group Exercise (20 marks) and an Interview (30 marks). Main Exam marks (out of 230, as in the official advertisement) are normalised to 75, and the 50 Phase III marks to 25, for the final merit list. You must qualify Phase II and Phase III separately. The Bank decides the minimum qualifying marks.",
  },
  {
    q: 'Is there a personality or psychometric test before the interview?',
    a: 'Yes. IBPS uses a self-report Personality Test that is non-qualifying but mandatory if you want to attend the interview. SBI uses a Psychometric Test; all of its questions are mandatory, and it does not carry separate marks in the Phase III totals. In both processes, the profile is placed before the interview panel.',
  },
  {
    q: 'When are the IBPS and SBI PO interviews in 2026?',
    a: "IBPS has said interviews are planned from 8 December 2026 onwards; no end date has been published. For SBI, an official notice first gave a tentative start of 18 November 2026, and later news reports, quoting the Bank's careers site, said Group Exercise and interviews would commence from 1 December 2026. Your own date and venue are on your call letter.",
  },
  {
    q: 'What documents should I take to the interview?',
    a: 'Take your call letter, a valid photo ID, proof of date of birth, graduation documents that meet the date in the notification (21 July 2026 for IBPS; 30 September 2026 for SBI), and any category, disability, ex-serviceman or employer NOC papers that apply. IBPS also asks for a printout of your online application, self-attested photocopies, and a prior upload of PDFs on ibps.in. Carry originals. Follow the call letter if it adds anything.',
  },
  {
    q: 'Will IBPS or SBI change my interview date if I ask?',
    a: 'IBPS says it will not entertain requests to change the date or centre. SBI says candidates who arrive after the reporting time on the call letter will not be allowed in. Follow the slot you have been given.',
  },
  {
    q: 'Do the official notices say how long the interview lasts, or how to dress?',
    a: 'No. Those details are not in the IBPS or SBI notifications used for this page. Wear something formal and simple, and use the reporting time on your call letter to plan the day, but do not treat any coaching-site "rule" on duration or dress as official.',
  },
] as const;

const guideJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Article',
      '@id': `${SITE_URL}${PATH}#article`,
      headline: 'IBPS & SBI PO Interview 2026: Format, Marks, Weightage & Documents',
      description: DESCRIPTION,
      datePublished: '2026-12-05',
      dateModified: '2026-12-05',
      inLanguage: 'en-IN',
      mainEntityOfPage: `${SITE_URL}${PATH}`,
      author: {
        '@type': 'Organization',
        name: SITE_CONFIG.brandName,
        url: SITE_URL,
      },
      publisher: {
        '@type': 'Organization',
        name: SITE_CONFIG.brandName,
        url: SITE_URL,
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}${PATH}#faq`,
      mainEntity: FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ],
};

const externalLinkClass = 'text-[#4F46E5] hover:underline font-medium';
const badgeClass =
  'ml-1.5 inline-block rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[11px] font-mono text-[#52525B] align-middle';

export default function IbpsSbiPoFormatWeightageDocumentsPage() {
  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#18181B] flex flex-col">
      <JsonLd data={guideJsonLd} />
      <SiteHeader />

      <main
        id="main-content"
        className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8"
      >
        <div className="space-y-2 border-b border-[#E4E4E7] pb-6">
          <p className="text-xs font-mono font-semibold text-[#4F46E5] uppercase tracking-wider">
            Guides
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#18181B]">
            IBPS &amp; SBI PO Interview 2026: Format, Marks, Weightage &amp; Documents
          </h1>
          <p className="text-xs text-[#71717A] font-mono">Last updated: 5 December 2026</p>
        </div>

        <article className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-8 text-sm text-[#3F3F46] leading-relaxed">
          <section className="space-y-4">
            <p className="italic text-[#52525B]">
              Figures and dates below come from official IBPS and SBI notices. If your call letter
              says something different, follow the call letter.
            </p>
            <p>
              SBI has already started its PO Group Exercise and interviews, and IBPS interviews for
              CRP PO/MT-XVI are planned from 8 December 2026. This page covers how the interviews
              are scored, what to carry, and which 2026 dates are confirmed.
            </p>
            <p>
              It is not a question bank. For commonly asked questions and model answers, see{' '}
              <Link
                href="/guides/ibps-sbi-po-interview-questions-answers"
                className={externalLinkClass}
              >
                IBPS &amp; SBI PO interview questions with model answers
              </Link>
              .
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              IBPS vs SBI at a glance
            </h2>
            <p>The marks below are from the official notifications, not from coaching sites.</p>

            <div className="overflow-x-auto rounded-xl border border-[#E4E4E7]">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#E4E4E7]">
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] w-1/4" />
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] border-l border-[#E4E4E7]">
                      <strong className="text-[#18181B]">IBPS PO/MT-XVI</strong> (vacancies of
                      2027-28)
                    </th>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] border-l border-[#E4E4E7]">
                      <strong className="text-[#18181B]">SBI PO</strong> (CRPD/PO/2026-27/09)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      Who conducts the interview
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Participating banks, coordinated by the nodal bank in each State/UT/Region,
                      with help from IBPS
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      State Bank of India
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      Stage before the interview
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Personality Test (self-report). Non-qualifying, but you must appear to be
                      called for interview. The profile is placed before the panel.
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Psychometric Test for personality profiling. All questions are mandatory.
                      Findings are placed before the interview panel.
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      Interview / Phase III marks
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Interview: <strong className="text-[#18181B]">100 marks</strong>
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Group Exercise: <strong className="text-[#18181B]">20</strong>; Interview:{' '}
                      <strong className="text-[#18181B]">30</strong>; Phase III total:{' '}
                      <strong className="text-[#18181B]">50</strong>
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      Minimum qualifying marks
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Not less than <strong className="text-[#18181B]">40%</strong> (35% for
                      SC/ST/OBC/PwBD)
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      &ldquo;As decided by the Bank&rdquo; (no percentage is published in the
                      advertisement)
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      How the final score is built
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Online Main Exam and interview in the ratio{' '}
                      <strong className="text-[#18181B]">80:20</strong>. Prelims do not count.
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Main Exam (objective + descriptive),{' '}
                      <strong className="text-[#18181B]">230 marks</strong>, normalised to{' '}
                      <strong className="text-[#18181B]">75</strong>. Phase III (
                      <strong className="text-[#18181B]">50 marks</strong>) normalised to{' '}
                      <strong className="text-[#18181B]">25</strong>. Prelims do not count. You must
                      qualify Phase II and Phase III separately.
                    </td>
                  </tr>
                  <tr>
                    <th className="p-3 sm:p-3.5 font-semibold text-[#18181B] align-top bg-[#FAFAFA]/60">
                      Where your date and venue appear
                    </th>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Interview call letter, downloaded from{' '}
                      <a
                        href="https://www.ibps.in"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={externalLinkClass}
                      >
                        ibps.in
                      </a>
                    </td>
                    <td className="p-3 sm:p-3.5 align-top border-l border-[#E4E4E7]">
                      Phase III call letter and the &ldquo;Acquaint Yourself&rdquo; booklet, from{' '}
                      <a
                        href="https://sbi.bank.in/web/careers/current-openings"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={externalLinkClass}
                      >
                        sbi.bank.in/web/careers
                      </a>
                      . No hard copy is posted.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <p>
              A note on SBI&apos;s Main Exam total: the official advertisement gives{' '}
              <strong className="text-[#18181B]">230 marks</strong> (200 objective + 30
              descriptive). Some news reports have written 250. This page uses 230, which is what
              the advertisement says.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              How the IBPS PO interview is scored
            </h2>
            <p>
              After the Online Main examination, shortlisted candidates are called for a Personality
              Test and then a common interview.
            </p>
            <p>
              The Personality Test is a self-report. IBPS says it is non-qualifying, but appearing
              in it is mandatory if you want to sit the interview. The 27 November 2026 result
              notice repeats this. The personality profile is placed before the interview panel, so
              your answers on the day should match what you said in that test.
            </p>
            <p>
              The interview itself is out of <strong className="text-[#18181B]">100 marks</strong>.
              You need a minimum score of not less than{' '}
              <strong className="text-[#18181B]">40%</strong>, or{' '}
              <strong className="text-[#18181B]">35%</strong> if you are in the SC, ST, OBC or PwBD
              categories. The relative weightage of the Online Main Exam and the interview in the
              final score is <strong className="text-[#18181B]">80:20</strong>. You have to qualify
              in both the Main Exam and the interview, and be high enough in the merit list, to be
              considered for provisional allotment.
            </p>
            <p>
              Interviews are held at selected centres. The venue, time and date are on your call
              letter. IBPS will not entertain requests to change them, though it reserves the right
              to change them itself if needed.
            </p>
            <p>
              The participating banks named in the notification are Bank of Baroda, Bank of India,
              Bank of Maharashtra, Canara Bank, Central Bank of India, Indian Bank, Indian Overseas
              Bank, Punjab National Bank, Punjab &amp; Sind Bank, UCO Bank and Union Bank of India.
              Provisional allotment is listed as January 2027 in the tentative schedule.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              How the SBI PO interview is scored
            </h2>
            <p>
              SBI&apos;s Phase III has three parts: a Psychometric Test, a Group Exercise and a
              Personal Interview.
            </p>
            <p>
              The Psychometric Test is for personality profiling. Every question is mandatory. The
              Bank may conduct it in proctored mode or at a centre. Its findings go to the interview
              panel. It does not carry marks in the table above.
            </p>
            <p>
              The Group Exercise is out of <strong className="text-[#18181B]">20 marks</strong> and
              the Interview is out of <strong className="text-[#18181B]">30</strong>, a Phase III
              total of <strong className="text-[#18181B]">50</strong>. The minimum qualifying marks
              for the Group Exercise and interviews &ldquo;will be as decided by the Bank.&rdquo;
              The advertisement does not describe the Group Exercise format.
            </p>
            <p>
              For the final merit list, Main Exam marks (objective and descriptive, out of{' '}
              <strong className="text-[#18181B]">230</strong>) are normalised to{' '}
              <strong className="text-[#18181B]">75</strong>, and the 50 Phase III marks to{' '}
              <strong className="text-[#18181B]">25</strong>, for a total of 100. You must qualify
              Phase II and Phase III separately. Preliminary marks are not added. If two candidates
              share the final cut-off score, they are ranked by age, older first.
            </p>
            <p>
              SBI decides the interview centres. Candidates who arrive after the reporting time on
              the call letter will not be allowed in.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              2026 dates: what is official, and what is not
            </h2>
            <p>
              Check{' '}
              <a
                href="https://www.ibps.in"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                ibps.in
              </a>{' '}
              and{' '}
              <a
                href="https://sbi.bank.in/web/careers/current-openings"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                sbi.bank.in/web/careers
              </a>{' '}
              before you travel. Your call letter is the source for your own date, time and venue.
            </p>

            <div className="space-y-2">
              <p>
                <strong className="text-[#18181B]">IBPS PO/MT-XVI</strong> (from official IBPS
                notices):
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Online Main examination: <strong className="text-[#18181B]">4 October 2026</strong>
                  .<span className={badgeClass}>official</span>
                </li>
                <li>
                  Main scores and the shortlist for the Personality Test and interview:{' '}
                  <strong className="text-[#18181B]">27 November 2026</strong>.
                  <span className={badgeClass}>official</span>
                </li>
                <li>
                  Online Personality Test: &ldquo;<strong className="text-[#18181B]">expected</strong>{' '}
                  to be conducted on 30 November 2026.&rdquo; IBPS used the word
                  &ldquo;expected&rdquo;; this page has not confirmed a later notice that it ran on
                  that date.<span className={badgeClass}>tentative</span>
                </li>
                <li>
                  Interview call letter: listed on the IBPS CRP page on{' '}
                  <strong className="text-[#18181B]">2 December 2026</strong>.
                  <span className={badgeClass}>official</span>
                </li>
                <li>
                  Link for uploading documents: listed on{' '}
                  <strong className="text-[#18181B]">3 December 2026</strong>.
                  <span className={badgeClass}>official</span>
                </li>
                <li>
                  Interviews: &ldquo;<strong className="text-[#18181B]">planned from 8 December 2026 onwards.</strong>&rdquo; No end date has been published.
                  <span className={badgeClass}>official</span>
                </li>
                <li>
                  Provisional allotment: <strong className="text-[#18181B]">January 2027</strong>, in
                  the notification&apos;s tentative schedule.
                  <span className={badgeClass}>tentative</span>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p>
                <strong className="text-[#18181B]">SBI PO</strong> (CRPD/PO/2026-27/09, 1,500
                posts):
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  The advertisement (18 June 2026) gave only months: Main examination in September
                  2026; Phase III in October/November 2026; final result in November/December 2026.
                  <span className={badgeClass}>official</span>
                </li>
                <li>
                  A later official SBI notice gave tentative dates: Psychometric Test on{' '}
                  <strong className="text-[#18181B]">31 October 2026</strong>; Group Exercise and
                  interviews <strong className="text-[#18181B]">from 18 November 2026 onwards</strong>
                  .<span className={badgeClass}>tentative</span>
                </li>
                <li>
                  That 18 November start was later moved. <em>The Times of India</em> (21 November
                  2026), Education Times and Testbook, quoting the SBI careers site, reported that
                  the Phase III call letter was released on{' '}
                  <strong className="text-[#18181B]">20 November 2026</strong>, that it could be
                  downloaded until <strong className="text-[#18181B]">7 December 2026</strong>, and
                  that Group Exercise and interviews would{' '}
                  <strong className="text-[#18181B]">commence from 1 December 2026</strong>. This
                  page has not retrieved the revised official PDF itself, so treat 1 December as
                  reported by those outlets, and rely on your call letter for your own slot.
                  <span className={badgeClass}>reported</span>
                </li>
                <li>
                  An end date for SBI interviews has not been officially published. Some reports
                  mention 7 December, which is also the call-letter download deadline in those
                  reports, and should not be read as a confirmed close of interviews.
                  <span className={badgeClass}>reported</span>
                </li>
                <li>
                  Public reports disagree on whether the Main result was issued on 14 or 15 October
                  2026. The official result PDF was not used for this page; mid-October 2026 is the
                  safe description.<span className={badgeClass}>reported</span>
                </li>
              </ul>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-3">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                Documents: what the official notices ask you to bring and upload
              </h2>
              <p>
                Your call letter (and, for SBI, the &ldquo;Acquaint Yourself&rdquo; booklet) can add
                to this list. If they disagree with the summary below, follow the call letter.
              </p>
              <p>
                Bring <strong className="text-[#18181B]">originals</strong>. Both organisations will
                turn you away, or cancel your candidature, if required originals are missing. IBPS
                also asks for self-attested photocopies, arranged in order. Neither IBPS nor the
                nodal bank will collect documents sent separately by post.
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-[#18181B]">IBPS PO/MT-XVI</h3>
              <p>
                The notification and the 27 November result notice both say you must produce the
                prescribed originals at the interview, without exception. You must also{' '}
                <strong className="text-[#18181B]">upload</strong> scanned PDFs through a link on{' '}
                <a
                  href="https://www.ibps.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  ibps.in
                </a>{' '}
                (listed on the CRP page on 3 December 2026). Uploading is mandatory, but it does not
                replace the originals.
              </p>
              <p>The notification&apos;s list includes:</p>
              <ol className="list-decimal pl-5 space-y-2">
                <li>Printout of the valid interview call letter.</li>
                <li>System-generated printout of your CRP-PO/MT-XVI online application.</li>
                <li>
                  Proof of date of birth (birth certificate from a competent authority, or
                  SSLC/Class X certificate showing the date of birth).
                </li>
                <li>
                  Photo identity proof, with a photocopy, in the same name as on the call letter.
                  Accepted examples are PAN card, passport, permanent driving licence, voter&apos;s
                  card with photograph, bank passbook with photograph, a photo ID on official
                  letterhead from a gazetted officer or people&apos;s representative, a recognised
                  college or university ID, Aadhaar or e-Aadhaar with photograph, employee ID, or a
                  Bar Council ID with photograph.{' '}
                  <strong className="text-[#18181B]">
                    Ration cards and learner&apos;s driving licences are not accepted.
                  </strong>{' '}
                  If you have changed your name, take the original Gazette notification, marriage
                  certificate or affidavit.
                </li>
                <li>
                  Graduation mark-sheets or certificates, including a proper document from the Board
                  or University showing that the result was declared{' '}
                  <strong className="text-[#18181B]">on or before 21 July 2026</strong>.
                </li>
                <li>
                  Caste certificate in the Government of India format, if you have applied as SC, ST
                  or OBC. OBC candidates in the creamy layer, or whose caste is not on the Central
                  List, are not entitled to OBC reservation.
                </li>
                <li>
                  Income and Asset Certificate in the prescribed format, if you have applied as EWS.
                </li>
                <li>Disability certificate, and scribe details if you used a scribe.</li>
                <li>
                  For ex-servicemen: service or discharge book, pension payment order and proof of
                  rank. If you are still in defence service, a certificate that you will be relieved
                  on or before <strong className="text-[#18181B]">20 July 2027</strong>. IBPS says
                  failure to produce this leads to immediate disqualification, and the banks will not
                  waive it.
                </li>
                <li>
                  A <strong className="text-[#18181B]">No Objection Certificate</strong> in original,
                  if you work in government, a quasi-government office, or a public sector
                  undertaking (including nationalised banks and financial institutions). The NOC must
                  not be limited to one participating bank; a conditional NOC will not be accepted.
                </li>
                <li>
                  Experience certificates, if applicable, and any other document that supports your
                  eligibility.
                </li>
              </ol>
              <p>
                The result notice also says that the photograph, biometric thumb impression and
                Aadhaar captured at the Online Main examination will be verified at the interview.
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold text-[#18181B]">SBI PO</h3>
              <p>
                The advertisement does not print as long a numbered list as IBPS, but it is strict
                about originals. Clause 24 says the original documents for eligibility, the caste
                certificate in the Government of India format, and proof of date of birth must be
                produced on the interview date.{' '}
                <strong className="text-[#18181B]">
                  You will not be allowed to attend if the originals are not produced.
                </strong>
              </p>
              <p>Also from the advertisement:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  Graduation (or equivalent) must have been passed{' '}
                  <strong className="text-[#18181B]">on or before 30 September 2026</strong>.
                  Final-year applicants who were allowed to apply provisionally have to prove that
                  they passed by that date if they are called for interview.
                </li>
                <li>
                  OBC (non-creamy layer) certificates must be in the Government of India format,
                  with the non-creamy-layer clause, and issued{' '}
                  <strong className="text-[#18181B]">
                    between 1 April 2026 and the date of interview
                  </strong>
                  .
                </li>
                <li>
                  EWS Income and Asset Certificates must be based on gross annual income for{' '}
                  <strong className="text-[#18181B]">financial year 2025-26</strong>, valid for
                  2026-27, and obtained on or before the date of document verification at the
                  interview.
                </li>
                <li>
                  PwBD disability certificates should be dated on or before the last date of
                  registration.
                </li>
                <li>
                  If you work in government, a quasi-government office, a PSU, a nationalised bank
                  or a financial institution, take a{' '}
                  <strong className="text-[#18181B]">No Objection Certificate</strong>. Without it,
                  your candidature may not be considered, and any travel expenses otherwise payable
                  will not be paid.
                </li>
                <li>
                  Take the Phase III call letter and a valid photo identity proof. For the written
                  exams, SBI listed passport, Aadhaar, PAN card, driving licence, voter ID, a bank
                  passbook with an attested photograph, a school or college ID, or a gazetted
                  officer&apos;s letterhead ID, in original plus a self-attested photocopy. Use that
                  list unless your call letter says otherwise.
                </li>
                <li>
                  Download the call letter and the &ldquo;Acquaint Yourself&rdquo; booklet from the
                  Bank&apos;s website. SBI will not post a hard copy. Read both for any extra
                  enclosures (for example forms or photographs) that this advertisement does not
                  list.
                </li>
              </ul>
              <p>
                This page does not repeat unofficial &ldquo;biodata form&rdquo; checklists from
                coaching sites (for example a set number of character certificates), because those
                were not verified from an official SBI PDF. If your call letter or booklet asks for
                them, take them.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              What the panel is likely to cover
            </h2>
            <p>
              Official notices do <strong className="text-[#18181B]">not</strong> publish a
              question list, a panel size, an interview length or a dress code. Interview
              experiences that candidates have shared publicly often mention a panel of about four
              or five people and questions on your introduction, hometown, graduation, banking
              awareness, current affairs and situational or stress questions. Treat those as hints,
              not rules.
            </p>
            <p>
              What <em>is</em> official is that the IBPS personality profile and the SBI
              psychometric findings are placed before the panel. Your answers on the day should be
              consistent with that profile and with your application form.
            </p>
            <p>
              For model answers in those question categories, use the{' '}
              <Link
                href="/guides/ibps-sbi-po-interview-questions-answers"
                className={externalLinkClass}
              >
                questions and model answers guide
              </Link>
              .
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">A day-of checklist</h2>
            <p>Use this with your call letter, not instead of it.</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                Confirm the date, reporting time and venue the night before. IBPS will not change
                them at your request. SBI will not admit anyone who arrives after the reporting
                time.
              </li>
              <li>
                Print the call letter. For IBPS, also print the system-generated application form.
              </li>
              <li>
                Pack originals and self-attested photocopies: photo ID (name exactly as on the call
                letter), date-of-birth proof, graduation documents, and any caste, EWS, PwBD,
                ex-serviceman or NOC papers that apply to you.
              </li>
              <li>
                If IBPS asked you to upload documents, do that before you travel. Still carry the
                originals.
              </li>
              <li>
                Check the name on your ID against the call letter. If you have changed your name,
                take the supporting legal document.
              </li>
              <li>
                Keep your appearance close to the photograph on your application. Do not put mehndi,
                ink or other coating on your fingers, because both IBPS and SBI may take or match a
                biometric thumb impression.
              </li>
              <li>
                Reach the centre with time to spare. Do not carry anything the call letter
                prohibits.
              </li>
              <li>
                For SBI, take whatever extra forms or photographs the &ldquo;Acquaint
                Yourself&rdquo; booklet and call letter list.
              </li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              Frequently asked questions
            </h2>
            <div className="space-y-4">
              {FAQS.map((item) => (
                <div
                  key={item.q}
                  className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-1.5"
                >
                  <h3 className="font-semibold text-[#18181B]">{item.q}</h3>
                  <p className="text-[#3F3F46]">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        </article>

        {/* Closing CTA & Disclaimer */}
        <section className="rounded-2xl border border-[#C7D2FE] bg-white p-6 sm:p-8 space-y-5 shadow-[0_10px_35px_rgba(79,70,229,0.06)]">
          <div className="space-y-2">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              Practise for the interview with Merit&apos;s AI board
            </h2>
            <p className="text-sm text-[#3F3F46] leading-relaxed">
              Knowing the marks and the document list is only half the work. The other half is
              answering aloud, under a bit of pressure, in a way that matches your form.
            </p>
            <p className="text-sm text-[#3F3F46] leading-relaxed">
              Merit is an AI voice interview practice site for IBPS and SBI PO candidates. You
              speak with a four-member board (Chairman, RBI Nominee, Economist and CGM HR) in Indian
              English, Hinglish or Hindi, then get a question-by-question critique and a 100-mark
              scorecard with an estimated IBPS 80:20 or SBI 75:25 result.
            </p>
          </div>

          <ul className="space-y-2 text-sm text-[#3F3F46] leading-relaxed list-disc pl-5">
            <li>
              <strong className="text-[#18181B]">
                Start with a free mock interview with 1 panelist:
              </strong>{' '}
              a short session with the Chairman (3 to 4 questions), with no payment needed.
            </li>
            <li>
              <strong className="text-[#18181B]">Starter, ₹199 (one-time):</strong> 3 full
              four-member mock boards, valid 60 days.
            </li>
            <li>
              <strong className="text-[#18181B]">Complete Board Pass, ₹499 (one-time):</strong> 5
              full mock boards plus 5 single-seat drills, valid 60 days.
            </li>
          </ul>

          <div className="space-y-3">
            <div>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold shadow-[0_2px_0_#312E81] active:translate-y-0.5 transition"
              >
                <span>Try a free mock interview with 1 panelist</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </Link>
            </div>
            <p className="text-sm text-[#3F3F46] leading-relaxed">
              You can also work through the{' '}
              <Link
                href="/guides/ibps-sbi-po-interview-questions-answers"
                className={externalLinkClass}
              >
                common questions and model answers
              </Link>
              , then practise them aloud.
            </p>
          </div>

          <div className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8] p-4 flex items-start gap-2.5 text-xs text-[#92400E] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
            <p>
              {SITE_CONFIG.nonAffiliationNotice} {SITE_CONFIG.aiAccuracyNotice}
            </p>
          </div>
        </section>

        {/* Sources */}
        <section className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-3 text-sm text-[#3F3F46] leading-relaxed">
          <h2 className="font-display font-bold text-xl text-[#18181B]">Sources</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              IBPS CRP-PO/MT-XVI detailed notification (30 June 2026):{' '}
              <a
                href="https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                PDF
              </a>
            </li>
            <li>
              IBPS Main result and shortlist notice (27 November 2026):{' '}
              <a
                href="https://www.ibps.in/wp-content/uploads/1_Notification-1.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                PDF
              </a>
            </li>
            <li>
              IBPS CRP-PO/MT-XVI updates (call letter 2 December 2026; document upload 3 December
              2026):{' '}
              <a
                href="https://www.ibps.in/index.php/management-trainees-xvi/"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                ibps.in
              </a>
            </li>
            <li>
              SBI PO advertisement CRPD/PO/2026-27/09 (18 June 2026):{' '}
              <a
                href="https://sbi.bank.in/csfile/18062026_1_Detailed_Adv.2026.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                PDF
              </a>
            </li>
            <li>
              SBI notice of tentative Phase III dates (Psychometric Test 31 October 2026; Group
              Exercise and interviews from 18 November 2026):{' '}
              <a
                href="https://sbi.bank.in/webfiles/uploads/files_2627/10/Notice.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                PDF
              </a>
            </li>
            <li>
              <em>The Times of India</em>, 21 November 2026, on the SBI call letter and a 1
              December start:{' '}
              <a
                href="https://timesofindia.indiatimes.com/education/news/sbi-po-interview-call-letter-2026-released-download-phase-3-ge-and-interview-admit-card/articleshow/136048309.cms"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                article
              </a>
            </li>
          </ul>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
