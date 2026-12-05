import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { createPageMetadata, SITE_URL } from '@/lib/seo';
import { SITE_CONFIG } from '@/lib/site-config';
import { JsonLd } from '@/components/JsonLd';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

const TITLE = 'IBPS & SBI PO Interview Questions and Model Answers';
const DESCRIPTION =
  'Commonly asked IBPS and SBI PO interview questions with honest model answers: intro, banking, current affairs, situational and stress. Updated 5 Dec 2026.';
const PATH = '/guides/ibps-sbi-po-interview-questions-answers';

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
    q: 'Do IBPS and SBI publish a list of PO interview questions?',
    a: 'No. Neither publishes one, and questions vary by panel. The categories on this page are based on candidate-reported experiences and on official RBI releases, so treat them as preparation guides rather than predictions.',
  },
  {
    q: 'How many marks is the IBPS PO interview, and how much does it count?',
    a: 'The IBPS PO/MT-XVI interview is out of 100 marks, with a minimum qualifying score of not less than 40% (35% for SC/ST/OBC/PwBD candidates). The main exam and interview are weighted 80:20 in the final score.',
  },
  {
    q: 'How is the SBI PO interview scored?',
    a: "SBI's Phase III has a Group Exercise (20 marks) and an Interview (30 marks). Main exam marks (out of 230) are normalised to 75 and Phase III marks (out of 50) to 25 for the final merit list. The Bank decides the minimum qualifying marks.",
  },
  {
    q: 'What is the current repo rate, as of December 2026?',
    a: "The RBI's Monetary Policy Committee raised the repo rate by 50 basis points from 5.50% to 6.00% on 4 December 2026. The SDF rate is 5.75%, and the MSF rate and Bank Rate are 6.25%.",
  },
  {
    q: 'What is the best way to answer "Tell me about yourself" in a PO interview?',
    a: "Keep it under a minute: who you are, your education, one real thing you've done, why banking, and a closing line you're happy to be asked about. Use your own facts, not a memorised script.",
  },
  {
    q: "What should I do if I don't know the answer to a banking question?",
    a: "Say so honestly, share what you do know, and say how you'd find out. Panels generally respond better to honesty than to a confident wrong answer.",
  },
  {
    q: 'Does the interview include a personality or psychometric test?',
    a: "Yes. IBPS has a self-report personality test that's non-qualifying but mandatory to be called for interview, and SBI has a psychometric test. Both banks say the profile is placed before the interview panel.",
  },
  {
    q: 'How can I practise these questions out loud?',
    a: 'Speak your answers to a friend or a mirror, or practise with an AI voice board. Merit has a free mock interview with 1 panelist (the Chairman), plus paid packs for the full 4-member board.',
  },
] as const;

const guideJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Article',
      '@id': `${SITE_URL}${PATH}#article`,
      headline: 'IBPS & SBI PO Interview Questions with Model Answers (2026)',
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
const modelAnswerClass = 'bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl p-4 space-y-2';

export default function IbpsSbiPoInterviewGuidePage() {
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
            IBPS &amp; SBI PO Interview Questions with Model Answers (2026)
          </h1>
          <p className="text-xs text-[#71717A] font-mono">Last updated: 5 December 2026</p>
        </div>

        <article className="rounded-2xl border border-[#E4E4E7] bg-white p-6 sm:p-8 space-y-8 text-sm text-[#3F3F46] leading-relaxed">
          <section className="space-y-4">
            <p className="italic text-[#52525B]">
              Rates and figures are dated and sourced; check them against the RBI website before you
              walk in.
            </p>
            <p>
              SBI started its PO Group Exercise and interviews on 1 December 2026, and IBPS
              interviews for CRP PO/MT-XVI are planned from 8 December 2026. If you have a call
              letter, you are probably wondering what the panel will actually ask.
            </p>
            <p>
              Neither IBPS nor SBI publishes a question list, and panels differ. What we can do is
              group the questions candidates keep reporting into six categories and show you how an
              honest answer sounds. The categories below come from candidate-reported interview
              experiences, such as the compilation on{' '}
              <a
                href="https://www.oliveboard.in/blog/ibps-po-interview-experience/"
                target="_blank"
                rel="noopener noreferrer"
                className={externalLinkClass}
              >
                Oliveboard
              </a>
              , and from the topics in official RBI releases. The model answers are written as
              examples. Use the structure, not the exact words. Replace anything in [square
              brackets] with your own details.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              How much does the interview count?
            </h2>
            <p>Quick context, from the official notifications:</p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-[#18181B]">IBPS PO/MT-XVI:</strong> the interview carries{' '}
                <strong className="text-[#18181B]">100 marks</strong>. The minimum qualifying score
                is not less than 40% (35% for SC/ST/OBC/PwBD). Main exam and interview are weighted{' '}
                <strong className="text-[#18181B]">80:20</strong> in the final score. (
                <a
                  href="https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  IBPS notification
                </a>
                )
              </li>
              <li>
                <strong className="text-[#18181B]">SBI PO (CRPD/PO/2026-27/09):</strong> Phase III
                has a Group Exercise (<strong className="text-[#18181B]">20 marks</strong>) and an
                Interview (<strong className="text-[#18181B]">30 marks</strong>). Main exam marks
                (out of 230) are normalised to <strong className="text-[#18181B]">75</strong>, and
                the 50 Phase III marks to <strong className="text-[#18181B]">25</strong>. The Bank
                decides the minimum qualifying marks. (
                <a
                  href="https://sbi.bank.in/csfile/18062026_1_Detailed_Adv.2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  SBI advertisement
                </a>
                )
              </li>
            </ul>
            <p>
              Both processes also include a personality or psychometric test that goes to the panel
              before you walk in. IBPS describes its test as a self-report. Both banks say the
              profile is placed before the interview panel. So the panel may already have a picture
              of you. Your answers should match who you said you are.
            </p>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                1. Introduction and background questions
              </h2>
              <p>
                Almost every interview starts here. Candidates report being asked to introduce
                themselves, about family background, hobbies, and why they chose banking.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">&ldquo;Tell me about yourself.&rdquo;</h3>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">What the panel wants:</strong> a clear, short
                summary in under a minute that gives them something to ask next.
              </p>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;Good morning, sir, madam. I&apos;m [name], from [city, state]. I completed
                  my [degree] in [subject] from [college] in [year]. Over the last [period]
                  I&apos;ve been preparing for banking exams, and I also [one real thing: a job,
                  project, internship, teaching, a family business you helped with]. I&apos;m
                  interested in banking because [one honest, specific reason]. My strength is
                  [strength with a real example]. I&apos;m still working on [real weakness], and
                  I&apos;m doing it by [what you actually do]. I&apos;d like to start my career as a
                  PO because I want to learn how a branch really works.&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip:</strong> end on something you&apos;re happy
                to be asked about.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Why banking? Why PO?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;I grew up seeing [a real experience: my father&apos;s loan process, the
                  bank branch in our town, helping my grandmother use UPI]. That made me curious
                  about how a bank decides who to trust with money. A PO role lets me learn credit,
                  deposits, and customer handling early. I&apos;m not claiming banking is the only
                  option I considered. I looked at [other options] too, but this is the one where I
                  think I can be useful from the first year.&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip:</strong> an honest, specific story beats
                &ldquo;serving the nation&rdquo;. If you mention public service, name what
                you&apos;d actually do.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Your strengths and weaknesses?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;My strength is consistency. For example, [real example, like finishing a
                  long project or preparing for months]. My weakness is that I sometimes
                  over-prepare and spend too long on details. I&apos;ve started setting time limits
                  for tasks, and I can show it works because [small evidence].&rdquo;
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                2. Home state, hometown and graduation questions
              </h2>
              <p>
                Panels often start from your DAF (the form you filled in). They like questions you
                can&apos;t memorise, so they use your own details: your hometown, your degree, and
                the gaps in your story.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Tell us about your hometown.&rdquo; / &ldquo;What is it known for?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;I&apos;m from [town], in [district, state]. It&apos;s known for [one or two
                  real things: an industry, a crop, a festival, a historical place]. The main local
                  economy is [fact you know to be true]. If I&apos;m posted there, I&apos;d be able
                  to [real advantage, e.g. speak the language, understand local farming credit
                  cycles].&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip:</strong> read your own district&apos;s
                recent news before the interview. Candidates report being asked about local
                personalities and newly opened facilities in their city.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;How does your degree relate to banking?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer (non-commerce degree)
                </p>
                <p>
                  &ldquo;My degree is in [subject]. It taught me [skill: analysing data, working
                  with numbers, problem-solving]. For example, [one real project or topic].
                  I&apos;ve also read up on banking basics, so I can connect the two: [one concrete
                  link, e.g. how an engineer might look at a project loan&apos;s technical
                  feasibility].&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip:</strong> if you say you can explain
                something, be ready to. Candidates have reported being asked &ldquo;What is a
                balance sheet?&rdquo; and &ldquo;What is a profit and loss account?&rdquo; right
                after such statements.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;You have a gap after graduation. What happened?&rdquo; / &ldquo;Did you get
                a placement?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;After graduating in [year] I spent [time] on [real activity]. I decided in
                  [month] that banking is where I want to be, and I&apos;ve been preparing for it
                  since. I didn&apos;t get a campus placement in [reason, honestly stated]. It
                  pushed me to look for a role where I&apos;d be selected on merit, which is one
                  reason I chose this exam.&rdquo;
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                3. Banking awareness questions
              </h2>
              <p>
                These test whether you know the basics of the sector. Candidate reports regularly
                mention NPA, SMA, PSL, financial inclusion, PMJDY, KYC, DICGC and RBI policy.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">&ldquo;What is an NPA?&rdquo;</h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;A term loan becomes a non-performing asset when interest or an instalment
                  of principal remains overdue for more than 90 days. Before that, banks classify
                  early stress as special mention accounts. For term loans, SMA-0 is when
                  principal, interest or any other amount is overdue for up to 30 days; SMA-1 is
                  more than 30 days and up to 60 days; and SMA-2 is more than 60 days and up to 90
                  days. Once a loan is an NPA, it is classified further as a substandard asset if it
                  has remained an NPA for up to 12 months, a doubtful asset after 12 months in the
                  substandard category, or a loss asset if recovery is considered uncollectible.
                  RBI&apos;s latest Financial Stability Report (June 2026) put the gross NPA ratio
                  of scheduled commercial banks at 1.8% and net NPA at 0.4% in March 2026.&rdquo;
                </p>
              </div>
              <p className="text-xs text-[#52525B] italic">
                (Sources:{' '}
                <a
                  href="https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13146"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  RBI IRACP Directions, 2025, updated 1 October 2026
                </a>
                , paragraphs 42(1), 5(2), 5(12) and 63;{' '}
                <a
                  href="https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13145"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  RBI Resolution of Stressed Assets Directions, 2025, updated 1 October 2026
                </a>
                , paragraph 15; Business Standard on the RBI Financial Stability Report, 30 June
                2026.)
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;What is the repo rate? What is it now?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;The repo rate is the rate at which RBI lends short-term money to banks
                  against government securities. On 4 December 2026 the Monetary Policy Committee
                  raised it by 50 basis points, from 5.50% to{' '}
                  <strong className="text-[#18181B]">6.00%</strong>. As a result the standing
                  deposit facility rate is 5.75%, and the marginal standing facility rate and the
                  Bank Rate are both 6.25%. The stance remains &apos;calibrated tightening&apos;. The
                  RBI Governor linked the move to inflation: headline CPI inflation rose to 6.1% in
                  October, above the 6% upper tolerance level.&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip:</strong> know the date, the size of the
                move, the reason, and what came before. The previous change was on 7 October 2026, a
                25 bps hike to 5.50%.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;What are CRR and SLR? What are they today?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;CRR is the share of a bank&apos;s deposits (its net demand and time
                  liabilities) that it must keep with RBI as cash. SLR is the share it must hold in
                  safe, liquid assets such as government securities. In RBI&apos;s weekly statistics
                  for the week ended 27 November 2026, CRR was 3.00% and SLR 18.00%.&rdquo;
                </p>
              </div>
              <p className="text-xs text-[#52525B] italic">
                (Caveat: that is the latest published week we checked, before the 4 December policy.
                The 4 December statement doesn&apos;t announce a change.)
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;What is financial inclusion? What is PMJDY?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;Financial inclusion means making sure everyone, especially poorer and rural
                  people, can use basic financial services: a bank account, payments, credit,
                  insurance and pension. Pradhan Mantri Jan Dhan Yojana, launched on 28 August 2014,
                  was built for that. According to PIB, 59.09 crore PMJDY accounts had been opened
                  as of 19 August 2026, with about 78% in rural and semi-urban areas. Accounts come
                  with a RuPay debit card and an overdraft facility of up to ₹10,000.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">&ldquo;What is DICGC?&rdquo;</h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;It is the Deposit Insurance and Credit Guarantee Corporation, a subsidiary
                  of RBI. If a bank fails, it insures each depositor up to ₹5 lakh per bank,
                  covering both principal and interest.&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">Tip for all banking questions:</strong>{' '}
                &ldquo;I&apos;m not sure about the exact number, but here&apos;s what I
                know...&rdquo; is a better answer than a confident wrong figure. Most panels respond
                better to honesty than to a confident wrong figure.
              </p>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                4. Current affairs questions (as of 5 December 2026)
              </h2>
              <p>
                Expect questions on the latest RBI decision, inflation, growth and anything about
                banks in the news. Here are three you should be ready for, using sourced figures.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;What did RBI do in its latest policy, and why?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;On 4 December 2026 the MPC raised the repo rate by 50 basis points to 6.00%
                  and kept the &apos;calibrated tightening&apos; stance. The Governor said inflation
                  pressures are broad-based, and that headline CPI inflation, at 6.1% in October,
                  had crossed the upper tolerance level of 6% for the first time in two years. The
                  MPC also raised its growth forecast to 7.5% for 2026-27. RBI&apos;s inflation
                  mandate is 4% with a band of plus or minus 2 percentage points, and the government
                  has kept that framework for April 2026 to March 2031.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;How would a repo hike affect a home-loan borrower?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;Most floating-rate loans are linked to an external benchmark such as the
                  repo rate, so the lending rate rises and EMIs or tenures go up. Deposit rates may
                  also rise over time, which helps savers. The aim is to reduce demand and ease
                  inflation.&rdquo;
                </p>
              </div>
              <p className="text-xs text-[#52525B] italic">
                (This explanation is general banking knowledge, not a figure. If asked about
                specific EMI changes, work out the arithmetic aloud.)
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Tell us about UPI&apos;s growth.&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;UPI processed about 24.72 billion transactions worth ₹31.13 lakh crore in
                  November 2026, according to NPCI data reported by Business Standard. That was up
                  21% in volume and 18% in value compared with November 2025. October 2026 was the
                  record month so far, at 25.47 billion transactions.&rdquo;
                </p>
              </div>
              <p className="text-[#52525B]">
                <strong className="text-[#18181B]">How to prepare:</strong> pick five figures you
                can say confidently, know the source and date, and ignore the rest. Keep five
                figures you can say confidently, with the source and date, and recheck them the day
                before you go in.
              </p>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                5. Situational questions
              </h2>
              <p>
                These test judgement. There is rarely one right answer. They want to see how you
                reason.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;A customer is shouting at you at the counter. What do you do?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;First I&apos;d stay calm and let them finish, because they usually need to
                  be heard before they&apos;ll listen. I&apos;d apologise for the inconvenience
                  without admitting fault, ask what exactly went wrong, and check it in the system.
                  If I can fix it, I&apos;d do it and tell them when. If I can&apos;t, I&apos;d
                  explain the reason and escalate to my manager, telling the customer who will call
                  them and by when. I&apos;d keep other customers in mind and, if needed, move the
                  conversation to a quieter spot.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;You&apos;re asked to sanction a loan, but you feel a bit unsure. What do you
                do?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;I&apos;d go through the file again: income proof, repayment history,
                  collateral and the purpose of the loan. If something doesn&apos;t add up, I&apos;d
                  ask the applicant for clarity, and talk to my seniors. A bank loan isn&apos;t one
                  person&apos;s decision, and I&apos;d rather ask a question than approve something
                  I can&apos;t justify. At the same time, I&apos;d not refuse a good borrower just
                  because I&apos;m cautious. I&apos;d learn the policy well enough to tell the
                  difference.&rdquo;
                </p>
              </div>
              <p className="text-xs text-[#52525B] italic">
                (This is inspired by a question reported by candidates: &ldquo;If you avoid risk,
                how will you sanction loans?&rdquo;)
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Would you be willing to work in a rural branch?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;Yes. A PO can be posted anywhere, and I understand that. If I&apos;m posted
                  in a rural area, I&apos;d learn the local language, understand local needs such as
                  agricultural credit and small business loans, and use the visit to see financial
                  inclusion in practice.&rdquo;
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-5">
            <div className="space-y-2">
              <h2 className="font-display font-bold text-xl text-[#18181B]">
                6. Stress questions
              </h2>
              <p>
                Some panels push back on purpose to see how you react. You might be interrupted,
                challenged or asked a deliberately awkward question.
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Do you think this job is below your qualification?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;No, I don&apos;t. A PO job carries a lot of responsibility, and I&apos;d
                  learn something new every day. My degree helps me analyse; what I want to learn is
                  how a bank works on the ground.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;Why should we select you instead of other candidates?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;I can&apos;t speak for the others. What I can say is that I&apos;m [one
                  concrete strength, with proof], I&apos;ve prepared seriously for this role, and
                  I&apos;m honest about what I don&apos;t know yet. I&apos;d work hard to fill those
                  gaps.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">
                &ldquo;You didn&apos;t know the answer to that last question. Doesn&apos;t that
                worry you?&rdquo;
              </h3>
              <div className={modelAnswerClass}>
                <p className="text-xs font-mono font-semibold uppercase tracking-wider text-[#52525B]">
                  Model answer
                </p>
                <p>
                  &ldquo;It does bother me, and I&apos;d like to learn it. I&apos;d rather tell you
                  that than guess. Could you tell me the right answer? I&apos;ll make sure I note it
                  down.&rdquo;
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="font-semibold text-[#18181B]">Keeping your cool</h3>
              <ol className="list-decimal pl-5 space-y-1.5">
                <li>
                  <strong className="text-[#18181B]">Pause before answering.</strong> Two seconds
                  feels long to you and short to them.
                </li>
                <li>
                  <strong className="text-[#18181B]">Acknowledge, don&apos;t argue.</strong>{' '}
                  &ldquo;That&apos;s a fair point, sir&rdquo; costs nothing.
                </li>
                <li>
                  <strong className="text-[#18181B]">Answer the actual question</strong>, not the
                  one you wish you&apos;d been asked.
                </li>
                <li>
                  <strong className="text-[#18181B]">Stop when you&apos;re done.</strong>{' '}
                  Over-explaining is a common reaction to pressure.
                </li>
              </ol>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-xl text-[#18181B]">
              Tips that apply to every category
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-[#18181B]">Know your own DAF cold.</strong> Everything on it
                can be a question.
              </li>
              <li>
                <strong className="text-[#18181B]">Use real examples.</strong> One true story is
                worth more than three generic claims.
              </li>
              <li>
                <strong className="text-[#18181B]">
                  Say &ldquo;I don&apos;t know&rdquo; when you don&apos;t.
                </strong>{' '}
                Then say how you&apos;d find out.
              </li>
              <li>
                <strong className="text-[#18181B]">Update your facts on the day.</strong>{' '}
                RBI&apos;s rates changed on 4 December 2026. Check{' '}
                <a
                  href="https://www.rbi.org.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  rbi.org.in
                </a>{' '}
                for anything newer than this page.
              </li>
              <li>
                <strong className="text-[#18181B]">Bring the right documents.</strong> Follow your
                call letter. The official lists are in the{' '}
                <a
                  href="https://www.ibps.in/wp-content/uploads/Detailed-Notification_CRP-PO-XVI_Final_V1_30.06.2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  IBPS CRP-PO/MT-XVI notification
                </a>{' '}
                and the{' '}
                <a
                  href="https://sbi.bank.in/csfile/18062026_1_Detailed_Adv.2026.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={externalLinkClass}
                >
                  SBI PO advertisement
                </a>
                .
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
              Practise these questions aloud with Merit&apos;s AI board
            </h2>
            <p className="text-sm text-[#3F3F46] leading-relaxed">
              Reading answers helps; saying them under pressure counts.
            </p>
            <p className="text-sm text-[#3F3F46] leading-relaxed">
              Merit is an AI voice interview practice site for IBPS and SBI PO candidates. You face
              a four-member board (Chairman, RBI Nominee, Economist and CGM HR) and speak your
              answers in Indian English, Hinglish or Hindi. After each session you get a
              question-by-question critique, model answers and a 100-mark scorecard with an
              estimated IBPS 80:20 or SBI 75:25 result.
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
              full mock boards plus 5 single-seat drills, valid 60 days, including a stress-panel
              setting.
            </li>
          </ul>

          <div>
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] text-white text-xs sm:text-sm font-semibold shadow-[0_2px_0_#312E81] active:translate-y-0.5 transition"
            >
              <span>Try a free mock interview with 1 panelist</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </Link>
          </div>

          <div className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8] p-4 flex items-start gap-2.5 text-xs text-[#92400E] leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" strokeWidth={1.75} />
            <p>
              {SITE_CONFIG.nonAffiliationNotice} {SITE_CONFIG.aiAccuracyNotice}
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
