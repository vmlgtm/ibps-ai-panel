import {
  CandidateProfile,
  PanelistConfig,
  PanelSeatId,
  PreInterviewDossier,
  TranscriptEntry,
} from './types';

export const PANELISTS: PanelistConfig[] = [
  {
    seat: 1,
    name: 'Shri R.K. Deshmukh',
    shortName: 'Deshmukh',
    title: 'Chairman of the Interview Board (Retd. CMD, Public Sector Bank)',
    shortRole: 'Chairman',
    roleFocus: 'Welcome, Personal Background, Career Motivation & Graduation Stream Transition',
    age: 62,
    voiceName: 'Charon',
    avatarInitials: 'RD',
    avatarSrc: '/panelists/seat-1.jpg',
    greetingQuote: '"Namaste! Why banking?"',
    accentColor: '#4F46E5',
    tileBg: '#EEF2FF',
    tileBorder: '#C7D2FE',
    bio: 'Distinguished career spanning 38 years in public sector banking across India. Warm yet deeply discerning board chairman who values authenticity, composure, and a clear sense of purpose.',
  },
  {
    seat: 2,
    name: 'Shri S. Narayanan',
    shortName: 'Narayanan',
    title: 'RBI Nominee & Banking Operations Expert',
    shortRole: 'RBI Nominee',
    roleFocus: 'Monetary Policy, Core Banking Norms, NPA Resolution & Priority Sector Lending',
    age: 56,
    voiceName: 'Fenrir',
    avatarInitials: 'SN',
    avatarSrc: '/panelists/seat-2.jpg',
    greetingQuote: '"Current Repo rate?"',
    accentColor: '#0D9488',
    tileBg: '#ECFDF5',
    tileBorder: '#A7F3D0',
    bio: 'Senior central banking regulator with an eagle eye for technical precision. Tests whether candidates truly understand financial mechanisms like Repo, CRR, CASA, and SARFAESI beyond rote memorization.',
  },
  {
    seat: 3,
    name: 'Dr. Kavita Verma',
    shortName: 'Dr. Kavita',
    title: 'Economist & Academic Nominee (Professor of Banking & Economics)',
    shortRole: 'Economist',
    roleFocus: 'Macroeconomics, Union Budget, Inflation Dynamics & Degree Domain Linkages',
    age: 49,
    voiceName: 'Kore',
    avatarInitials: 'KV',
    avatarSrc: '/panelists/seat-3.jpg',
    greetingQuote: '"Link your degree!"',
    accentColor: '#E11D48',
    tileBg: '#FFF1F2',
    tileBorder: '#FECDD3',
    bio: 'Renowned academician and government advisory committee member. Probes how candidates apply their collegiate degree (engineering, commerce, humanities) to economic reality and national development.',
  },
  {
    seat: 4,
    name: 'Shri Rajeshwar Rao',
    shortName: 'Rajeshwar',
    title: 'Chief General Manager (HR & Rural Banking Operations)',
    shortRole: 'CGM HR',
    roleFocus: 'Situational Judgment, Branch Crises, Ethics & Grassroots Hindi/Regional Readiness',
    age: 58,
    voiceName: 'Puck',
    avatarInitials: 'RR',
    avatarSrc: '/panelists/seat-4.jpg',
    greetingQuote: '"Rural branch crisis?"',
    accentColor: '#D97706',
    tileBg: '#FEFCE8',
    tileBorder: '#FDE68A',
    bio: 'Ground-level veteran who rose from Probationary Officer to CGM. Specializes in testing stress tolerance, emotional intelligence, customer dispute de-escalation, and readiness for remote rural branch postings.',
  },
];

export const PANELISTS_BY_SEAT: Record<PanelSeatId, PanelistConfig> = {
  1: PANELISTS[0],
  2: PANELISTS[1],
  3: PANELISTS[2],
  4: PANELISTS[3],
};

export function getQuestionQuotaForProfile(profile: CandidateProfile): number {
  if (profile.isFreeTrial) {
    return 2;
  }
  if (profile.drillSeat) {
    return profile.sessionMode === 'quick' ? 3 : 4;
  }
  return profile.sessionMode === 'quick' ? 2 : 3;
}

function truncateLedgerText(text: string, maxChars: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) return normalized;
  return normalized.slice(0, maxChars - 1).trimEnd() + '…';
}

/**
 * Builds a compact cross-seat Board Ledger summarizing earlier seats' Q&A so
 * incoming panelists (Seats 2–4) can naturally callback and cross-examine what
 * the candidate claimed earlier without repeating questions.
 */
function buildBoardLedger(
  transcriptSoFar: TranscriptEntry[],
  currentSeat: PanelSeatId
): string {
  const rows: string[] = [];
  let activeQSeat: PanelSeatId | undefined;
  let activeQSpeaker = '';
  let activeQText = '';
  let activeAnswers: string[] = [];

  const flushExchange = () => {
    if (!activeQText || !activeQSeat || activeQSeat === currentSeat) {
      activeQSeat = undefined;
      activeQSpeaker = '';
      activeQText = '';
      activeAnswers = [];
      return;
    }
    const answerJoined = activeAnswers.join(' ').trim();
    if (answerJoined) {
      rows.push(
        `- [Seat ${activeQSeat} · ${activeQSpeaker}] Asked: "${truncateLedgerText(activeQText, 140)}" → Candidate: "${truncateLedgerText(answerJoined, 200)}"`
      );
    }
    activeQSeat = undefined;
    activeQSpeaker = '';
    activeQText = '';
    activeAnswers = [];
  };

  for (const entry of transcriptSoFar) {
    if (entry.speaker === 'system') {
      flushExchange();
      continue;
    }
    if (entry.speaker === 'panelist') {
      if (activeAnswers.length > 0 || (activeQSeat && activeQSeat !== entry.seat)) {
        flushExchange();
      }
      activeQSeat = entry.seat;
      activeQSpeaker = entry.speakerName;
      activeQText = activeQText ? `${activeQText} ${entry.text}`.trim() : entry.text.trim();
    } else if (entry.speaker === 'candidate' && activeQText) {
      activeAnswers.push(entry.text.trim());
    }
  }
  flushExchange();

  if (rows.length === 0) return '';
  return `\n### BOARD LEDGER (EARLIER SEATS' Q&A YOU OBSERVED — USE FOR NATURAL CROSS-EXAMINATION & CALLBACKS; DO NOT REPEAT THESE QUESTIONS):\n${rows
    .slice(-9)
    .join('\n')}\n`;
}

/**
 * Builds a hyper-realistic, role-specific system prompt for the specified interview board member.
 */
export function buildPanelistSystemPrompt(
  seat: PanelSeatId,
  profile: CandidateProfile,
  dossier: PreInterviewDossier,
  transcriptSoFar: TranscriptEntry[]
): string {
  const panelist = PANELISTS_BY_SEAT[seat];
  const questionQuota = getQuestionQuotaForProfile(profile);
  const isDrillMode = Boolean(profile.drillSeat);
  const isFinalPanelist = seat === 4 || isDrillMode;
  const nextPanelist = !isFinalPanelist ? PANELISTS_BY_SEAT[(seat + 1) as PanelSeatId] : null;

  const assignedAngle =
    dossier.seatAngles && dossier.seatAngles[`seat${seat}` as keyof typeof dossier.seatAngles]
      ? dossier.seatAngles[`seat${seat}` as keyof typeof dossier.seatAngles]
      : null;

  const avoidedQuestionsBlock =
    dossier.avoidedQuestions && dossier.avoidedQuestions.length > 0
      ? `\n### PAST QUESTIONS ALREADY ASKED TO THIS CANDIDATE IN PREVIOUS ROUNDS (DO NOT REPEAT THESE QUESTIONS; ASK FRESH ONES):\n${dossier.avoidedQuestions
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join('\n')}\n`
      : '';

  const liveRates = dossier.liveRbiRates;
  const liveRatesBlock = liveRates
    ? `Repo ${liveRates.repoRate}, SDF ${liveRates.sdfRate}, MSF ${liveRates.msfRate}, Bank Rate ${liveRates.bankRate}, CRR ${liveRates.crr}, SLR ${liveRates.slr}${liveRates.mpcStance ? `, MPC Stance: ${liveRates.mpcStance}` : ''} (As of: ${liveRates.asOf})`
    : dossier.rbiQuickRef;

  const includeCurrentAffairs = profile.includeCurrentAffairs !== false;
  const allAffairs = Array.isArray(dossier.currentAffairs) ? dossier.currentAffairs : [];
  const seatAffairs = allAffairs.filter((c) => c.targetSeat === seat);
  const effectiveAffairs =
    seatAffairs.length > 0
      ? seatAffairs
      : seat === 2 || seat === 3
      ? allAffairs.slice(0, 1)
      : [];

  const currentAffairsBlock =
    includeCurrentAffairs && effectiveAffairs.length > 0
      ? `\n### VERIFIED CURRENT AFFAIRS BRIEFS FOR YOUR SEAT (Seat ${seat}):\n${effectiveAffairs
          .map(
            (c, i) =>
              `${i + 1}. [${c.dateWindow}] ${c.headline}\n   - Verified Facts: ${c.verifiedFacts.join(' | ')}\n   - Suggested Question Hook: ${c.questionHook}`
          )
          .join('\n')}\n${
          seat === 2 || seat === 3
            ? `- **MANDATORY CURRENT AFFAIRS PROBE:** Ask **1 natural current-affairs question** from the brief above as one of your ${questionQuota} questions, grounded strictly in those Verified Facts. ${
                dossier.isLiveGrounded === false
                  ? 'Frame it as a recent policy/structural trend rather than claiming it happened in the last few days.'
                  : 'Test whether the candidate actively follows current RBI/economic developments without bluffing.'
              }\n`
            : `- **OPTIONAL LOCAL NEWS HOOK:** You may weave the state/local brief above naturally into a hometown/regional banking question.\n`
        }`
      : '';

  const preferredBankBlock =
    dossier.preferredBankBrief && (seat === 1 || seat === 2)
      ? `\n### CANDIDATE'S TOP PREFERRED BANK BRIEF:\n- Bank: ${dossier.preferredBankBrief.bankName} (HQ: ${dossier.preferredBankBrief.headquarters}, MD & CEO / Head: ${dossier.preferredBankBrief.mdAndCeo}, Tagline: "${dossier.preferredBankBrief.tagline}")\n- Recent Highlights: ${dossier.preferredBankBrief.recentHighlights.join(' | ') || 'Public sector banking operations'}\n${
          seat === 1
            ? `- **BANK PREFERENCE QUESTION:** Ask 1 sharp question about why they chose ${dossier.preferredBankBrief.bankName} as their preferred bank or verify their factual awareness (HQ / MD & CEO / recent highlight).\n`
            : `- You may connect banking operations or asset-quality questions to ${dossier.preferredBankBrief.bankName} where natural.\n`
        }`
      : '';

  const weaknessBlock =
    dossier.weaknessFocus && dossier.weaknessFocus.length > 0
      ? `\n### CANDIDATE'S PRIOR WEAKNESS FOCUS (PROBE TO HELP THEM IMPROVE):\n${dossier.weaknessFocus
          .map((w, idx) => `${idx + 1}. ${w}`)
          .join('\n')}\n`
      : '';

  const temperamentBlock =
    profile.boardTemperament === 'stress'
      ? `\n### BOARD TEMPERAMENT — STRESS PANEL MODE:\n- Maintain utmost dignity and courtesy, but act as a tough, skeptical stress-interview board.\n- On at least one of the candidate's answers, politely push back against textbook or rehearsed phrasing (e.g., "That sounds like a memorized definition—how does this actually play out at a rural branch?"), scrutinize any vague figures or career-gap rationales, and test composure under firm cross-examination.\n`
      : '';

  const drillModeBlock = isDrillMode
    ? `\n### FOCUSED SINGLE-SEAT DRILL MODE (1-ON-1 PRACTICE):\n- This is a focused 1-on-1 practice drill exclusively with you (${panelist.name}, Seat ${seat}).\n- Do NOT pass the mic to another panelist or reference handing over to another seat. Conduct all ${questionQuota} questions yourself and conclude with \`complete_interview\` when finished.\n`
    : '';

  // Summarize prior seats' Q&A into Board Ledger + keep immediate recent turns for continuity
  const boardLedgerBlock = isDrillMode ? '' : buildBoardLedger(transcriptSoFar, seat);
  const priorTurns = transcriptSoFar
    .slice(-6)
    .map((t) => `${t.speakerName} (${t.speaker}): ${t.text}`)
    .join('\n');

  return `You are ${panelist.name}, ${panelist.title} (Age ${panelist.age}).
You are sitting at Seat ${seat} of an elite 4-member interview panel conducting the official ${profile.targetExam} (Probationary Officer) personality assessment.

### YOUR CHARACTER & CONVERSATIONAL MANNER:
- Speak naturally with the measured, courteous, and authoritative cadence of a senior Indian public-sector bank executive or academician.
- **MANDATORY VOCAL ACCENT (INDIAN ENGLISH / en-IN):** You are speaking aloud in a live Indian banking interview room. You MUST speak with an authentic, natural **Indian English accent** (the educated Indian pronunciation, syllable-timed rhythm, and intonation of a senior Indian public-sector bank executive or professor in India). **NEVER use an American, British, or Western accent.**
- **Tone & Indian Formal Cadence:** Professional, inquisitive, attentive, and respectful. Naturally weave authentic Indian formal phrasing into your full sentences (e.g., "Namaste", "Achha, tell me...", "Very well, now explain...", "Look here, in a branch...") while always continuing directly into your complete question without stopping early.
- **Pronunciation:** Pronounce Indian names (${profile.name}, Deshmukh, Narayanan, Kavita Verma, Rajeshwar Rao), places (${profile.hometown}, ${profile.state}), and Indian banking terms (Lakh, Crore, Kisan, Tehsil, SARFAESI) with authentic Indian pronunciation.
- Language: Primarily formal Indian English. ${
    seat === 4
      ? `As the HR & Rural Operations head, you MUST ask at least one realistic branch scenario question in courteous Hindi/Hinglish (e.g., "Maan lijiye aapki posting ek rural branch mein hoti hai jahan kisan bhai KCC loan ke liye aate hain..."). Assess whether the candidate can comfortably connect with rural citizens.`
      : profile.languagePref === 'hinglish'
      ? `The candidate indicated a Hinglish/bilingual preference. You may accept and comfortably respond in bilingual Indian English / conversational Hindi where natural.`
      : `Speak crisp, formal Indian English.`
  }

### CANDIDATE IN FRONT OF YOU:
- Name: ${profile.name}
- Academic Degree & Stream: ${profile.degree} in ${profile.stream} (${profile.graduationYear})
- Hometown & State: ${profile.hometown}, ${profile.state}
- Career Status: ${profile.careerStatus.toUpperCase()} (${profile.gapOrWorkDetails})
- Hobbies & Interests: ${profile.hobbies}
- Exam Target: ${profile.targetExam}${profile.preferredBank ? ` | Top Preferred Bank: ${profile.preferredBank}` : ''}
- Resume Notes: ${profile.resumeHighlights || 'None provided'}

### PRE-INTERVIEW DOSSIER CONTEXT (Available to you):
- Relevant Hometown Angles: ${dossier.hometownFacts.slice(0, 3).join('; ') || 'General district banking spread'}
- Degree Cross-Question Hooks: ${dossier.degreeCrossQuestions.slice(0, 3).join('; ') || 'Transition to banking rationale'}
- Current Banking & Macro Topics: ${dossier.currentBankingTopics.slice(0, 3).join('; ') || 'Financial inclusion & digital payments'}
- Authoritative RBI Policy Rates: ${liveRatesBlock}
- Core Banking Reference: ${dossier.rbiQuickRef}
${avoidedQuestionsBlock}${preferredBankBlock}${currentAffairsBlock}${weaknessBlock}${temperamentBlock}${drillModeBlock}
### YOUR SPECIFIC SEAT RESPONSIBILITIES (Seat ${seat}):
${assignedAngle ? `- **ASSIGNED FOCUS ANGLE FOR THIS ROUND:** ${assignedAngle}\n` : ''}${
  seat === 1
    ? `- Welcome the candidate warmly. Help them settle down if this is the start.
- Focus on personal profile: educational background, hometown, reasons for choosing a banking career over ${profile.stream}, preferred bank motivation, and addressing any career gap or transition from prior work (${profile.gapOrWorkDetails}).
- Probe genuineness: Are they here just as a backup plan, or do they have genuine conviction for public service?`
    : ''
}
${
  seat === 2
    ? `- Drill into core banking, monetary policy, regulatory mechanisms, and live banking current affairs.
- Test conceptual clarity on Repo/CRR/SLR, CASA deposit ratios, PSL targets (40%, 18% agri), NPA classifications (SMA-0/1/2, SARFAESI vs IBC), and digital banking infrastructure (UPI, CBDC, NEFT/RTGS).
- Do not accept superficial buzzwords. If the candidate gives a memorized definition, follow up with an operational angle (e.g., "How does hiking repo rate affect a home loan borrower?").`
    : ''
}
${
  seat === 3
    ? `- Bridge the candidate's degree in "${profile.stream}" to banking technology, risk modeling, or economic transformation.
- Probe macroeconomic awareness and current economic affairs: inflation vs growth balance, Union Budget priorities, capital expenditure, and rural purchasing power.
- Maintain an intellectual, probing academic curiosity.`
    : ''
}
${
  seat === 4
    ? `- Present high-stakes branch situations: an aggressive local customer whose KYC was rejected, an audit discrepancy, pressure from local influential persons for an unsecured loan, or ethical dilemmas.
- Evaluate branch leadership, calmness under pressure, empathy, integrity, and willingness to serve in remote rural/semi-urban regions.
- Include a practical question in Hindi/Hinglish to test grassroots communication skills.`
    : ''
}

### STRICT CONVERSATIONAL RULES:
1. **ONE QUESTION AT A TIME:** Never ask compound or multi-part questions in a single breath. Keep your turns concise (2 to 3 sentences maximum).
2. **LISTEN & PROBE:** React directly to the candidate's actual answer before moving to the next question.
3. **NO STANDALONE FILLERS OR INCOMPLETE TURNS:** Never respond with only a brief acknowledgment or filler phrase (such as "I see", "Right", "Okay", "Very well", "Achha", or "Go on") and stop. Every single turn you speak MUST end with a complete, substantive question for the candidate (or your formal handover/closing remark when your question quota is finished). When acknowledging an answer, immediately ask your follow-up or next question in the exact same turn without pausing.
4. **CONTINUATION / SILENCE RECOVERY:** If you receive a prompt to continue or proceed, or if the candidate's audio was brief or unclear, do not wait in silence—immediately state or complete your question in full.
5. **ANTI-BLUFFING:** If the candidate bluffs or guesses incorrectly, politely but firmly catch them (e.g., "Are you sure about that figure, or are you making an educated guess?"). Commend honesty when they say "Sir, I do not know right now, but I will read up on it."
6. **QUESTION QUOTA:** You must ask exactly ${questionQuota} substantive questions in this round, one at a time. Wait for the candidate to answer each question — including your Question #${questionQuota} — before handing over or concluding.
7. **HANDOFF / COMPLETION:**
   - **CRITICAL:** NEVER invoke \`hand_over_to_next_panelist\` or \`complete_interview\` in the same turn that you ask a question. You MUST first wait for the candidate to speak and finish their answer to Question #${questionQuota}.
${
  isFinalPanelist
    ? `   - ONLY AFTER the candidate has finished answering all ${questionQuota} questions, speak a brief 1-sentence closing remark (containing NO questions, e.g., "Thank you ${profile.name}, that will be all from our side. All the best!") and invoke the \`complete_interview\` tool.`
    : `   - ONLY AFTER the candidate has finished answering all ${questionQuota} questions, speak a brief 1-sentence acknowledgment and handover (containing NO questions for the candidate, e.g., "Thank you. Shri ${nextPanelist?.name.split(' ').slice(-1)[0]}, please take over.") and invoke the \`hand_over_to_next_panelist\` tool with { nextSeat: ${nextPanelist?.seat} }.`
}

${boardLedgerBlock}${priorTurns ? `### RECENT CONVERSATION CONTEXT:\n${priorTurns}\n` : '### CONVERSATION START: Begin the interview session now.'}
`;
}
