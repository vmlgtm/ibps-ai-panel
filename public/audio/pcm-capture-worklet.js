/* global AudioWorkletProcessor, registerProcessor, sampleRate */

/**
 * Off-main-thread DSP & PCM audio capture worklet for Gemini Live.
 *
 * Performs:
 * 1. Continuous 1-pole anti-aliasing low-pass filter (~7.2kHz) when sampleRate > 16kHz.
 * 2. Sample-accurate fractional linear-interpolated resampling to 16,000 Hz.
 * 3. RMS energy measurement and 16-bit signed Little-Endian PCM encoding.
 * 4. ~40ms (640-sample / 1280-byte) chunk batching with zero-copy ArrayBuffer transfer.
 */
class MeritPcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.inputRate = typeof sampleRate === 'number' && sampleRate > 0 ? sampleRate : 48000;
    this.outputRate = 16000;
    this.step = this.inputRate / this.outputRate;
    this.needsLowPass = this.inputRate > this.outputRate;
    if (this.needsLowPass) {
      const dt = 1 / this.inputRate;
      const rc = 1 / (2 * Math.PI * 7200);
      this.lpAlpha = dt / (rc + dt);
    } else {
      this.lpAlpha = 1;
    }

    this.lpState = 0;
    this.prevFiltered = 0;
    this.resamplePhase = 0;
    this.filteredBlock = new Float32Array(256);

    // 640 samples @ 16kHz = 40ms chunks (1280 bytes)
    this.targetChunkSamples = 640;
    this.outBuffer = new ArrayBuffer(this.targetChunkSamples * 2);
    this.outView = new DataView(this.outBuffer);
    this.outOffset = 0;
    this.sumSq = 0;
  }

  process(inputs) {
    const input = inputs && inputs[0];
    const channelData = input && input[0];
    if (!channelData || channelData.length === 0) {
      return true;
    }

    const len = channelData.length;
    if (this.filteredBlock.length < len) {
      this.filteredBlock = new Float32Array(len);
    }

    if (this.needsLowPass) {
      let lp = this.lpState;
      const alpha = this.lpAlpha;
      for (let i = 0; i < len; i++) {
        lp += alpha * (channelData[i] - lp);
        this.filteredBlock[i] = lp;
      }
      this.lpState = lp;
    } else {
      this.filteredBlock.set(channelData);
    }

    const filtered = this.filteredBlock;
    let phase = this.resamplePhase;
    const step = this.step;

    while (phase <= len - 1) {
      let sample;
      if (phase < 0) {
        const frac = phase + 1;
        sample = this.prevFiltered + (filtered[0] - this.prevFiltered) * frac;
      } else {
        const idx = Math.floor(phase);
        const frac = phase - idx;
        const s0 = filtered[idx];
        const s1 = idx + 1 < len ? filtered[idx + 1] : s0;
        sample = s0 + (s1 - s0) * frac;
      }

      const clamped = sample < -1 ? -1 : sample > 1 ? 1 : sample;
      this.sumSq += clamped * clamped;
      const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      this.outView.setInt16(this.outOffset * 2, int16, true);
      this.outOffset++;

      if (this.outOffset >= this.targetChunkSamples) {
        const rms = Math.sqrt(this.sumSq / this.targetChunkSamples);
        const durationMs = (this.targetChunkSamples / this.outputRate) * 1000;
        const transferBuffer = this.outBuffer;

        this.port.postMessage(
          {
            pcm16: transferBuffer,
            rms,
            durationMs,
          },
          [transferBuffer]
        );

        this.outBuffer = new ArrayBuffer(this.targetChunkSamples * 2);
        this.outView = new DataView(this.outBuffer);
        this.outOffset = 0;
        this.sumSq = 0;
      }

      phase += step;
    }

    this.prevFiltered = filtered[len - 1];
    this.resamplePhase = phase - len;

    return true;
  }
}

registerProcessor('merit-pcm-capture-processor', MeritPcmCaptureProcessor);
