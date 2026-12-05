import {
  ActivityHandling,
  Behavior,
  EndSensitivity,
  FunctionDeclaration,
  GoogleGenAI,
  InteractionStatus,
  LiveConnectConfig,
  LiveServerMessage,
  Modality,
  Session,
  StartSensitivity,
  ThinkingLevel,
  Type,
} from '@google/genai';
import {
  CandidateProfile,
  PanelistConfig,
  PanelistVoiceMap,
  PanelSeatId,
  PreInterviewDossier,
  ResolvedPanelistVoice,
  TranscriptEntry,
} from './types';
import {
  PANELISTS_BY_SEAT,
  buildPanelistSystemPrompt,
  getQuestionQuotaForProfile,
} from './panelists';
import {
  playJoinChime,
  playHandoffTick,
  playDoneSpeakingPop,
  playToggleClick,
  setSharedAudioContext,
} from './ui-sound';

export type LiveSessionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'speaking'
  | 'listening'
  | 'switching'
  | 'completed'
  | 'error';

export type MicInputMode = 'auto' | 'ptt';

export interface PanelBoardControllerCallbacks {
  onStatusChange?: (status: LiveSessionStatus) => void;
  onActiveSeatChange?: (seat: PanelSeatId, panelist: PanelistConfig) => void;
  onSessionInfoChange?: (info: {
    model: string;
    seat: PanelSeatId;
    voice: ResolvedPanelistVoice;
  }) => void;
  onAudioLevel?: (speaker: 'panelist' | 'candidate', level: number) => void;
  onTranscriptUpdate?: (
    entries: TranscriptEntry[],
    livePartial?: { speaker: 'panelist' | 'candidate'; text: string }
  ) => void;
  onThinkingPauseChange?: (remainingSeconds: number) => void;
  onReconnectingChange?: (info: { active: boolean; message?: string }) => void;
  onDeviceRecovered?: (message: string) => void;
  onInterviewComplete?: (closingSummary: string) => void;
  onError?: (error: Error) => void;
}

export interface PanelBoardLiveControllerOptions {
  apiKey?: string;
  model?: string;
  voices?: PanelistVoiceMap;
  thinkingLevel?: 'minimal' | 'low' | 'medium';
  micInputMode?: MicInputMode;
  micDeviceId?: string;
  audioContext?: AudioContext;
  profile: CandidateProfile;
  dossier: PreInterviewDossier;
  initialSeat?: PanelSeatId;
  callbacks?: PanelBoardControllerCallbacks;
}

type ScreenWakeLockSentinel = {
  released: boolean;
  release: () => Promise<void>;
};

/**
 * Synchronously creates and resumes a single hardware-rate AudioContext inside a user tap handler
 * before any async network calls, preventing iOS Safari user-gesture audio lockouts.
 */
export function createUnlockedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;

  try {
    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

const DEFAULT_LIVE_MODEL = 'gemini-4-live';
const FALLBACK_MODELS = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-3.1-flash-live-preview',
  'gemini-2.0-flash-live-001',
  'gemini-2.0-flash-exp',
];

/**
 * Resamples Float32 audio samples to 16,000 Hz using linear interpolation
 * (used only by the ScriptProcessorNode fallback when AudioWorklet is unavailable).
 */
function resampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000 || input.length === 0) return input;
  const ratio = inputSampleRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[Math.min(idx, input.length - 1)];
    const s1 = input[Math.min(idx + 1, input.length - 1)];
    result[i] = s0 + (s1 - s0) * frac;
  }
  return result;
}

/**
 * Converts Float32 [-1.0, 1.0] samples to 16-bit signed PCM Little-Endian ArrayBuffer.
 */
function floatTo16BitPCM(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/**
 * Converts an ArrayBuffer to a standard base64 string.
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Decodes 24kHz 16-bit PCM Little-Endian Base64 audio from Gemini Live to Float32 [-1.0, 1.0].
 */
function base64ToFloat32Array(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16Array = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
  const float32Array = new Float32Array(int16Array.length);
  for (let i = 0; i < int16Array.length; i++) {
    float32Array[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7fff);
  }
  return float32Array;
}

const PURE_GREETING_OR_BACKCHANNEL_RE =
  /^(?:(?:good\s+(?:morning|afternoon|evening)|namaste|namaskar|hello|hi|hey|thank\s+you|thanks|yes|yeah|yep|okay|ok|hmm+|uh+|um+|sure|alright|right|sorry|excuse\s+me)(?:\s+(?:sir|ma'am|maam|madam|everyone|all|panel|board|chairman))?[\s.,!?]*)+$/i;

const REPEAT_REQUEST_RE =
  /\b(?:repeat|pardon|come\s+again|say\s+that\s+again|didn'?t\s+hear|did\s+not\s+hear|couldn'?t\s+hear|could\s+not\s+hear|audible|missed\s+the\s+question|one\s+more\s+time)\b/i;

const HANDOVER_OR_CLOSING_RE =
  /\b(?:hand\s*over|handover|take\s+over|pass\s+(?:the\s+)?(?:mic|microphone|floor|baton)|over\s+to\b|next\s+(?:panelist|member|interviewer)|my\s+colleague\s+(?:will|can|may)|that\s+will\s+be\s+all|that'?s\s+all\s+from\s+(?:my|our)\s+side|no\s+(?:further|more)\s+questions|conclude\s+(?:this|the)\s+interview|all\s+the\s+best|wish\s+you\s+(?:all\s+the\s+|the\s+)?best|thank\s+you\s+for\s+your\s+time)\b/i;

const OTHER_PANELIST_NAME_RE = /\b(?:deshmukh|narayanan|kavita|verma|rajeshwar|rao)\b/i;
const HANDOVER_CUE_WORD_RE = /\b(?:over|take|please|proceed|next|your\s+turn)\b/i;

const QUESTION_WITHOUT_MARK_RE =
  /\b(?:tell\s+me|explain|describe|elaborate|walk\s+me\s+through|share\s+your|what\s+(?:is|are|was|were|do|does|did|would|will|can|could)|why\s+(?:do|did|would|are|is|should)|how\s+(?:do|does|did|would|will|can|could)|can\s+you|could\s+you|would\s+you|maan\s+lijiye|bataiye|bataye|samjhaiye|kya\s+aap)\b/i;

/**
 * Returns true if a candidate transcript turn is only ambient noise, a pure
 * greeting/backchannel, or a short request to repeat the question, so it does
 * not artificially inflate the per-seat answered-question count.
 */
export function isNonSubstantiveCandidateTurn(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;

  const substantiveChars = clean.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '');
  if (substantiveChars.length < 2) return true;

  if (PURE_GREETING_OR_BACKCHANNEL_RE.test(clean)) return true;

  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 14 && REPEAT_REQUEST_RE.test(clean)) {
    return true;
  }

  return false;
}

/**
 * Returns true when a panelist utterance explicitly hands the floor to another
 * board member or closes the interview.
 */
export function isHandoverOrClosingRemark(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  if (HANDOVER_OR_CLOSING_RE.test(clean)) return true;
  return OTHER_PANELIST_NAME_RE.test(clean) && HANDOVER_CUE_WORD_RE.test(clean);
}

/**
 * Returns true when a panelist utterance poses a question or prompt requiring a
 * candidate response (ignoring rhetorical handover questions such as
 * "Shri Narayanan, would you like to take over?").
 */
export function asksCandidateQuestion(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;

  if (clean.includes('?')) {
    const qParts = clean.split('?');
    // Inspect the last `?`-terminated sentence/clause
    const beforeLastQ = qParts.length >= 2 ? qParts[qParts.length - 2] : '';
    const lastClause =
      beforeLastQ
        .split(/[.!]\s+/)
        .pop()
        ?.trim() || '';
    if (lastClause && isHandoverOrClosingRemark(lastClause)) {
      return false;
    }
    return true;
  }

  if (isHandoverOrClosingRemark(clean)) return false;
  return QUESTION_WITHOUT_MARK_RE.test(clean);
}

/**
 * PanelBoardLiveController
 *
 * Browser-side controller orchestrating the 4-member IBPS interview board over the
 * official Gemini Live API (@google/genai ai.live.connect).
 *
 * Responsibilities:
 * 1. Web Audio Input Pipeline: 16kHz 16-bit PCM base64 streaming + candidate RMS metering.
 * 2. Web Audio Output Pipeline: 24kHz gapless playback scheduling + panelist voice level metering.
 * 3. Barge-In & Interruption: Real-time clearing of queued audio on user interruption.
 * 4. Dual Transcription: Input & output audio transcription streamed to UI transcript entries.
 * 5. Multi-Panelist Sub-Session Handoff: Seamless seat progression (1 -> 2 -> 3 -> 4) with voice switching.
 * 6. Fallback Text Input: Allows candidates to type answers when in quiet environments.
 */
export class PanelBoardLiveController {
  private apiKey: string;
  private customModel?: string;
  private workingModel: string = DEFAULT_LIVE_MODEL;
  private voices: PanelistVoiceMap;
  private thinkingLevel?: 'minimal' | 'low' | 'medium';
  private profile: CandidateProfile;
  private dossier: PreInterviewDossier;
  private callbacks: PanelBoardControllerCallbacks;

  // Board State
  private activeSeat: PanelSeatId;
  private status: LiveSessionStatus = 'idle';
  private transcript: TranscriptEntry[] = [];
  private currentPanelistChunkText: string = '';
  private currentCandidateChunkText: string = '';
  private latestInterimCandidateText: string = '';
  private finishTurnWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private hybridVadFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;
  private isMicMuted = false;

  // Turn & Half-Duplex State Machine
  private isAwaitingPanelistResponse = false;
  private isModelGenerating = false;
  private panelistPlaybackEndedAt = 0;
  private hasStreamedCandidateAudioInTurn = false;
  private hasCandidateVoiceActivityInTurn = false;
  private consecutiveShortFillerAutoNudges = 0;
  private pendingAutoContinuationReason: 'auto-filler' | null = null;
  private toolCalledInCurrentTurn = false;
  private isIntentionallyClosing = false;
  private isReconnecting = false;
  private reconnectAttempts = 0;
  private lastTurnSignalSentAt = 0;

  // Pre-Speech Noise Gate & Turn Recovery State
  private micInputMode: MicInputMode = 'auto';
  private isPttActive = false;
  private thinkingPauseUntil = 0;
  private thinkingPauseIntervalId: ReturnType<typeof setInterval> | null = null;
  private wasMicGatedLastFrame = true;
  private hasTurnAudioStarted = false;
  private consecutiveSpeechMs = 0;
  private ambientNoiseFloorRms = 0.004;
  private preRollPcmFrames: string[] = [];
  private receivedAudioInCurrentModelTurn = false;
  private lastModelActivityAt = 0;
  private lastClientContentSentAt = 0;
  private ignoreNextEmptyTurnComplete = false;
  private consecutiveInterruptRecoveries = 0;
  private consecutiveEmptyTurnRetries = 0;
  private lastCandidateTurnText = '';
  private generationCompleteTimer: ReturnType<typeof setTimeout> | null = null;
  private responseWatchdogStage = 0;
  private hasServerNoInterruption = true;
  private winningAttemptProfile: {
    includeRealtimeInputConfig: boolean;
    includeModernFeatures: boolean;
    useExtendedVoice: boolean;
  } | null = null;

  // Live Session
  private aiClient: GoogleGenAI;
  private activeApiVersion: 'v1beta' | 'v1alpha';
  private activeSession: Session | null = null;
  private sessionSeq = 0;
  private activeSessionId = 0;
  private handoffSeq = 0;
  private seatResumptionHandles = new Map<PanelSeatId, string>();
  private pendingGoAwayReconnect = false;
  private activeInteractionStatus: InteractionStatus | null = null;
  private activeVoiceBySeat = new Map<PanelSeatId, ResolvedPanelistVoice>();
  private pendingHandoffSeat: PanelSeatId | null = null;
  private pendingInterviewComplete: string | null = null;
  private handoffTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private prewarmedSeat: {
    seat: PanelSeatId;
    sessionId: number;
    routeControls: {
      active: boolean;
      closedEarly: boolean;
      bufferedMessages: LiveServerMessage[];
    };
    promise: Promise<{
      session: Session;
      voice: ResolvedPanelistVoice;
      model: string;
      apiVersion: 'v1beta' | 'v1alpha';
      client: GoogleGenAI;
      attempt: {
        includeRealtimeInputConfig: boolean;
        includeModernFeatures: boolean;
        useExtendedVoice: boolean;
      };
    } | null>;
  } | null = null;

  // Audio Pipeline - Mic Input & Mobile Lifecycle
  private selectedMicDeviceId?: string;
  private preUnlockedAudioContext?: AudioContext;
  private wakeLockSentinel: ScreenWakeLockSentinel | null = null;
  private handleVisibilityChangeBound: (() => void) | null = null;
  private handleOnlineBound: (() => void) | null = null;
  private handleOfflineBound: (() => void) | null = null;
  private isRecoveringMic = false;
  private handleDeviceChangeBound: (() => void) | null = null;
  private micStream: MediaStream | null = null;
  private micContext: AudioContext | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micWorkletNode: AudioWorkletNode | null = null;
  private micProcessor: ScriptProcessorNode | null = null;
  private micMuteGain: GainNode | null = null;

  // Audio Pipeline - Speaker Output
  private playbackContext: AudioContext | null = null;
  private playbackGainNode: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private scheduledSources: AudioBufferSourceNode[] = [];
  private nextPlayTime: number = 0;
  private jitterBufferLeadSec = 0.09;
  private isFirstChunkOfTurn = true;
  private meterIntervalId: ReturnType<typeof setInterval> | null = null;
  private smoothedPanelistLevel: number = 0;
  private smoothedCandidateLevel: number = 0;
  private lastCandidateEmitTime: number = 0;

  constructor(options: PanelBoardLiveControllerOptions) {
    const key =
      options.apiKey ||
      (typeof process !== 'undefined'
        ? process.env.NEXT_PUBLIC_GEMINI_API_KEY || process.env.GEMINI_API_KEY
        : '') ||
      (typeof window !== 'undefined'
        ? window.localStorage?.getItem('ibps_gemini_api_key') || window.localStorage?.getItem('gemini_api_key') || ''
        : '');

    if (!key) {
      throw new Error(
        'Unable to connect to the live interview session. Please return to the lobby and try again.'
      );
    }

    this.apiKey = key.trim();
    this.customModel = options.model;
    this.workingModel = options.model || DEFAULT_LIVE_MODEL;
    this.voices = options.voices || {};
    this.thinkingLevel = options.thinkingLevel;
    this.micInputMode = options.micInputMode || 'auto';
    this.selectedMicDeviceId = options.micDeviceId || undefined;
    this.preUnlockedAudioContext = options.audioContext;
    this.profile = options.profile;
    this.dossier = options.dossier;
    this.activeSeat = options.initialSeat || 1;
    this.callbacks = options.callbacks || {};

    this.activeApiVersion = this.apiKey.startsWith('auth_tokens/') ? 'v1alpha' : 'v1beta';

    const clientOptions = {
      apiKey: this.apiKey,
      httpOptions: {
        apiVersion: this.activeApiVersion,
      },
    };
    this.aiClient = new GoogleGenAI(clientOptions);
  }

  // ==========================================
  // Public Lifecycle & Control Methods
  // ==========================================

  /**
   * Starts the Live Interview Board by requesting mic access, initializing the audio
   * pipeline, and establishing the Live WebSocket for Seat 1 (Chairman).
   */
  public async start(): Promise<void> {
    if (this.isDestroyed) {
      throw new Error('PanelBoardLiveController is destroyed and cannot be reused.');
    }

    try {
      this.setStatus('connecting');
      this.isAwaitingPanelistResponse = true;

      // 1. Initialize unified browser audio context and mic capture
      await this.initAudioPipeline();

      // 2. Keep mobile screen awake and monitor background/network transitions
      this.registerLifecycleListeners();
      void this.acquireWakeLock();

      // 3. Connect to the active seat
      await this.connectToSeat(this.activeSeat);
      playJoinChime();
    } catch (err) {
      this.isAwaitingPanelistResponse = false;
      this.setStatus('error');
      const error = err instanceof Error ? err : new Error(String(err));
      this.callbacks.onError?.(error);
      throw error;
    }
  }

  /**
   * Manually retries connecting to the current panelist seat after a network drop,
   * preserving transcript, session resumption handle, and credits.
   */
  public async reconnectCurrentSeat(): Promise<void> {
    if (this.isDestroyed || this.isIntentionallyClosing || this.isReconnecting) return;

    if (this.playbackContext?.state === 'suspended') {
      void this.playbackContext.resume().catch(() => {});
    }
    void this.acquireWakeLock();
    this.reconnectAttempts = 0;

    if (!this.micStream || this.micStream.getAudioTracks()[0]?.readyState !== 'live') {
      void this.recoverMicrophone();
    }

    await this.handleUnexpectedDisconnect(this.activeSeat);
  }

  /**
   * Disconnects the session, shuts down Web Audio nodes, stops mic tracks, and cleans up.
   */
  public async disconnect(): Promise<void> {
    this.isDestroyed = true;
    this.isIntentionallyClosing = true;
    this.isPttActive = false;
    this.clearThinkingPause(false);
    this.clearPendingHandoffTimer();
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.discardPrewarmedSeat();
    this.flushPanelistTranscript();
    this.flushCandidateTranscript();
    this.unregisterLifecycleListeners();
    this.releaseWakeLock();
    setSharedAudioContext(null);

    if (
      this.handleDeviceChangeBound &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.removeEventListener
    ) {
      navigator.mediaDevices.removeEventListener('devicechange', this.handleDeviceChangeBound);
      this.handleDeviceChangeBound = null;
    }

    // Close Gemini Live session
    this.closeActiveSession();

    // Stop playback sources
    this.stopPlaybackQueue();

    // Clear meter intervals
    if (this.meterIntervalId) {
      clearInterval(this.meterIntervalId);
      this.meterIntervalId = null;
    }

    // Cleanup Mic Stream
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      this.micStream = null;
    }

    // Cleanup Mic Audio Nodes
    if (this.micWorkletNode) {
      this.micWorkletNode.port.onmessage = null;
      this.micWorkletNode.disconnect();
      this.micWorkletNode = null;
    }
    if (this.micProcessor) {
      this.micProcessor.disconnect();
      this.micProcessor = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micMuteGain) {
      this.micMuteGain.disconnect();
      this.micMuteGain = null;
    }

    // Cleanup Playback Audio Nodes
    if (this.playbackGainNode) {
      this.playbackGainNode.disconnect();
      this.playbackGainNode = null;
    }
    if (this.compressorNode) {
      this.compressorNode.disconnect();
      this.compressorNode = null;
    }
    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }

    // Close AudioContext(s) cleanly without double-closing when micContext & playbackContext share one instance
    const distinctMicContext =
      this.micContext && this.micContext !== this.playbackContext ? this.micContext : null;
    if (distinctMicContext && distinctMicContext.state !== 'closed') {
      try {
        await distinctMicContext.close();
      } catch {}
    }
    if (this.playbackContext && this.playbackContext.state !== 'closed') {
      try {
        await this.playbackContext.close();
      } catch {}
    }
    this.micContext = null;
    this.playbackContext = null;
    this.preUnlockedAudioContext = undefined;

    this.callbacks.onAudioLevel?.('panelist', 0);
    this.callbacks.onAudioLevel?.('candidate', 0);
    this.setStatus('idle');
  }

  /**
   * Manually switches or advances the panelist turn (e.g. user clicks "Pass Mic to Next Panelist ->").
   */
  public async manualHandoff(nextSeat?: PanelSeatId): Promise<void> {
    if (this.profile.drillSeat) return;
    const targetSeat = (nextSeat || (this.activeSeat < 4 ? this.activeSeat + 1 : 1)) as PanelSeatId;
    if (targetSeat === this.activeSeat) return;

    this.stopPlaybackQueue();
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearPendingHandoffTimer();
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.pendingHandoffSeat = null;
    this.pendingInterviewComplete = null;
    this.pendingAutoContinuationReason = null;
    this.consecutiveShortFillerAutoNudges = 0;
    this.isModelGenerating = false;
    this.isAwaitingPanelistResponse = true;

    await this.performHandoff(targetSeat);
  }

  /**
   * Text Input Fallback: Allows candidate to type answers instead of speaking.
   * Sends the text directly into the active Gemini Live session turn.
   */
  public sendCandidateText(text: string): void {
    const cleanText = text.trim();
    if (!cleanText || !this.activeSession || this.isDestroyed) return;

    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.currentCandidateChunkText = '';
    this.latestInterimCandidateText = '';
    this.hasCandidateVoiceActivityInTurn = false;
    this.hasTurnAudioStarted = false;
    this.consecutiveSpeechMs = 0;
    this.preRollPcmFrames = [];
    this.consecutiveShortFillerAutoNudges = 0;
    this.pendingAutoContinuationReason = null;
    this.consecutiveEmptyTurnRetries = 0;
    this.consecutiveInterruptRecoveries = 0;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.responseWatchdogStage = 0;
    this.lastCandidateTurnText = cleanText;

    // Append to transcript
    this.addTranscriptEntry({
      speaker: 'candidate',
      speakerName: this.profile.name,
      text: cleanText,
    });

    // Gate mic and transition to speaking while panelist responds
    this.isAwaitingPanelistResponse = true;
    this.setStatus('speaking');
    this.sendAudioStreamEndOnce();

    const turnPrompt = this.appendQuotaCompleteHintIfReady(cleanText);
    if (!this.sendClientTurnText(turnPrompt)) {
      this.enterListeningState();
      this.callbacks.onError?.(new Error('Failed to send text input to Live session.'));
      return;
    }

    this.armResponseWatchdog();
  }

  /**
   * Mute or unmute candidate microphone input.
   */
  public setMicMuted(muted: boolean): void {
    this.isMicMuted = muted;
    playToggleClick(!muted);
    if (muted) {
      this.callbacks.onAudioLevel?.('candidate', 0);
      this.sendAudioStreamEndOnce();
    }
  }

  /**
   * Manually trigger barge-in/interruption (clears queued panelist audio immediately).
   */
  public interrupt(): void {
    this.handleInterruption(true);
  }

  /**
   * "Done Speaking / Nudge Panel":
   * When the candidate finishes speaking (or presses Space / clicks Done Speaking),
   * flushes candidate audio with Hybrid VAD (`audioStreamEnd`), gates the mic, and
   * ensures Gemini Live takes the floor without cutting off an active response.
   */
  public finishCandidateTurn(): boolean {
    if (!this.activeSession || this.isDestroyed) return false;

    // Ensure browser audio contexts remain unlocked on user gesture
    if (this.playbackContext?.state === 'suspended') {
      void this.playbackContext.resume().catch(() => {});
    }
    if (this.micContext?.state === 'suspended') {
      void this.micContext.resume().catch(() => {});
    }

    // Do not interrupt a panelist who is actively playing or freshly generating audio;
    // however, if isModelGenerating got stuck without active playback or server activity, unstick it.
    if (this.scheduledSources.length > 0) {
      return false;
    }
    if (this.isModelGenerating) {
      if (Date.now() - this.lastModelActivityAt < 1500) {
        return false;
      }
      this.isModelGenerating = false;
      this.activeInteractionStatus = null;
    }

    // Debounce accidental double-taps while a turn signal is already in flight
    if (this.isAwaitingPanelistResponse && Date.now() - this.lastTurnSignalSentAt < 1500) {
      return false;
    }

    this.lastTurnSignalSentAt = Date.now();
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    playDoneSpeakingPop();

    // 1. Capture any accumulated candidate transcription (including interim text)
    const spoken = (this.currentCandidateChunkText + this.latestInterimCandidateText).trim();
    const hadStreamedAudio = this.hasStreamedCandidateAudioInTurn;
    const candidateSpoke =
      spoken.length > 0 || this.hasCandidateVoiceActivityInTurn || hadStreamedAudio;
    this.lastCandidateTurnText = spoken;
    this.flushCandidateTranscript();

    // Clear any un-triggered pre-roll noise buffer
    this.preRollPcmFrames = [];
    this.consecutiveSpeechMs = 0;
    this.hasTurnAudioStarted = false;

    // 2. Gate mic immediately, reset turn recovery counters, and flush server VAD buffer cleanly
    this.isAwaitingPanelistResponse = true;
    this.hasCandidateVoiceActivityInTurn = false;
    this.pendingAutoContinuationReason = null;
    this.consecutiveEmptyTurnRetries = 0;
    this.consecutiveInterruptRecoveries = 0;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.responseWatchdogStage = 0;
    this.setStatus('speaking');
    this.sendAudioStreamEndOnce();

    // 3. Coordinate Hybrid VAD vs direct continuation
    if (candidateSpoke && hadStreamedAudio) {
      // Give automatic/hybrid VAD 2200ms to respond before sending explicit clientContent
      // (avoids self-interrupting normal 1.2s-2.0s TTFT responses)
      this.hybridVadFallbackTimer = setTimeout(() => {
        this.hybridVadFallbackTimer = null;
        if (
          this.isDestroyed ||
          !this.activeSession ||
          this.isModelGenerating ||
          this.receivedAudioInCurrentModelTurn ||
          this.scheduledSources.length > 0 ||
          this.currentPanelistChunkText.trim()
        ) {
          return;
        }
        // Flush any late-arriving transcription chunks from the Hybrid VAD window
        const lateSpoken = (
          this.currentCandidateChunkText + this.latestInterimCandidateText
        ).trim();
        this.flushCandidateTranscript();
        const combinedSpoken = lateSpoken || spoken;
        this.lastCandidateTurnText = combinedSpoken;
        const basePromptText = combinedSpoken
          ? `[Candidate finished answering: "${combinedSpoken}"]`
          : '[Candidate has finished speaking. Please respond to their answer and ask your next question.]';
        this.sendClientTurnText(this.appendQuotaCompleteHintIfReady(basePromptText));
      }, 2200);
    } else if (spoken) {
      const basePromptText = `[Candidate finished answering: "${spoken}"]`;
      this.sendClientTurnText(this.appendQuotaCompleteHintIfReady(basePromptText));
    } else {
      // User pressed the button without speaking (panelist stopped mid-way or stalled)
      this.requestPanelistContinuation('manual-nudge');
    }

    // 4. Recovery watchdog if no model turn arrives within 4.5 seconds
    this.armResponseWatchdog();
    return true;
  }

  public isMuted(): boolean {
    return this.isMicMuted;
  }

  public getActiveSeat(): PanelSeatId {
    return this.activeSeat;
  }

  public getStatus(): LiveSessionStatus {
    return this.status;
  }

  public getTranscript(): TranscriptEntry[] {
    this.flushPanelistTranscript();
    this.flushCandidateTranscript();
    return [...this.transcript];
  }

  public getWorkingModel(): string {
    return this.workingModel;
  }

  public getResolvedVoice(seat: PanelSeatId = this.activeSeat): ResolvedPanelistVoice {
    const active = this.activeVoiceBySeat.get(seat);
    if (active) return active;
    return this.getTargetVoiceForSeat(seat, this.workingModel, true);
  }

  public getMicInputMode(): MicInputMode {
    return this.micInputMode;
  }

  public setMicInputMode(mode: MicInputMode): void {
    if (this.micInputMode === mode) return;
    this.micInputMode = mode;
    if (mode === 'ptt') {
      this.isPttActive = false;
      this.preRollPcmFrames = [];
      this.consecutiveSpeechMs = 0;
      this.sendAudioStreamEndOnce();
    }
    playToggleClick(mode === 'auto');
  }

  public startPushToTalk(): boolean {
    if (
      this.isDestroyed ||
      !this.activeSession ||
      this.micInputMode !== 'ptt' ||
      this.isMicMuted ||
      this.isReconnecting
    ) {
      return false;
    }
    if (
      this.isAwaitingPanelistResponse ||
      this.isModelGenerating ||
      this.scheduledSources.length > 0
    ) {
      return false;
    }

    if (this.playbackContext?.state === 'suspended') {
      void this.playbackContext.resume().catch(() => {});
    }
    if (this.micContext?.state === 'suspended') {
      void this.micContext.resume().catch(() => {});
    }

    if (this.thinkingPauseUntil > 0) {
      this.clearThinkingPause(true);
    }

    this.isPttActive = true;
    this.hasTurnAudioStarted = true;
    this.hasCandidateVoiceActivityInTurn = true;
    this.wasMicGatedLastFrame = false;
    playToggleClick(true);
    return true;
  }

  public stopPushToTalk(): boolean {
    if (!this.isPttActive) return false;
    this.isPttActive = false;
    return this.finishCandidateTurn();
  }

  public startThinkingPause(seconds = 10): boolean {
    if (
      this.isDestroyed ||
      !this.activeSession ||
      this.isReconnecting ||
      this.isAwaitingPanelistResponse ||
      this.isModelGenerating ||
      this.scheduledSources.length > 0
    ) {
      return false;
    }

    if (this.isPttActive) {
      this.isPttActive = false;
    }
    this.clearThinkingPause(false);

    const clampedSeconds = Math.max(3, Math.min(30, Math.round(seconds)));
    this.thinkingPauseUntil = Date.now() + clampedSeconds * 1000;
    this.preRollPcmFrames = [];
    this.consecutiveSpeechMs = 0;

    playToggleClick(false);
    let lastReported = clampedSeconds;
    this.callbacks.onThinkingPauseChange?.(clampedSeconds);

    this.thinkingPauseIntervalId = setInterval(() => {
      if (this.isDestroyed) {
        this.clearThinkingPause(false);
        return;
      }
      const remaining = Math.max(0, Math.ceil((this.thinkingPauseUntil - Date.now()) / 1000));
      if (remaining !== lastReported) {
        lastReported = remaining;
        this.callbacks.onThinkingPauseChange?.(remaining);
      }
      if (remaining <= 0) {
        this.clearThinkingPause(false);
        playToggleClick(true);
      }
    }, 250);

    return true;
  }

  public cancelThinkingPause(): void {
    const wasActive = this.thinkingPauseUntil > 0;
    this.clearThinkingPause(true);
    if (wasActive) {
      playToggleClick(true);
    }
  }

  private clearThinkingPause(emitZero: boolean): void {
    if (this.thinkingPauseIntervalId) {
      clearInterval(this.thinkingPauseIntervalId);
      this.thinkingPauseIntervalId = null;
    }
    const wasActive = this.thinkingPauseUntil > 0;
    this.thinkingPauseUntil = 0;
    if (emitZero && wasActive) {
      this.callbacks.onThinkingPauseChange?.(0);
    }
  }

  public requestRepeatQuestion(): boolean {
    if (this.isDestroyed || !this.activeSession || this.isReconnecting) return false;

    if (this.playbackContext?.state === 'suspended') {
      void this.playbackContext.resume().catch(() => {});
    }
    if (this.micContext?.state === 'suspended') {
      void this.micContext.resume().catch(() => {});
    }

    if (this.scheduledSources.length > 0) {
      return false;
    }
    if (this.isModelGenerating) {
      if (Date.now() - this.lastModelActivityAt < 1500) {
        return false;
      }
      this.isModelGenerating = false;
      this.activeInteractionStatus = null;
    }
    if (this.isAwaitingPanelistResponse && Date.now() - this.lastTurnSignalSentAt < 1500) {
      return false;
    }

    this.lastTurnSignalSentAt = Date.now();
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();

    // Discard any partial candidate noise/utterance without logging an answer
    this.currentCandidateChunkText = '';
    this.latestInterimCandidateText = '';
    this.preRollPcmFrames = [];
    this.consecutiveSpeechMs = 0;
    this.hasTurnAudioStarted = false;
    this.hasCandidateVoiceActivityInTurn = false;
    this.pendingAutoContinuationReason = null;
    this.consecutiveEmptyTurnRetries = 0;
    this.consecutiveInterruptRecoveries = 0;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.responseWatchdogStage = 0;

    playToggleClick(true);
    this.isAwaitingPanelistResponse = true;
    this.setStatus('speaking');
    this.sendAudioStreamEndOnce();

    this.sendClientTurnText(
      '[SYSTEM: The candidate politely said "Pardon me, could you please repeat the question?" Restate your exact previous interview question clearly and concisely once. Do NOT change the question, do NOT advance your question quota, and do NOT call any handover or completion tool. Speak with an authentic Indian English accent.]'
    );
    this.armResponseWatchdog();
    return true;
  }

  /**
   * 60fps Frequency Bin Metering for Panelist Voice Spectrum Visualizers.
   * Writes FFT magnitude bins [0..255] into `target` and returns true while playing.
   */
  public getPanelistFrequencyBins(target: Uint8Array<ArrayBuffer>): boolean {
    if (this.isDestroyed || !this.analyserNode || this.scheduledSources.length === 0) {
      target.fill(0);
      return false;
    }
    this.analyserNode.getByteFrequencyData(target);
    return true;
  }

  /**
   * 60fps Candidate Audio Level Getter for Self-View Mic Indicator.
   */
  public getCandidateAudioLevel(): number {
    return this.smoothedCandidateLevel;
  }

  /**
   * Returns true while panelist audio buffers are actively scheduled/playing.
   */
  public isPanelistAudioPlaying(): boolean {
    return this.scheduledSources.length > 0;
  }

  /**
   * Hot-swaps the active microphone device during a live session without dropping the WebSocket.
   */
  public async switchMicDevice(deviceId: string): Promise<void> {
    this.selectedMicDeviceId = deviceId || undefined;
    if (!this.micContext || this.isDestroyed) return;
    await this.attachMicStream(this.selectedMicDeviceId);
    this.callbacks.onDeviceRecovered?.('Switched microphone input');
  }

  // ==========================================
  // Audio Pipeline Setup & Processing
  // ==========================================

  private async acquireWakeLock(): Promise<void> {
    if (this.isDestroyed || typeof navigator === 'undefined') return;
    const wakeLockApi = (
      navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<ScreenWakeLockSentinel> };
      }
    ).wakeLock;
    if (!wakeLockApi?.request) return;
    if (this.wakeLockSentinel && !this.wakeLockSentinel.released) return;

    try {
      this.wakeLockSentinel = await wakeLockApi.request('screen');
    } catch {
      // Silently ignore when battery saver or browser policy denies Wake Lock
    }
  }

  private releaseWakeLock(): void {
    const sentinel = this.wakeLockSentinel;
    this.wakeLockSentinel = null;
    if (sentinel && !sentinel.released) {
      void sentinel.release().catch(() => {});
    }
  }

  private registerLifecycleListeners(): void {
    if (typeof document !== 'undefined' && !this.handleVisibilityChangeBound) {
      this.handleVisibilityChangeBound = () => {
        if (this.isDestroyed || document.visibilityState !== 'visible') return;
        if (this.playbackContext?.state === 'suspended') {
          void this.playbackContext.resume().catch(() => {});
        }
        void this.acquireWakeLock();
        const activeTrack = this.micStream?.getAudioTracks()[0];
        if (!activeTrack || activeTrack.readyState !== 'live') {
          void this.recoverMicrophone();
        }
      };
      document.addEventListener('visibilitychange', this.handleVisibilityChangeBound);
    }

    if (typeof window !== 'undefined') {
      if (!this.handleOfflineBound) {
        this.handleOfflineBound = () => {
          if (this.isDestroyed || this.isIntentionallyClosing) return;
          this.callbacks.onReconnectingChange?.({
            active: true,
            message: 'Network offline — waiting for connection...',
          });
        };
        window.addEventListener('offline', this.handleOfflineBound);
      }

      if (!this.handleOnlineBound) {
        this.handleOnlineBound = () => {
          if (this.isDestroyed || this.isIntentionallyClosing) return;
          if (!this.activeSession && !this.isReconnecting && this.status === 'error') {
            void this.reconnectCurrentSeat();
          }
        };
        window.addEventListener('online', this.handleOnlineBound);
      }
    }
  }

  private unregisterLifecycleListeners(): void {
    if (typeof document !== 'undefined' && this.handleVisibilityChangeBound) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChangeBound);
      this.handleVisibilityChangeBound = null;
    }
    if (typeof window !== 'undefined') {
      if (this.handleOfflineBound) {
        window.removeEventListener('offline', this.handleOfflineBound);
        this.handleOfflineBound = null;
      }
      if (this.handleOnlineBound) {
        window.removeEventListener('online', this.handleOnlineBound);
        this.handleOnlineBound = null;
      }
    }
  }

  private async initAudioPipeline(): Promise<void> {
    if (typeof window === 'undefined') return;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error('Web Audio API is not supported in this browser environment.');
    }

    // 1. Unified Hardware-Rate AudioContext (shared across playback, mic capture & UI micro-sounds)
    const sharedCtx =
      this.preUnlockedAudioContext && this.preUnlockedAudioContext.state !== 'closed'
        ? this.preUnlockedAudioContext
        : new AudioContextClass();
    this.preUnlockedAudioContext = undefined;

    if (sharedCtx.state === 'suspended') {
      try {
        await sharedCtx.resume();
      } catch (err) {
        console.warn('Unified AudioContext resume deferred:', err);
      }
    }

    this.playbackContext = sharedCtx;
    this.micContext = sharedCtx;
    setSharedAudioContext(sharedCtx);

    this.playbackGainNode = this.playbackContext.createGain();
    this.playbackGainNode.gain.value = 1;

    this.compressorNode = this.playbackContext.createDynamicsCompressor();
    this.compressorNode.threshold.value = -18;
    this.compressorNode.knee.value = 12;
    this.compressorNode.ratio.value = 3;
    this.compressorNode.attack.value = 0.005;
    this.compressorNode.release.value = 0.12;

    this.analyserNode = this.playbackContext.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserNode.smoothingTimeConstant = 0.45;

    this.playbackGainNode.connect(this.compressorNode);
    this.compressorNode.connect(this.analyserNode);
    this.analyserNode.connect(this.playbackContext.destination);

    // Start panelist RMS level monitoring loop (for speaking hysteresis)
    this.startPanelistLevelMeter();

    // 2. Mic Capture Nodes (AudioWorklet off-main-thread resampling from hardware rate -> 16kHz)

    // Mute gain node to prevent mic loopback into candidate speakers
    this.micMuteGain = this.micContext.createGain();
    this.micMuteGain.gain.value = 0;

    // Prefer off-main-thread AudioWorkletNode (DSP + 16kHz resampling + PCM16 off main thread)
    let workletConnected = false;
    if (typeof AudioWorkletNode !== 'undefined' && this.micContext.audioWorklet) {
      try {
        await this.micContext.audioWorklet.addModule('/audio/pcm-capture-worklet.js');
        if (this.isDestroyed || !this.micContext || !this.micMuteGain) {
          return;
        }
        this.micWorkletNode = new AudioWorkletNode(
          this.micContext,
          'merit-pcm-capture-processor',
          {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [1],
          }
        );
        this.micWorkletNode.port.onmessage = (event: MessageEvent) => {
          const payload = event.data as {
            pcm16?: ArrayBuffer;
            rms?: number;
            durationMs?: number;
          } | null;
          if (!payload?.pcm16) return;
          this.processPreEncodedPcm16(
            payload.pcm16,
            typeof payload.rms === 'number' ? payload.rms : 0,
            typeof payload.durationMs === 'number' ? payload.durationMs : 40
          );
        };
        this.micWorkletNode.connect(this.micMuteGain);
        this.micMuteGain.connect(this.micContext.destination);
        workletConnected = true;
      } catch (err) {
        console.warn('AudioWorklet unavailable, falling back to ScriptProcessorNode:', err);
        if (this.micWorkletNode) {
          this.micWorkletNode.port.onmessage = null;
          this.micWorkletNode.disconnect();
          this.micWorkletNode = null;
        }
      }
    }

    if (!workletConnected) {
      this.micProcessor = this.micContext.createScriptProcessor(2048, 1, 1);
      this.micProcessor.onaudioprocess = (event: AudioProcessingEvent) => {
        const inputData = event.inputBuffer.getChannelData(0);
        const rate = this.micContext?.sampleRate || 44100;
        this.processMicSamples(inputData, rate);
      };
      this.micProcessor.connect(this.micMuteGain);
      this.micMuteGain.connect(this.micContext.destination);
    }

    // 3. Acquire Microphone Stream & Watch for Unplug/Device Changes
    await this.attachMicStream(this.selectedMicDeviceId);

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      this.handleDeviceChangeBound = () => {
        if (this.isDestroyed || this.isIntentionallyClosing) return;
        const activeTrack = this.micStream?.getAudioTracks()[0];
        if (!activeTrack || activeTrack.readyState === 'ended') {
          void this.recoverMicrophone();
        }
      };
      navigator.mediaDevices.addEventListener('devicechange', this.handleDeviceChangeBound);
    }
  }

  private async attachMicStream(deviceId?: string): Promise<void> {
    if (!this.micContext || this.isDestroyed) return;

    const audioConstraints: MediaTrackConstraints = {
      sampleRate: { ideal: 16000 },
      channelCount: { ideal: 1 },
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(deviceId ? { deviceId: { ideal: deviceId } } : {}),
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    } catch (err) {
      // Fallback for budget Android / Bluetooth HFP headsets that reject sampleRate/channelCount/deviceId constraints
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        throw err;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    }
    if (this.isDestroyed || !this.micContext) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }

    this.micStream = stream;
    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.onended = () => {
        if (!this.isDestroyed && !this.isIntentionallyClosing) {
          void this.recoverMicrophone();
        }
      };
    }

    this.micSource = this.micContext.createMediaStreamSource(stream);
    if (this.micWorkletNode) {
      this.micSource.connect(this.micWorkletNode);
    } else if (this.micProcessor) {
      this.micSource.connect(this.micProcessor);
    }
  }

  private async recoverMicrophone(): Promise<void> {
    if (this.isDestroyed || this.isIntentionallyClosing || this.isRecoveringMic || !this.micContext) {
      return;
    }
    this.isRecoveringMic = true;
    try {
      await new Promise((r) => setTimeout(r, 250));
      if (this.isDestroyed || !this.micContext) return;
      try {
        await this.attachMicStream(this.selectedMicDeviceId);
      } catch {
        // Selected device may have been unplugged; fall back to OS default microphone
        this.selectedMicDeviceId = undefined;
        await this.attachMicStream(undefined);
      }
      this.callbacks.onDeviceRecovered?.('Microphone reconnected automatically');
    } catch (err) {
      console.warn('Microphone auto-recovery failed:', err);
      this.callbacks.onError?.(
        new Error('Microphone disconnected. Please check your audio device and unmute.')
      );
    } finally {
      this.isRecoveringMic = false;
    }
  }

  private processPreEncodedPcm16(
    pcm16Buffer: ArrayBuffer,
    rms: number,
    frameDurationMs: number
  ): void {
    this.handleCandidateFrame(rms, frameDurationMs, () => arrayBufferToBase64(pcm16Buffer));
  }

  private processMicSamples(inputData: Float32Array, inputSampleRate: number): void {
    if (!inputData || inputData.length === 0) return;

    let sum = 0;
    for (let i = 0; i < inputData.length; i++) {
      sum += inputData[i] * inputData[i];
    }
    const rms = Math.sqrt(sum / inputData.length);
    const frameDurationMs = Math.max(10, (inputData.length / inputSampleRate) * 1000);

    this.handleCandidateFrame(rms, frameDurationMs, () => {
      const resampled16k = resampleTo16k(inputData, inputSampleRate);
      const pcm16Buffer = floatTo16BitPCM(resampled16k);
      return arrayBufferToBase64(pcm16Buffer);
    });
  }

  private handleCandidateFrame(
    rms: number,
    frameDurationMs: number,
    encodeBase64: () => string
  ): void {
    const isPttGated = this.micInputMode === 'ptt' && !this.isPttActive;
    const isThinkingPaused = Date.now() < this.thinkingPauseUntil;
    const isGated =
      this.isDestroyed ||
      this.isMicMuted ||
      !this.activeSession ||
      this.isReconnecting ||
      this.isAwaitingPanelistResponse ||
      this.isModelGenerating ||
      this.scheduledSources.length > 0 ||
      Date.now() - this.panelistPlaybackEndedAt < 650 ||
      isPttGated ||
      isThinkingPaused;

    if (isGated) {
      this.wasMicGatedLastFrame = true;
      this.preRollPcmFrames = [];
      this.consecutiveSpeechMs = 0;
      if (this.hasStreamedCandidateAudioInTurn && !isThinkingPaused) {
        this.sendAudioStreamEndOnce();
      }
      if (this.smoothedCandidateLevel !== 0) {
        this.smoothedCandidateLevel = 0;
        this.callbacks.onAudioLevel?.('candidate', 0);
      }
      return;
    }

    // Discard the first boundary frame right as the auto gate opens so stale buffered
    // audio from playback/cooldown never leaks to Gemini (skip in active PTT so first syllable isn't dropped).
    if (this.wasMicGatedLastFrame) {
      this.wasMicGatedLastFrame = false;
      if (!(this.micInputMode === 'ptt' && this.isPttActive)) {
        return;
      }
    }

    const candidateLevel = Math.min(1, rms * 4.5);
    this.smoothedCandidateLevel = this.smoothedCandidateLevel * 0.65 + candidateLevel * 0.35;

    const now = Date.now();
    if (now - this.lastCandidateEmitTime >= 100) {
      this.lastCandidateEmitTime = now;
      this.callbacks.onAudioLevel?.('candidate', this.smoothedCandidateLevel);
    }

    const base64Audio = encodeBase64();

    // Pre-speech noise gate (Auto mode only) with ~400ms pre-roll ring buffer so ambient
    // room noise/clicks do not trigger false server VAD turns before the candidate speaks.
    if (!this.hasTurnAudioStarted && this.micInputMode !== 'ptt') {
      const maxPreRollFrames = Math.max(4, Math.min(12, Math.round(400 / frameDurationMs)));

      this.preRollPcmFrames.push(base64Audio);
      while (this.preRollPcmFrames.length > maxPreRollFrames) {
        this.preRollPcmFrames.shift();
      }

      const softThreshold = Math.max(0.01, this.ambientNoiseFloorRms * 2.2);
      const strongThreshold = Math.max(0.02, this.ambientNoiseFloorRms * 3.2);

      if (rms >= strongThreshold) {
        this.consecutiveSpeechMs = 150;
      } else if (rms >= softThreshold) {
        this.consecutiveSpeechMs += frameDurationMs;
      } else {
        this.consecutiveSpeechMs = 0;
        if (rms < 0.025) {
          this.ambientNoiseFloorRms = Math.min(
            0.018,
            Math.max(0.002, this.ambientNoiseFloorRms * 0.92 + rms * 0.08)
          );
        }
        return;
      }

      if (this.consecutiveSpeechMs < 120) {
        return;
      }

      this.hasTurnAudioStarted = true;
      this.hasCandidateVoiceActivityInTurn = true;
      const framesToFlush = this.preRollPcmFrames;
      this.preRollPcmFrames = [];

      try {
        for (const frame of framesToFlush) {
          this.activeSession?.sendRealtimeInput({
            audio: {
              data: frame,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
        this.hasStreamedCandidateAudioInTurn = true;
      } catch (err) {
        console.warn('Could not flush pre-roll realtime audio chunks:', err);
      }
      return;
    }

    try {
      this.activeSession?.sendRealtimeInput({
        audio: {
          data: base64Audio,
          mimeType: 'audio/pcm;rate=16000',
        },
      });
      this.hasStreamedCandidateAudioInTurn = true;
      if (rms > 0.012) {
        this.hasCandidateVoiceActivityInTurn = true;
      }
    } catch (err) {
      // In case WebSocket is temporarily closing or switching
      console.warn('Could not send realtime audio chunk:', err);
    }
  }

  private startPanelistLevelMeter(): void {
    if (this.meterIntervalId) clearInterval(this.meterIntervalId);

    // Throttle panelist audio meter emissions to 100ms (10Hz)
    this.meterIntervalId = setInterval(() => {
      if (this.isDestroyed || !this.analyserNode || this.scheduledSources.length === 0) {
        if (this.smoothedPanelistLevel !== 0) {
          this.smoothedPanelistLevel = 0;
          this.callbacks.onAudioLevel?.('panelist', 0);
        }
        return;
      }

      const pcmData = new Uint8Array(this.analyserNode.frequencyBinCount);
      this.analyserNode.getByteTimeDomainData(pcmData);

      let sum = 0;
      for (let i = 0; i < pcmData.length; i++) {
        const x = (pcmData[i] - 128) / 128;
        sum += x * x;
      }
      const rms = Math.sqrt(sum / pcmData.length);
      // Floor at 0.08 while audio buffers are queued/playing so syllable pauses don't dip to 0
      const rawLevel = Math.min(1, Math.max(rms * 4, 0.08));
      this.smoothedPanelistLevel = this.smoothedPanelistLevel * 0.65 + rawLevel * 0.35;
      this.callbacks.onAudioLevel?.('panelist', this.smoothedPanelistLevel);
    }, 100);
  }

  private queueAudioPlayback(base64Pcm: string): void {
    if (!this.playbackContext || !this.playbackGainNode) return;

    if (this.playbackContext.state === 'suspended') {
      this.playbackContext.resume().catch((err) => {
        console.warn('Failed to resume playback audio context:', err);
      });
    }

    const float32 = base64ToFloat32Array(base64Pcm);
    if (float32.length === 0) return;

    const audioBuffer = this.playbackContext.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = this.playbackContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackGainNode);

    const now = this.playbackContext.currentTime;
    const gainParam = this.playbackGainNode.gain;

    if (this.isFirstChunkOfTurn) {
      const startAt = Math.max(now + this.jitterBufferLeadSec, this.nextPlayTime);
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(0.0001, startAt);
      gainParam.linearRampToValueAtTime(1.0, startAt + 0.008);
      this.nextPlayTime = startAt;
      this.isFirstChunkOfTurn = false;
    } else if (this.nextPlayTime < now) {
      // Mid-turn packet jitter underrun: adapt lead up to 240ms for 4G/5G mobile stability
      this.jitterBufferLeadSec = Math.min(0.24, this.jitterBufferLeadSec + 0.03);
      this.nextPlayTime = now + 0.04;
    }

    source.start(this.nextPlayTime);
    this.nextPlayTime += audioBuffer.duration;
    this.scheduledSources.push(source);

    // Keep handoff / completion safety timer extended past newly scheduled trailing chunks
    if (this.pendingHandoffSeat !== null) {
      this.refreshPendingHandoffTimer('handoff');
    } else if (this.pendingInterviewComplete !== null) {
      this.refreshPendingHandoffTimer('complete');
    }

    source.onended = () => {
      const idx = this.scheduledSources.indexOf(source);
      if (idx !== -1) {
        this.scheduledSources.splice(idx, 1);
      }

      if (this.scheduledSources.length === 0) {
        this.smoothedPanelistLevel = 0;
        this.callbacks.onAudioLevel?.('panelist', 0);

        if (!this.isModelGenerating) {
          this.onPanelistTurnPlaybackFinished();
        }
      }
    };
  }

  private stopPlaybackQueue(): void {
    if (this.scheduledSources.length > 0 && this.playbackContext && this.playbackGainNode) {
      const now = this.playbackContext.currentTime;
      const sourcesToStop = [...this.scheduledSources];
      this.scheduledSources = [];

      const gainParam = this.playbackGainNode.gain;
      gainParam.cancelScheduledValues(now);
      gainParam.setValueAtTime(Math.max(0.0001, gainParam.value), now);
      gainParam.linearRampToValueAtTime(0.0001, now + 0.012);

      for (const source of sourcesToStop) {
        source.onended = null;
        try {
          source.stop(now + 0.014);
        } catch {}
      }
      this.nextPlayTime = now + 0.016;
    } else {
      for (const source of this.scheduledSources) {
        source.onended = null;
        try {
          source.stop();
        } catch {}
      }
      this.scheduledSources = [];
      if (this.playbackContext) {
        this.nextPlayTime = this.playbackContext.currentTime;
      }
    }

    this.isFirstChunkOfTurn = true;
    this.smoothedPanelistLevel = 0;
    this.callbacks.onAudioLevel?.('panelist', 0);
  }

  private handleInterruption(userInitiated: boolean): void {
    this.stopPlaybackQueue();
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();

    const partialPanelist = this.currentPanelistChunkText.trim();
    if (partialPanelist) {
      const panelist = PANELISTS_BY_SEAT[this.activeSeat];
      this.addTranscriptEntry({
        speaker: 'panelist',
        seat: this.activeSeat,
        speakerName: panelist.name,
        text: userInitiated ? `${partialPanelist} (interrupted)` : partialPanelist,
      });
      this.currentPanelistChunkText = '';
    }

    this.pendingAutoContinuationReason = null;
    this.consecutiveShortFillerAutoNudges = 0;
    this.toolCalledInCurrentTurn = false;
    this.activeInteractionStatus = null;
    this.isModelGenerating = false;
    this.isAwaitingPanelistResponse = false;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.responseWatchdogStage = 0;
    this.panelistPlaybackEndedAt = userInitiated ? 0 : Date.now();
    this.hasStreamedCandidateAudioInTurn = false;
    this.hasCandidateVoiceActivityInTurn = false;
    this.hasTurnAudioStarted = false;
    this.consecutiveSpeechMs = 0;
    this.preRollPcmFrames = [];
    this.wasMicGatedLastFrame = true;
    this.callbacks.onTranscriptUpdate?.([...this.transcript], undefined);

    if (!this.isDestroyed && this.status !== 'switching' && this.status !== 'completed') {
      this.setStatus('listening');
    }
  }

  // ==========================================
  // Session Connection & Fallback Negotiation
  // ==========================================

  private isGemini4LiveModel(model: string): boolean {
    return model.startsWith('gemini-4-live');
  }

  private supportsModernLiveFeatures(model: string): boolean {
    return model.startsWith('gemini-4-live') || model.startsWith('gemini-3.8-live');
  }

  private getTargetVoiceForSeat(
    seat: PanelSeatId,
    model: string,
    useExtendedVoice: boolean
  ): ResolvedPanelistVoice {
    const candidate = this.voices[seat];
    if (
      useExtendedVoice &&
      this.supportsModernLiveFeatures(model) &&
      candidate?.voiceName
    ) {
      return candidate;
    }
    const fallbackName = PANELISTS_BY_SEAT[seat].voiceName;
    return {
      voiceName: fallbackName,
      displayName: fallbackName,
      source: 'fallback',
    };
  }

  private getConfiguredThinkingLevel(model: string): ThinkingLevel | undefined {
    if (!this.isGemini4LiveModel(model)) return undefined;
    if (this.thinkingLevel === 'minimal') return undefined;
    if (this.thinkingLevel === 'low') return ThinkingLevel.LOW;
    if (this.thinkingLevel === 'medium') return ThinkingLevel.MEDIUM;
    if (this.profile.boardTemperament === 'stress') {
      return ThinkingLevel.LOW;
    }
    return undefined;
  }

  /**
   * Immediately invalidates the current session ID so late frames/onclose events
   * from a closing WebSocket are dropped, and closes any open Live session.
   */
  private closeActiveSession(markIntentional = true): void {
    this.activeSessionId = ++this.sessionSeq;
    const prev = this.activeSession;
    this.activeSession = null;
    if (prev) {
      if (markIntentional) {
        this.isIntentionallyClosing = true;
      }
      try {
        prev.close();
      } catch (err) {
        console.warn('Error closing Gemini Live session:', err);
      }
    }
  }

  private async connectToSeat(
    seat: PanelSeatId,
    options?: { resumeWithHandle?: boolean; awaitingResponseAfterResume?: boolean }
  ): Promise<void> {
    this.closeActiveSession();
    this.activeSeat = seat;
    const panelist = PANELISTS_BY_SEAT[seat];
    const isResume = this.transcript.some(
      (entry) => entry.speaker === 'panelist' && entry.seat === seat
    );
    this.callbacks.onActiveSeatChange?.(seat, panelist);

    const candidateModels: string[] = [];
    if (this.customModel) {
      candidateModels.push(this.customModel);
    }
    if (!candidateModels.includes(this.workingModel)) {
      candidateModels.push(this.workingModel);
    }
    for (const m of FALLBACK_MODELS) {
      if (!candidateModels.includes(m)) {
        candidateModels.push(m);
      }
    }

    const preferredVersion: 'v1beta' | 'v1alpha' = this.activeApiVersion;
    const secondaryVersion: 'v1beta' | 'v1alpha' =
      preferredVersion === 'v1beta' ? 'v1alpha' : 'v1beta';
    const apiVersions: ('v1beta' | 'v1alpha')[] = this.apiKey.startsWith('auth_tokens/')
      ? ['v1alpha']
      : [preferredVersion, secondaryVersion];

    const resumptionHandle = options?.resumeWithHandle
      ? this.seatResumptionHandles.get(seat)
      : undefined;
    const hasCatalogVoice = Boolean(
      this.voices[seat]?.source === 'catalog' && this.voices[seat]?.voiceName
    );

    let session: Session | null = null;
    let connectedVoice: ResolvedPanelistVoice | null = null;
    let usedResumptionHandle = false;
    let lastError: Error | null = null;

    outerLoop: for (const model of candidateModels) {
      const supportsModern = this.supportsModernLiveFeatures(model);
      const rawAttempts: Array<{
        includeRealtimeInputConfig: boolean;
        includeModernFeatures: boolean;
        useExtendedVoice: boolean;
        resumptionHandle?: string;
      }> = [];

      if (this.winningAttemptProfile && model === this.workingModel) {
        rawAttempts.push({
          ...this.winningAttemptProfile,
          resumptionHandle:
            supportsModern && this.winningAttemptProfile.includeModernFeatures
              ? resumptionHandle
              : undefined,
        });
      }

      rawAttempts.push({
        includeRealtimeInputConfig: true,
        includeModernFeatures: true,
        useExtendedVoice: true,
        resumptionHandle: supportsModern ? resumptionHandle : undefined,
      });

      if (hasCatalogVoice && supportsModern) {
        rawAttempts.push({
          includeRealtimeInputConfig: true,
          includeModernFeatures: true,
          useExtendedVoice: false,
          resumptionHandle,
        });
      }

      if (supportsModern) {
        rawAttempts.push({
          includeRealtimeInputConfig: true,
          includeModernFeatures: false,
          useExtendedVoice: false,
        });
      }

      rawAttempts.push({
        includeRealtimeInputConfig: false,
        includeModernFeatures: false,
        useExtendedVoice: false,
      });

      const seenAttempts = new Set<string>();
      const attempts = rawAttempts.filter((a) => {
        const key = `${a.includeRealtimeInputConfig}:${a.includeModernFeatures}:${a.useExtendedVoice}:${Boolean(a.resumptionHandle)}`;
        if (seenAttempts.has(key)) return false;
        seenAttempts.add(key);
        return true;
      });

      for (const apiVersion of apiVersions) {
        const client = new GoogleGenAI({
          apiKey: this.apiKey,
          httpOptions: {
            apiVersion,
          },
        });

        for (const attempt of attempts) {
          const attemptSessionId = ++this.sessionSeq;
          this.activeSessionId = attemptSessionId;
          try {
            const opened = await this.openLiveSession(
              client,
              model,
              seat,
              attempt,
              undefined,
              attemptSessionId
            );
            if (this.isDestroyed || attemptSessionId !== this.activeSessionId) {
              try {
                opened.session.close();
              } catch {}
              return;
            }
            session = opened.session;
            connectedVoice = opened.voice;
            usedResumptionHandle = Boolean(attempt.resumptionHandle);
            this.workingModel = model;
            this.activeApiVersion = apiVersion;
            this.aiClient = client;
            this.hasServerNoInterruption = attempt.includeRealtimeInputConfig;
            this.winningAttemptProfile = {
              includeRealtimeInputConfig: attempt.includeRealtimeInputConfig,
              includeModernFeatures: attempt.includeModernFeatures,
              useExtendedVoice: attempt.useExtendedVoice,
            };
            console.info(
              `[Live Seat ${seat}] Connected: model=${model}, apiVersion=${apiVersion}, voice=${connectedVoice.voiceName}, noInterruption=${this.hasServerNoInterruption}, modernFeatures=${attempt.includeModernFeatures}, resumed=${usedResumptionHandle}`
            );
            break outerLoop;
          } catch (err) {
            lastError = err instanceof Error ? err : new Error(String(err));
            console.warn(
              `Connection to Gemini Live with model ${model} (apiVersion: ${apiVersion}, modern: ${attempt.includeModernFeatures}, extVoice: ${attempt.useExtendedVoice}) failed on Seat ${seat}:`,
              err
            );

            if (
              this.isDestroyed ||
              /api key|unauthorized|forbidden|permission denied/i.test(
                lastError.message
              )
            ) {
              break outerLoop;
            }
          }
        }
      }
    }

    if (!session || !connectedVoice) {
      const errorToReport =
        lastError || new Error('Could not establish connection to any Gemini Live model.');
      this.callbacks.onError?.(errorToReport);
      throw errorToReport;
    }

    this.activeSession = session;
    this.activeVoiceBySeat.set(seat, connectedVoice);
    this.callbacks.onSessionInfoChange?.({
      model: this.workingModel,
      seat,
      voice: connectedVoice,
    });
    this.isIntentionallyClosing = false;
    this.isReconnecting = false;
    this.reconnectAttempts = 0;
    this.callbacks.onReconnectingChange?.({ active: false });

    if (usedResumptionHandle) {
      if (options?.awaitingResponseAfterResume) {
        this.isAwaitingPanelistResponse = true;
        this.isModelGenerating = false;
        this.setStatus('speaking');
        this.sendCandidateFallbackOrContinuation('watchdog');
        this.armResponseWatchdog();
      } else {
        this.enterListeningState();
      }
    } else {
      this.setStatus('connected');
      // Send initial kickoff prompt to start or resume conversation for this seat
      this.sendKickstartPrompt(seat, panelist, isResume);
    }
  }

  private async openLiveSession(
    client: GoogleGenAI,
    model: string,
    seat: PanelSeatId,
    options: {
      includeRealtimeInputConfig: boolean;
      includeModernFeatures: boolean;
      useExtendedVoice: boolean;
      resumptionHandle?: string;
    },
    routeControls?: {
      active: boolean;
      closedEarly: boolean;
      bufferedMessages: LiveServerMessage[];
    },
    sessionId: number = ++this.sessionSeq
  ): Promise<{ session: Session; voice: ResolvedPanelistVoice }> {
    const systemPrompt = buildPanelistSystemPrompt(
      seat,
      this.profile,
      this.dossier,
      this.transcript
    );

    let isEstablished = false;

    const resolvedVoice = this.getTargetVoiceForSeat(
      seat,
      model,
      options.useExtendedVoice
    );
    const thinkingLevel = options.includeModernFeatures
      ? this.getConfiguredThinkingLevel(model)
      : undefined;
    const useNonBlockingTools = thinkingLevel !== undefined;

    const isDrillMode = Boolean(this.profile.drillSeat);
    const functionDeclarations: FunctionDeclaration[] = isDrillMode
      ? [
          {
            name: 'complete_interview',
            description:
              'Formally conclude this focused 1-on-1 interview drill. Call this ONLY AFTER the candidate has finished answering all of your questions. NEVER call this in the same turn that you ask a question.',
            ...(useNonBlockingTools ? { behavior: Behavior.NON_BLOCKING } : {}),
            parameters: {
              type: Type.OBJECT,
              properties: {
                closingRemarkSummary: {
                  type: Type.STRING,
                  description: 'Final summary and closing remarks for this drill.',
                },
              },
            },
          },
        ]
      : [
          {
            name: 'hand_over_to_next_panelist',
            description:
              'Pass the interview turn to the next board member (Seat 1 to 4). Call this ONLY AFTER the candidate has finished answering all of your questions. NEVER call this in the same turn that you ask a question.',
            ...(useNonBlockingTools ? { behavior: Behavior.NON_BLOCKING } : {}),
            parameters: {
              type: Type.OBJECT,
              properties: {
                nextSeat: {
                  type: Type.INTEGER,
                  description: 'The seat number (1, 2, 3, or 4) of the next interviewer.',
                },
                briefSummaryOfCandidateSoFar: {
                  type: Type.STRING,
                  description: 'A brief 1-sentence handover note about the candidate.',
                },
              },
              required: ['nextSeat'],
            },
          },
          {
            name: 'complete_interview',
            description:
              'Formally conclude the 4-member interview panel. Call this ONLY AFTER the candidate has finished answering all of your questions. NEVER call this in the same turn that you ask a question.',
            ...(useNonBlockingTools ? { behavior: Behavior.NON_BLOCKING } : {}),
            parameters: {
              type: Type.OBJECT,
              properties: {
                closingRemarkSummary: {
                  type: Type.STRING,
                  description: 'Final summary and closing remarks of the board.',
                },
              },
            },
          },
        ];

    const config: LiveConnectConfig = {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: resolvedVoice.voiceName,
          },
        },
      },
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      tools: [
        {
          functionDeclarations,
        },
      ],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    };

    if (options.includeModernFeatures && this.supportsModernLiveFeatures(model)) {
      config.contextWindowCompression = {
        slidingWindow: {},
      };
      config.sessionResumption = options.resumptionHandle
        ? { handle: options.resumptionHandle }
        : {};
      if (thinkingLevel) {
        config.thinkingConfig = {
          thinkingLevel,
        };
      }
    }

    if (options.includeRealtimeInputConfig) {
      config.realtimeInputConfig = {
        activityHandling: ActivityHandling.NO_INTERRUPTION,
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
          endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_LOW,
          prefixPaddingMs: 300,
          silenceDurationMs: 2200,
        },
      };
    }

    const isPrewarmBuffered = () => Boolean(routeControls && !routeControls.active);
    const isCurrentSession = () => !this.isDestroyed && sessionId === this.activeSessionId;

    const session = await client.live.connect({
      model,
      config,
      callbacks: {
        onopen: () => {
          // Wait until connect() resolves setupComplete before marking session active
        },
        onmessage: (msg: LiveServerMessage) => {
          if (isPrewarmBuffered()) {
            if (!routeControls?.closedEarly) {
              routeControls?.bufferedMessages.push(msg);
            }
            return;
          }
          if (!isCurrentSession()) return;
          this.handleLiveServerMessage(msg);
        },
        onerror: (err: unknown) => {
          if (isPrewarmBuffered()) {
            console.warn(`Pre-warmed Live WebSocket warning on Seat ${seat}:`, err);
            return;
          }
          if (!isCurrentSession()) return;
          if (isEstablished && !this.isDestroyed) {
            console.warn(`Gemini Live WebSocket error on Seat ${seat}:`, err);
            this.callbacks.onError?.(
              err instanceof Error ? err : new Error(`Live API error: ${String(err)}`)
            );
          } else if (!isEstablished) {
            console.warn(
              `Live connection error prior to setup completion on Seat ${seat} (model: ${model}):`,
              err
            );
          }
        },
        onclose: (e?: CloseEvent) => {
          if (isPrewarmBuffered()) {
            if (routeControls) {
              routeControls.closedEarly = true;
            }
            return;
          }
          if (!isCurrentSession()) return;
          if (!isEstablished && e?.reason) {
            console.warn(
              `Live WebSocket closed during setup on Seat ${seat} (model: ${model}, code: ${e.code}): ${e.reason}`
            );
          } else if (isEstablished && !this.isDestroyed && !this.isIntentionallyClosing) {
            console.warn(
              `Live WebSocket closed unexpectedly on Seat ${seat} (code: ${e?.code}, reason: ${e?.reason || 'unknown'}). Attempting recovery...`
            );
            void this.handleUnexpectedDisconnect(seat);
          }
        },
      },
    });

    if (
      this.isDestroyed ||
      (routeControls ? routeControls.closedEarly : sessionId !== this.activeSessionId)
    ) {
      try {
        session.close();
      } catch {}
      throw new Error('Live session superseded before setup completed.');
    }

    isEstablished = true;
    return { session, voice: resolvedVoice };
  }

  private sendKickstartPrompt(
    seat: PanelSeatId,
    panelist: PanelistConfig,
    isResume: boolean
  ): void {
    if (!this.activeSession) return;

    let kickoffMessage = '';
    if (isResume) {
      kickoffMessage = `[SYSTEM EVENT: Brief connection refresh completed for ${panelist.name} (Seat ${seat}). Continue the interview smoothly from the recent conversation context without repeating already-asked questions. State your next complete question or follow-up now. Speak with an authentic Indian English accent (never an American accent).]`;
    } else if (this.profile.drillSeat) {
      kickoffMessage = `[SYSTEM EVENT: Candidate ${this.profile.name} has joined a focused 1-on-1 practice drill with you (${panelist.name}, Seat ${seat}). Greet them briefly and ask your first targeted question in your focus area. Speak with an authentic Indian English accent (never an American accent).]`;
    } else if (seat === 1) {
      kickoffMessage = `[SYSTEM EVENT: Candidate ${this.profile.name} has entered the interview room and taken a seat. Greet them warmly as Chairman Shri R.K. Deshmukh, put them at ease, and ask your first question regarding their personal profile and graduation background. Speak with an authentic Indian English accent (never an American accent).]`;
    } else {
      const prevPanelist = PANELISTS_BY_SEAT[((seat - 1) as PanelSeatId) || 1];
      kickoffMessage = `[SYSTEM EVENT: ${prevPanelist.name} (Seat ${prevPanelist.seat}) has completed their turn and passed the microphone to you (${panelist.name}, Seat ${seat}). Briefly acknowledge the handover and ask your first targeted question in your focus area. Speak with an authentic Indian English accent (never an American accent).]`;
    }

    this.isAwaitingPanelistResponse = true;
    this.isModelGenerating = false;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.consecutiveShortFillerAutoNudges = 0;
    this.consecutiveEmptyTurnRetries = 0;
    this.consecutiveInterruptRecoveries = 0;
    this.responseWatchdogStage = 0;
    this.pendingAutoContinuationReason = null;
    this.setStatus('speaking');

    this.sendClientTurnText(kickoffMessage);
    this.armResponseWatchdog();
  }

  // ==========================================
  // Live Server Message Processing
  // ==========================================

  private handleLiveServerMessage(msg: LiveServerMessage): void {
    if (this.isDestroyed) return;

    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      this.seatResumptionHandles.set(this.activeSeat, msg.sessionResumptionUpdate.newHandle);
    }

    if (msg.goAway) {
      console.warn('Gemini Live GoAway received, remaining time:', msg.goAway.timeLeft);
      this.pendingGoAwayReconnect = true;
    }

    // Process tool calls before turnComplete so handoff/completion state is known
    if (msg.toolCall?.functionCalls) {
      this.clearFinishTurnWatchdog();
      this.clearHybridVadFallbackTimer();
      this.clearGenerationCompleteTimer();
      this.lastModelActivityAt = Date.now();
      this.toolCalledInCurrentTurn = true;
      for (const call of msg.toolCall.functionCalls) {
        this.handleToolCall(call);
      }
    }

    const content = msg.serverContent;
    if (content) {
      if (content.interactionStatus) {
        this.activeInteractionStatus = content.interactionStatus;
      }

      // 1. Process Audio Output Chunks
      if (content.modelTurn?.parts) {
        this.clearFinishTurnWatchdog();
        this.clearHybridVadFallbackTimer();
        this.clearGenerationCompleteTimer();
        this.ignoreNextEmptyTurnComplete = false;
        this.lastModelActivityAt = Date.now();
        this.responseWatchdogStage = 0;
        this.isModelGenerating = true;
        this.isAwaitingPanelistResponse = true;
        if (this.status !== 'speaking' && this.status !== 'switching') {
          this.setStatus('speaking');
        }

        // Flush accumulated candidate transcript if model has started replying
        this.flushCandidateTranscript();

        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            this.receivedAudioInCurrentModelTurn = true;
            this.queueAudioPlayback(part.inlineData.data);
          }
          // Fallback text if outputAudioTranscription is absent
          if (part.text && !content.outputTranscription) {
            this.currentPanelistChunkText += part.text;
            this.callbacks.onTranscriptUpdate?.(this.transcript, {
              speaker: 'panelist',
              text: this.currentPanelistChunkText,
            });
          }
        }
      }

      // 2. Interruption Detection (recover smoothly on transient/self-interrupted signals)
      if (content.interrupted) {
        const isSelfInterruption =
          this.isAwaitingPanelistResponse && Date.now() - this.lastClientContentSentAt < 3500;

        if (isSelfInterruption) {
          this.stopPlaybackQueue();
          this.clearGenerationCompleteTimer();
          this.currentPanelistChunkText = '';
          this.isModelGenerating = false;
          this.receivedAudioInCurrentModelTurn = false;
          this.activeInteractionStatus = null;
          if (!content.turnComplete) {
            this.ignoreNextEmptyTurnComplete = true;
          }
          this.isAwaitingPanelistResponse = true;
          if (this.status !== 'speaking' && this.status !== 'switching') {
            this.setStatus('speaking');
          }
          this.armResponseWatchdog();
          return;
        }

        if (
          this.consecutiveInterruptRecoveries < 2 &&
          this.status !== 'switching' &&
          this.status !== 'completed'
        ) {
          this.consecutiveInterruptRecoveries++;
          console.warn(
            `[Live Seat ${this.activeSeat}] Unexpected server interruption (noInterruption=${this.hasServerNoInterruption}, recovery #${this.consecutiveInterruptRecoveries}); keeping mic gated and resuming panelist.`
          );
          this.stopPlaybackQueue();
          this.clearHybridVadFallbackTimer();
          this.clearGenerationCompleteTimer();
          this.currentPanelistChunkText = '';
          this.isModelGenerating = false;
          this.receivedAudioInCurrentModelTurn = false;
          this.activeInteractionStatus = null;
          if (!content.turnComplete) {
            this.ignoreNextEmptyTurnComplete = true;
          }
          this.isAwaitingPanelistResponse = true;
          this.setStatus('speaking');
          this.sendClientTurnText(
            '[SYSTEM: Your audio was briefly interrupted by background noise mid-sentence. Please smoothly state or finish your complete interview question for the candidate now without waiting.]'
          );
          this.armResponseWatchdog();
          return;
        }

        this.handleInterruption(false);
        return;
      }

      // 3. Panelist Speech Transcription (Output audio transcription)
      if (content.outputTranscription?.text) {
        this.clearFinishTurnWatchdog();
        this.clearHybridVadFallbackTimer();
        this.clearGenerationCompleteTimer();
        this.ignoreNextEmptyTurnComplete = false;
        this.lastModelActivityAt = Date.now();
        this.responseWatchdogStage = 0;
        this.isModelGenerating = true;
        this.isAwaitingPanelistResponse = true;
        if (this.status !== 'speaking' && this.status !== 'switching') {
          this.setStatus('speaking');
        }
        this.currentPanelistChunkText += content.outputTranscription.text;
        this.callbacks.onTranscriptUpdate?.(this.transcript, {
          speaker: 'panelist',
          text: this.currentPanelistChunkText,
        });
      }

      // 4. Candidate Speech Transcription (Input audio transcription)
      if (content.interimInputTranscription?.text) {
        this.latestInterimCandidateText = content.interimInputTranscription.text;
        const liveText = (this.currentCandidateChunkText + this.latestInterimCandidateText).trim();
        this.callbacks.onTranscriptUpdate?.(this.transcript, {
          speaker: 'candidate',
          text: liveText,
        });
      }

      if (content.inputTranscription?.text) {
        // Accumulate candidate transcription chunks into the full growing sentence
        this.currentCandidateChunkText += content.inputTranscription.text;
        this.latestInterimCandidateText = '';
        const liveText = this.currentCandidateChunkText.trim();
        if (liveText) {
          this.callbacks.onTranscriptUpdate?.(this.transcript, {
            speaker: 'candidate',
            text: liveText,
          });
        }
      }

      // 5. Proactive-Audio Waiting-For-Input Recovery
      if (
        content.waitingForInput &&
        this.isAwaitingPanelistResponse &&
        !this.isModelGenerating &&
        !this.receivedAudioInCurrentModelTurn &&
        this.scheduledSources.length === 0
      ) {
        if (this.consecutiveEmptyTurnRetries < 2) {
          this.consecutiveEmptyTurnRetries++;
          this.clearHybridVadFallbackTimer();
          this.sendCandidateFallbackOrContinuation('waiting-for-input');
          this.armResponseWatchdog();
        }
      }

      // 6. Generation Complete Fallback (if turnComplete is delayed after generation ends)
      if (content.generationComplete && !content.turnComplete) {
        this.clearGenerationCompleteTimer();
        this.generationCompleteTimer = setTimeout(() => {
          this.generationCompleteTimer = null;
          if (this.isDestroyed || this.scheduledSources.length > 0) return;
          if (this.isModelGenerating || this.isAwaitingPanelistResponse) {
            this.finalizeCompletedModelTurn();
          }
        }, 1800);
      }

      // 7. Turn Complete: finalize utterances and coordinate turn state
      if (
        this.ignoreNextEmptyTurnComplete &&
        (content.turnComplete || content.interactionStatus === InteractionStatus.IDLE) &&
        !this.receivedAudioInCurrentModelTurn &&
        !this.currentPanelistChunkText.trim() &&
        !this.toolCalledInCurrentTurn
      ) {
        this.ignoreNextEmptyTurnComplete = false;
        return;
      }

      const isThinkingInProgress = content.interactionStatus === InteractionStatus.IN_PROGRESS;

      if (content.turnComplete && isThinkingInProgress) {
        // Background reasoning / async tool call still running; wait for final IDLE turn
        this.activeInteractionStatus = InteractionStatus.IN_PROGRESS;
        this.isModelGenerating = false;
        this.isAwaitingPanelistResponse = true;
        this.armResponseWatchdog(8000);
        return;
      }

      if (
        content.turnComplete ||
        (content.interactionStatus === InteractionStatus.IDLE &&
          this.isAwaitingPanelistResponse &&
          !this.isModelGenerating)
      ) {
        this.finalizeCompletedModelTurn();
      }
    }
  }

  private finalizeCompletedModelTurn(): void {
    this.activeInteractionStatus = null;
    this.isModelGenerating = false;
    this.isFirstChunkOfTurn = true;
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();

    // Finalize candidate speech if pending
    this.flushCandidateTranscript();

    const lastNonSystemBeforePanelist = this.getLastNonSystemTranscriptEntry();

    const hadAudio = this.receivedAudioInCurrentModelTurn;
    this.receivedAudioInCurrentModelTurn = false;

    const completedPanelistText = this.currentPanelistChunkText.trim();
    if (completedPanelistText) {
      const panelist = PANELISTS_BY_SEAT[this.activeSeat];
      this.addTranscriptEntry({
        speaker: 'panelist',
        seat: this.activeSeat,
        speakerName: panelist.name,
        text: completedPanelistText,
      });
      this.currentPanelistChunkText = '';
    }

    // Recover from empty silent turn (e.g. proactive audio suppressed response)
    if (
      !hadAudio &&
      !completedPanelistText &&
      !this.toolCalledInCurrentTurn &&
      this.pendingHandoffSeat === null &&
      this.pendingInterviewComplete === null
    ) {
      if (this.isAwaitingPanelistResponse && this.consecutiveEmptyTurnRetries < 2) {
        this.consecutiveEmptyTurnRetries++;
        this.sendCandidateFallbackOrContinuation('empty-turn');
        this.armResponseWatchdog();
        return;
      }
    }

    // Cancel a tool-scheduled handoff/completion if the panelist asked a question in this same turn
    if (
      (this.pendingHandoffSeat !== null || this.pendingInterviewComplete !== null) &&
      completedPanelistText.length > 0 &&
      asksCandidateQuestion(completedPanelistText)
    ) {
      console.warn(
        `[Live Seat ${this.activeSeat}] Cancelled premature handoff/completion because panelist asked a question in the same turn.`
      );
      this.pendingHandoffSeat = null;
      this.pendingInterviewComplete = null;
      this.clearPendingHandoffTimer();
      this.discardPrewarmedSeat();
    }

    const answersCount = this.getCandidateAnswersCountForActiveSeat();
    const quota = this.getQuestionQuota();
    const shouldForceFreeTrialComplete =
      Boolean(this.profile.isFreeTrial) &&
      answersCount >= quota &&
      lastNonSystemBeforePanelist?.speaker === 'candidate';
    if (
      answersCount >= quota &&
      lastNonSystemBeforePanelist?.speaker === 'candidate' &&
      this.pendingHandoffSeat === null &&
      this.pendingInterviewComplete === null &&
      (shouldForceFreeTrialComplete ||
        (completedPanelistText.length > 0 &&
          !this.isFillerOnlyTurn(completedPanelistText) &&
          !asksCandidateQuestion(completedPanelistText)))
    ) {
      const isFinalSeat = this.activeSeat >= 4 || Boolean(this.profile.drillSeat);
      if (!isFinalSeat) {
        this.scheduleHandoff((this.activeSeat + 1) as PanelSeatId);
      } else {
        this.scheduleInterviewCompletion(
          completedPanelistText || 'Interview board concluded.'
        );
      }
    }

    const isPendingTransition =
      this.pendingHandoffSeat !== null || this.pendingInterviewComplete !== null;

    if (isPendingTransition && this.scheduledSources.length > 0) {
      this.refreshPendingHandoffTimer(
        this.pendingHandoffSeat !== null ? 'handoff' : 'complete'
      );
    }

    if (
      !isPendingTransition &&
      !this.toolCalledInCurrentTurn &&
      completedPanelistText.length > 0 &&
      this.isFillerOnlyTurn(completedPanelistText) &&
      this.consecutiveShortFillerAutoNudges < 2
    ) {
      this.consecutiveShortFillerAutoNudges++;
      this.pendingAutoContinuationReason = 'auto-filler';
      this.isAwaitingPanelistResponse = true;
    } else {
      this.consecutiveShortFillerAutoNudges = 0;
      this.pendingAutoContinuationReason = null;
    }

    if (hadAudio || completedPanelistText) {
      this.consecutiveInterruptRecoveries = 0;
      this.consecutiveEmptyTurnRetries = 0;
      this.lastCandidateTurnText = '';
      this.responseWatchdogStage = 0;
    }

    this.toolCalledInCurrentTurn = false;

    if (this.scheduledSources.length === 0) {
      this.onPanelistTurnPlaybackFinished();
    }
  }

  private handleToolCall(call: { id?: string; name?: string; args?: unknown }): void {
    const callId = call.id || 'tool-call-1';
    const functionName = call.name;
    const args = (call.args || {}) as Record<string, unknown>;

    if (
      functionName === 'hand_over_to_next_panelist' ||
      functionName === 'complete_interview'
    ) {
      this.flushCandidateTranscript();
      const answersCount = this.getCandidateAnswersCountForActiveSeat();
      const quota = this.getQuestionQuota();
      const lastNonSystem = this.getLastNonSystemTranscriptEntry();
      const currentSpoken = this.currentPanelistChunkText.trim();
      const askedQuestionInTurn =
        currentSpoken.length > 0 && asksCandidateQuestion(currentSpoken);

      if (
        answersCount < quota ||
        lastNonSystem?.speaker !== 'candidate' ||
        askedQuestionInTurn
      ) {
        const deferReason = askedQuestionInTurn
          ? 'Do NOT hand over in the same turn that you ask a question. Wait for the candidate to answer your question first.'
          : lastNonSystem?.speaker !== 'candidate'
          ? 'Do NOT hand over before the candidate responds to your last turn. Wait for the candidate to speak first.'
          : `Do NOT hand over yet. The candidate has only answered ${answersCount} of ${quota} questions. Wait for the candidate to answer your current question first.`;
        try {
          this.activeSession?.sendToolResponse({
            functionResponses: [
              {
                id: callId,
                name: functionName,
                response: {
                  output: {
                    status: 'deferred_wait_for_candidate_answer',
                    message: deferReason,
                  },
                },
              },
            ],
          });
        } catch (err) {
          console.warn('Failed to send deferred tool response:', err);
        }
        return;
      }
    }

    if (functionName === 'hand_over_to_next_panelist' && this.profile.drillSeat) {
      const summary =
        typeof args.briefSummaryOfCandidateSoFar === 'string'
          ? args.briefSummaryOfCandidateSoFar
          : 'Focused drill completed.';
      try {
        this.activeSession?.sendToolResponse({
          functionResponses: [
            {
              id: callId,
              name: functionName,
              response: {
                output: {
                  status: 'ok',
                  message: 'Focused drill officially marked complete.',
                },
              },
            },
          ],
        });
      } catch (err) {
        console.warn('Failed to send tool response for drill handoff-as-complete:', err);
      }
      this.scheduleInterviewCompletion(summary);
    } else if (functionName === 'hand_over_to_next_panelist') {
      const nextSeatNum = Number(args.nextSeat);
      const targetSeat = (
        nextSeatNum >= 1 && nextSeatNum <= 4
          ? nextSeatNum
          : this.activeSeat < 4
          ? this.activeSeat + 1
          : 1
      ) as PanelSeatId;

      // Send tool response to keep Gemini Live protocol satisfied
      try {
        this.activeSession?.sendToolResponse({
          functionResponses: [
            {
              id: callId,
              name: functionName,
              response: {
                output: {
                  status: 'ok',
                  message: `Handoff to Seat ${targetSeat} scheduled.`,
                },
              },
            },
          ],
        });
      } catch (err) {
        console.warn('Failed to send tool response for handoff:', err);
      }

      this.scheduleHandoff(targetSeat);
    } else if (functionName === 'complete_interview') {
      const summary =
        typeof args.closingRemarkSummary === 'string'
          ? args.closingRemarkSummary
          : 'Interview board concluded.';

      try {
        this.activeSession?.sendToolResponse({
          functionResponses: [
            {
              id: callId,
              name: functionName,
              response: {
                output: {
                  status: 'ok',
                  message: 'Interview officially marked complete.',
                },
              },
            },
          ],
        });
      } catch (err) {
        console.warn('Failed to send tool response for complete_interview:', err);
      }

      this.scheduleInterviewCompletion(summary);
    }
  }

  // ==========================================
  // Multi-Panelist Handoff & Turn Helpers
  // ==========================================

  private onPanelistTurnPlaybackFinished(): void {
    if (this.isDestroyed) return;

    if (this.pendingHandoffSeat !== null) {
      const target = this.pendingHandoffSeat;
      this.pendingHandoffSeat = null;
      this.clearPendingHandoffTimer();
      void this.performHandoff(target);
      return;
    }

    if (this.pendingInterviewComplete !== null) {
      const summary = this.pendingInterviewComplete;
      this.pendingInterviewComplete = null;
      this.clearPendingHandoffTimer();
      this.handleInterviewFinalized(summary);
      return;
    }

    if (this.pendingAutoContinuationReason === 'auto-filler') {
      this.pendingAutoContinuationReason = null;
      this.requestPanelistContinuation('auto-filler');
      this.armResponseWatchdog();
      return;
    }

    this.enterListeningState();
  }

  private enterListeningState(): void {
    this.isAwaitingPanelistResponse = false;
    this.isModelGenerating = false;
    this.toolCalledInCurrentTurn = false;
    this.activeInteractionStatus = null;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.consecutiveInterruptRecoveries = 0;
    this.consecutiveEmptyTurnRetries = 0;
    this.responseWatchdogStage = 0;
    this.panelistPlaybackEndedAt = Date.now();
    this.hasStreamedCandidateAudioInTurn = false;
    this.hasCandidateVoiceActivityInTurn = false;
    this.hasTurnAudioStarted = false;
    this.isPttActive = false;
    this.isFirstChunkOfTurn = true;
    this.consecutiveSpeechMs = 0;
    this.preRollPcmFrames = [];
    this.wasMicGatedLastFrame = true;

    if (
      this.pendingGoAwayReconnect &&
      !this.isDestroyed &&
      !this.isReconnecting &&
      this.seatResumptionHandles.has(this.activeSeat)
    ) {
      this.pendingGoAwayReconnect = false;
      void this.handleSeamlessResumption(this.activeSeat);
      return;
    }

    if (
      !this.isDestroyed &&
      this.status !== 'switching' &&
      this.status !== 'completed' &&
      this.status !== 'error'
    ) {
      this.setStatus('listening');
    }
  }

  private async handleSeamlessResumption(seat: PanelSeatId): Promise<void> {
    if (this.isDestroyed || this.isReconnecting) return;

    this.isReconnecting = true;
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.callbacks.onReconnectingChange?.({
      active: true,
      message: `Refreshing connection to ${PANELISTS_BY_SEAT[seat].name}...`,
    });

    this.closeActiveSession();

    try {
      await this.connectToSeat(seat, { resumeWithHandle: true });
    } catch (err) {
      this.isReconnecting = false;
      this.callbacks.onReconnectingChange?.({ active: false });
      console.warn('Seamless GoAway resumption failed, reporting error:', err);
      this.setStatus('error');
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private isFillerOnlyTurn(text: string): boolean {
    const clean = text.trim();
    if (!clean) return true;
    if (clean.includes('?') || clean.length > 50) return false;

    if (
      /^(i see|right|okay|ok|very well|achha|accha|hmm+|yes|uh-huh|sure|alright|go on|go ahead|please continue|thank you|thanks|noted|good|fine|carry on|continue)[.!,\s]*$/i.test(
        clean
      )
    ) {
      return true;
    }

    const words = clean.replace(/[.!,;:]+$/g, '').split(/\s+/).filter(Boolean);
    return words.length <= 3;
  }

  private requestPanelistContinuation(reason: 'auto-filler' | 'manual-nudge' | 'watchdog'): boolean {
    if (this.isDestroyed || !this.activeSession) return false;

    this.isAwaitingPanelistResponse = true;
    if (this.status !== 'speaking' && this.status !== 'switching') {
      this.setStatus('speaking');
    }

    const basePromptText =
      reason === 'auto-filler'
        ? '[SYSTEM: Your previous turn was only a brief acknowledgment without a complete question. Immediately continue speaking and ask your complete interview question (or call the handoff tool if your quota is done). Speak with an authentic Indian English accent (never an American accent).]'
        : '[SYSTEM: Please continue and state your complete interview question clearly to the candidate now. Speak with an authentic Indian English accent (never an American accent).]';

    const promptText =
      reason === 'manual-nudge'
        ? this.appendQuotaCompleteHintIfReady(basePromptText)
        : basePromptText;

    return this.sendClientTurnText(promptText);
  }

  private sendCandidateFallbackOrContinuation(
    reason: 'empty-turn' | 'waiting-for-input' | 'watchdog'
  ): boolean {
    if (this.lastCandidateTurnText) {
      const basePromptText = `[Candidate finished answering: "${this.lastCandidateTurnText}"]`;
      return this.sendClientTurnText(this.appendQuotaCompleteHintIfReady(basePromptText));
    }
    if (reason === 'watchdog') {
      return this.sendClientTurnText(
        this.appendQuotaCompleteHintIfReady(
          '[SYSTEM: The candidate is waiting. Please respond and state your next interview question clearly now.]'
        )
      );
    }
    return this.requestPanelistContinuation('manual-nudge');
  }

  private getQuestionQuota(): number {
    return getQuestionQuotaForProfile(this.profile);
  }

  private getLastNonSystemTranscriptEntry(): TranscriptEntry | undefined {
    for (let i = this.transcript.length - 1; i >= 0; i--) {
      if (this.transcript[i].speaker !== 'system') {
        return this.transcript[i];
      }
    }
    return undefined;
  }

  private getCandidateAnswersCountForActiveSeat(): number {
    let count = 0;
    for (let i = this.transcript.length - 1; i >= 0; i--) {
      const entry = this.transcript[i];
      if (entry.speaker === 'system') break;
      if (entry.speaker === 'candidate' && !isNonSubstantiveCandidateTurn(entry.text)) {
        count++;
      }
    }
    return count;
  }

  private appendQuotaCompleteHintIfReady(text: string): string {
    const answersCount = this.getCandidateAnswersCountForActiveSeat();
    const quota = this.getQuestionQuota();
    const lastNonSystem = this.getLastNonSystemTranscriptEntry();
    if (answersCount < quota || lastNonSystem?.speaker !== 'candidate') return text;

    const isFinal = this.activeSeat >= 4 || Boolean(this.profile.drillSeat);
    if (!isFinal) {
      return `${text}\n[SYSTEM: The candidate has now answered all ${quota} of your questions for Seat ${this.activeSeat}. Give only a brief 1-sentence acknowledgment and handover remark (do NOT ask any new question) and call hand_over_to_next_panelist with nextSeat=${this.activeSeat + 1}.]`;
    }
    return `${text}\n[SYSTEM: The candidate has now answered all ${quota} of your questions for Seat ${this.activeSeat}. Give a brief 1-sentence closing remark (do NOT ask any new question) and call complete_interview.]`;
  }

  private armResponseWatchdog(delayMs = 4500): void {
    this.clearFinishTurnWatchdog();
    this.finishTurnWatchdogTimer = setTimeout(() => {
      this.finishTurnWatchdogTimer = null;
      if (this.isDestroyed || this.isReconnecting) return;

      if (!this.activeSession) {
        void this.handleUnexpectedDisconnect(this.activeSeat);
        return;
      }

      const isStalledSilent =
        !this.receivedAudioInCurrentModelTurn &&
        this.scheduledSources.length === 0 &&
        !this.currentPanelistChunkText.trim() &&
        (!this.isModelGenerating || Date.now() - this.lastModelActivityAt >= 3500);

      if (!isStalledSilent) {
        return;
      }

      if (this.responseWatchdogStage === 0) {
        console.log('Watchdog (Stage 1): Panelist silent after prompt, sending recovery nudge.');
        this.isModelGenerating = false;
        this.activeInteractionStatus = null;
        this.responseWatchdogStage = 1;
        const sent = this.sendCandidateFallbackOrContinuation('watchdog');
        if (!sent) {
          void this.handleUnexpectedDisconnect(this.activeSeat);
        } else {
          this.armResponseWatchdog(5000);
        }
      } else {
        console.warn('Watchdog (Stage 2): Panelist remained unresponsive after nudge, reconnecting Live session.');
        this.responseWatchdogStage = 0;
        void this.handleUnexpectedDisconnect(this.activeSeat);
      }
    }, delayMs);
  }

  private sendClientTurnText(text: string): boolean {
    if (!this.activeSession || this.isDestroyed) return false;
    const now = Date.now();
    this.lastTurnSignalSentAt = now;
    this.lastClientContentSentAt = now;

    try {
      this.activeSession.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [{ text }],
          },
        ],
        turnComplete: true,
      });
      return true;
    } catch (err) {
      console.warn(
        'Failed to send turn text via sendClientContent, falling back to sendRealtimeInput:',
        err
      );
      try {
        this.activeSession.sendRealtimeInput({ text });
        return true;
      } catch (fallbackErr) {
        console.warn('Failed to send fallback turn text:', fallbackErr);
        return false;
      }
    }
  }

  private sendAudioStreamEndOnce(): void {
    if (!this.hasStreamedCandidateAudioInTurn) return;
    this.hasStreamedCandidateAudioInTurn = false;
    try {
      this.activeSession?.sendRealtimeInput({ audioStreamEnd: true });
    } catch {}
  }

  private async handleUnexpectedDisconnect(seat: PanelSeatId): Promise<void> {
    if (
      this.isDestroyed ||
      this.isIntentionallyClosing ||
      this.isReconnecting ||
      seat !== this.activeSeat
    ) {
      return;
    }

    if (this.reconnectAttempts >= 5) {
      this.isAwaitingPanelistResponse = false;
      this.isModelGenerating = false;
      this.callbacks.onReconnectingChange?.({ active: false });
      this.setStatus('error');
      this.callbacks.onError?.(
        new Error('Live session disconnected due to network drop. Tap Reconnect to resume your interview.')
      );
      return;
    }

    const wasAwaitingResponse = this.isAwaitingPanelistResponse || this.isModelGenerating;

    this.isReconnecting = true;
    this.reconnectAttempts++;
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.clearPendingHandoffTimer();
    this.discardPrewarmedSeat();
    this.stopPlaybackQueue();

    this.flushCandidateTranscript();
    this.flushPanelistTranscript();

    this.closeActiveSession(false);
    this.activeInteractionStatus = null;
    this.isModelGenerating = false;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.responseWatchdogStage = 0;
    this.isAwaitingPanelistResponse = true;
    this.setStatus('connecting');
    this.callbacks.onReconnectingChange?.({
      active: true,
      message:
        this.reconnectAttempts > 1
          ? `Reconnecting to ${PANELISTS_BY_SEAT[seat].name} (attempt ${this.reconnectAttempts}/5)...`
          : `Reconnecting to ${PANELISTS_BY_SEAT[seat].name} — your progress is saved...`,
    });

    const delayMs = Math.min(7000, 800 * Math.pow(2, this.reconnectAttempts - 1));
    await new Promise((r) => setTimeout(r, delayMs));
    if (this.isDestroyed || this.isIntentionallyClosing) {
      this.isReconnecting = false;
      return;
    }

    try {
      await this.connectToSeat(seat, {
        resumeWithHandle: Boolean(this.seatResumptionHandles.get(seat)),
        awaitingResponseAfterResume: wasAwaitingResponse,
      });
    } catch (err) {
      this.isReconnecting = false;
      this.isAwaitingPanelistResponse = false;
      this.callbacks.onReconnectingChange?.({ active: false });
      this.setStatus('error');
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private prewarmNextSeat(targetSeat: PanelSeatId): void {
    if (
      this.isDestroyed ||
      this.profile.drillSeat ||
      targetSeat === this.activeSeat ||
      this.prewarmedSeat?.seat === targetSeat
    ) {
      return;
    }

    this.discardPrewarmedSeat();

    const model = this.customModel || this.workingModel;
    const apiVersion = this.apiKey.startsWith('auth_tokens/')
      ? 'v1alpha'
      : this.activeApiVersion;
    const supportsModern = this.supportsModernLiveFeatures(model);
    const attempt = this.winningAttemptProfile
      ? { ...this.winningAttemptProfile }
      : {
          includeRealtimeInputConfig: true,
          includeModernFeatures: supportsModern,
          useExtendedVoice: supportsModern,
        };

    const routeControls = {
      active: false,
      closedEarly: false,
      bufferedMessages: [] as LiveServerMessage[],
    };

    const client = new GoogleGenAI({
      apiKey: this.apiKey,
      httpOptions: { apiVersion },
    });

    const warmSessionId = ++this.sessionSeq;
    const promise = this.openLiveSession(
      client,
      model,
      targetSeat,
      attempt,
      routeControls,
      warmSessionId
    )
      .then((opened) => {
        if (this.isDestroyed || routeControls.closedEarly || this.prewarmedSeat?.seat !== targetSeat) {
          try {
            opened.session.close();
          } catch {}
          return null;
        }
        return {
          session: opened.session,
          voice: opened.voice,
          model,
          apiVersion,
          client,
          attempt,
        };
      })
      .catch((err) => {
        console.warn(`[Live Seat ${targetSeat}] Background pre-warm skipped:`, err);
        return null;
      });

    this.prewarmedSeat = {
      seat: targetSeat,
      sessionId: warmSessionId,
      routeControls,
      promise,
    };
  }

  private discardPrewarmedSeat(): void {
    const warm = this.prewarmedSeat;
    if (!warm) return;
    this.prewarmedSeat = null;
    warm.routeControls.closedEarly = true;
    void warm.promise.then((opened) => {
      if (opened?.session) {
        try {
          opened.session.close();
        } catch {}
      }
    });
  }

  private refreshPendingHandoffTimer(kind: 'handoff' | 'complete'): void {
    this.clearPendingHandoffTimer();
    const remainingAudioMs =
      this.playbackContext && this.nextPlayTime > this.playbackContext.currentTime
        ? (this.nextPlayTime - this.playbackContext.currentTime) * 1000
        : 0;
    const isStillGenerating = this.isModelGenerating || this.isAwaitingPanelistResponse;
    const delayMs = isStillGenerating
      ? Math.max(6000, remainingAudioMs + 2500)
      : Math.max(1200, remainingAudioMs + 800);

    this.handoffTimeoutId = setTimeout(() => {
      this.handoffTimeoutId = null;
      if (this.isDestroyed) return;

      if (this.scheduledSources.length > 0) {
        this.refreshPendingHandoffTimer(kind);
        return;
      }

      if (kind === 'handoff' && this.pendingHandoffSeat !== null) {
        const next = this.pendingHandoffSeat;
        this.pendingHandoffSeat = null;
        void this.performHandoff(next);
      } else if (kind === 'complete' && this.pendingInterviewComplete !== null) {
        const finalSummary = this.pendingInterviewComplete;
        this.pendingInterviewComplete = null;
        this.handleInterviewFinalized(finalSummary);
      }
    }, delayMs);
  }

  private scheduleHandoff(targetSeat: PanelSeatId): void {
    if (targetSeat === this.activeSeat) return;

    this.pendingHandoffSeat = targetSeat;
    this.prewarmNextSeat(targetSeat);
    this.refreshPendingHandoffTimer('handoff');
  }

  private async performHandoff(targetSeat: PanelSeatId): Promise<void> {
    if (this.isDestroyed) return;

    const handoffId = ++this.handoffSeq;
    this.stopPlaybackQueue();
    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.clearPendingHandoffTimer();
    this.pendingAutoContinuationReason = null;
    this.consecutiveShortFillerAutoNudges = 0;
    this.consecutiveEmptyTurnRetries = 0;
    this.consecutiveInterruptRecoveries = 0;
    this.receivedAudioInCurrentModelTurn = false;
    this.ignoreNextEmptyTurnComplete = false;
    this.isFirstChunkOfTurn = true;
    this.responseWatchdogStage = 0;
    this.lastCandidateTurnText = '';
    this.hasTurnAudioStarted = false;
    this.consecutiveSpeechMs = 0;
    this.preRollPcmFrames = [];
    this.wasMicGatedLastFrame = true;
    this.pendingGoAwayReconnect = false;
    this.activeInteractionStatus = null;
    this.seatResumptionHandles.delete(this.activeSeat);
    this.isModelGenerating = false;
    this.isAwaitingPanelistResponse = true;
    this.setStatus('switching');
    playHandoffTick();

    // Finalize any candidate or panelist speech chunk if pending
    this.flushCandidateTranscript();
    this.flushPanelistTranscript();

    // Add a system announcement to transcript
    const nextPanelist = PANELISTS_BY_SEAT[targetSeat];
    this.addTranscriptEntry({
      speaker: 'system',
      speakerName: 'Board Controller',
      text: `Floor passed to Seat ${targetSeat}: ${nextPanelist.name} (${nextPanelist.roleFocus})`,
    });

    // Close existing WebSocket session cleanly without triggering unexpected-disconnect recovery
    this.closeActiveSession();

    // Promote pre-warmed session if ready for zero-dead-air handoff, else connect normally
    const warm = this.prewarmedSeat?.seat === targetSeat ? this.prewarmedSeat : null;
    if (warm) {
      this.prewarmedSeat = null;
      try {
        const opened = await warm.promise;
        if (this.isDestroyed || handoffId !== this.handoffSeq) {
          if (opened?.session) {
            try {
              opened.session.close();
            } catch {}
          }
          return;
        }
        if (opened && !warm.routeControls.closedEarly) {
          this.activeSeat = targetSeat;
          this.activeSessionId = warm.sessionId;
          this.activeSession = opened.session;
          this.activeVoiceBySeat.set(targetSeat, opened.voice);
          this.workingModel = opened.model;
          this.activeApiVersion = opened.apiVersion;
          this.aiClient = opened.client;
          this.hasServerNoInterruption = opened.attempt.includeRealtimeInputConfig;
          this.winningAttemptProfile = opened.attempt;
          this.isIntentionallyClosing = false;
          this.isReconnecting = false;
          this.reconnectAttempts = 0;
          warm.routeControls.active = true;

          this.callbacks.onActiveSeatChange?.(targetSeat, nextPanelist);
          this.callbacks.onSessionInfoChange?.({
            model: this.workingModel,
            seat: targetSeat,
            voice: opened.voice,
          });

          for (const bufferedMsg of warm.routeControls.bufferedMessages) {
            this.handleLiveServerMessage(bufferedMsg);
          }
          warm.routeControls.bufferedMessages = [];

          console.info(`[Live Seat ${targetSeat}] Promoted pre-warmed session (0ms handoff).`);
          this.setStatus('connected');
          this.sendKickstartPrompt(targetSeat, nextPanelist, false);
          return;
        }
      } catch (err) {
        console.warn(`[Live Seat ${targetSeat}] Pre-warm promotion failed, connecting directly:`, err);
      }
    } else {
      this.discardPrewarmedSeat();
    }

    if (this.isDestroyed || handoffId !== this.handoffSeq) return;

    // Connect to the new panelist seat
    try {
      await this.connectToSeat(targetSeat);
    } catch (err) {
      this.isAwaitingPanelistResponse = false;
      this.setStatus('error');
      this.callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private scheduleInterviewCompletion(summary: string): void {
    this.pendingInterviewComplete = summary;
    this.refreshPendingHandoffTimer('complete');
  }

  private handleInterviewFinalized(summary: string): void {
    if (this.isDestroyed) return;

    this.isPttActive = false;
    this.clearThinkingPause(true);
    this.clearFinishTurnWatchdog();
    this.clearHybridVadFallbackTimer();
    this.clearGenerationCompleteTimer();
    this.discardPrewarmedSeat();
    this.flushCandidateTranscript();
    this.flushPanelistTranscript();

    this.addTranscriptEntry({
      speaker: 'system',
      speakerName: 'Board Controller',
      text: `Interview successfully concluded. Generating final evaluation scorecard...`,
    });

    this.isAwaitingPanelistResponse = false;
    this.isModelGenerating = false;
    this.setStatus('completed');
    this.callbacks.onInterviewComplete?.(summary);
  }

  private flushPanelistTranscript(): void {
    const text = this.currentPanelistChunkText.trim();
    if (text) {
      const panelist = PANELISTS_BY_SEAT[this.activeSeat];
      this.addTranscriptEntry({
        speaker: 'panelist',
        seat: this.activeSeat,
        speakerName: panelist.name,
        text,
      });
      this.currentPanelistChunkText = '';
    }
  }

  private flushCandidateTranscript(): void {
    const text = (this.currentCandidateChunkText + this.latestInterimCandidateText).trim();
    if (text) {
      this.addTranscriptEntry({
        speaker: 'candidate',
        speakerName: this.profile.name,
        text,
      });
    }
    this.currentCandidateChunkText = '';
    this.latestInterimCandidateText = '';
  }

  private clearFinishTurnWatchdog(): void {
    if (this.finishTurnWatchdogTimer) {
      clearTimeout(this.finishTurnWatchdogTimer);
      this.finishTurnWatchdogTimer = null;
    }
  }

  private clearHybridVadFallbackTimer(): void {
    if (this.hybridVadFallbackTimer) {
      clearTimeout(this.hybridVadFallbackTimer);
      this.hybridVadFallbackTimer = null;
    }
  }

  private clearGenerationCompleteTimer(): void {
    if (this.generationCompleteTimer) {
      clearTimeout(this.generationCompleteTimer);
      this.generationCompleteTimer = null;
    }
  }

  private clearPendingHandoffTimer(): void {
    if (this.handoffTimeoutId) {
      clearTimeout(this.handoffTimeoutId);
      this.handoffTimeoutId = null;
    }
  }

  private addTranscriptEntry(entry: Omit<TranscriptEntry, 'id' | 'timestamp'>): void {
    if (entry.speaker === 'candidate' && this.transcript.length > 0) {
      const lastEntry = this.transcript[this.transcript.length - 1];
      if (lastEntry.speaker === 'candidate') {
        lastEntry.text = `${lastEntry.text} ${entry.text}`.trim();
        lastEntry.timestamp = Date.now();
        this.callbacks.onTranscriptUpdate?.([...this.transcript], undefined);
        return;
      }
    }

    const newEntry: TranscriptEntry = {
      ...entry,
      id: `trn-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
    };
    this.transcript.push(newEntry);
    this.callbacks.onTranscriptUpdate?.([...this.transcript], undefined);
  }

  private setStatus(status: LiveSessionStatus): void {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }
}
