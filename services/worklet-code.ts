/**
 * This file exports the code string for the AudioWorkletProcessor.
 * We do this to avoid needing a separate file loader or public URL for the worklet.
 */

export const WORKLET_CODE = `
class StreamProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // Ring buffer parameters
    this.bufferSize = 96000; // ~4 seconds buffer at 24kHz
    this.buffer = new Float32Array(this.bufferSize);
    this.writeIndex = 0;
    this.readIndex = 0;
    this.samplesAvailable = 0;
    
    // Dynamic Jitter Buffer Configuration
    // Reduced base latency to ~80ms (2000 samples) to ensure short utterances play immediately
    this.baseLatency = 2000; 
    this.minBufferThreshold = this.baseLatency; 
    this.maxThreshold = 24000; // Cap at 1 second (24000 samples)
    
    this.isPlaying = false;
    this.underrunCount = 0;
    this.stableCount = 0; // Track blocks of stable playback
    
    this.port.onmessage = (e) => {
      const data = e.data;
      if (data.command === 'write') {
        this.write(data.buffer);
      } else if (data.command === 'clear') {
        this.clear();
      }
    };
  }

  write(inputBuffer) {
    const inputLen = inputBuffer.length;
    for (let i = 0; i < inputLen; i++) {
      this.buffer[this.writeIndex] = inputBuffer[i];
      this.writeIndex = (this.writeIndex + 1) % this.bufferSize;
    }
    this.samplesAvailable += inputLen;
    
    // Latency Cap Logic:
    // If buffer grows too large (e.g. network burst after silence), drop frames to catch up.
    // Threshold is set to 1.5 seconds OR 4x current minThreshold, allowing breathing room.
    const latencyCap = Math.max(36000, this.minBufferThreshold * 4);
    
    if (this.samplesAvailable > latencyCap) { 
        // Drop oldest samples to align with current threshold + 100ms safety margin
        const targetBuffer = this.minBufferThreshold + 2400; 
        const dropAmount = this.samplesAvailable - targetBuffer;
        if (dropAmount > 0) {
            this.readIndex = (this.readIndex + dropAmount) % this.bufferSize;
            this.samplesAvailable -= dropAmount;
        }
    }

    // State Transition: Buffering -> Playing
    if (!this.isPlaying && this.samplesAvailable >= this.minBufferThreshold) {
      this.isPlaying = true;
    }
  }

  clear() {
    this.writeIndex = 0;
    this.readIndex = 0;
    this.samplesAvailable = 0;
    this.isPlaying = false;
    this.minBufferThreshold = this.baseLatency; // Reset threshold on clear
    this.underrunCount = 0;
    this.stableCount = 0;
    this.buffer.fill(0); 
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    const channelCount = output.length;
    const outputLength = output[0].length;
    
    if (!this.isPlaying) {
      return true;
    }

    // Check for underrun (buffer empty)
    if (this.samplesAvailable < outputLength) {
      // Underrun occurred!
      this.isPlaying = false;
      this.underrunCount++;
      
      // Adapt: Increase buffer threshold to prevent future underruns
      // Add 100ms (2400 samples) per underrun, up to max
      const backoff = 2400;
      this.minBufferThreshold = Math.min(this.minBufferThreshold + backoff, this.maxThreshold);
      
      // Reset stability counter because we just failed
      this.stableCount = 0;
      
      return true; 
    }

    // Playback is stable for this block
    this.stableCount++;

    // Dynamic Optimization:
    // If playback has been stable for ~5 seconds (approx 1000 blocks at 24kHz/128),
    // try to gently reduce the threshold to lower latency.
    if (this.stableCount > 1000) {
        if (this.minBufferThreshold > this.baseLatency) {
             // Reduce threshold by 50ms (1200 samples)
             const reduction = 1200;
             this.minBufferThreshold = Math.max(this.baseLatency, this.minBufferThreshold - reduction);
        }
        this.stableCount = 0; // Reset counter to check again in another 5s
    }

    // Read from ring buffer into output channels
    for (let i = 0; i < outputLength; i++) {
      const sample = this.buffer[this.readIndex];
      for (let ch = 0; ch < channelCount; ch++) {
        output[ch][i] = sample;
      }
      this.readIndex = (this.readIndex + 1) % this.bufferSize;
    }

    this.samplesAvailable -= outputLength;

    return true;
  }
}

registerProcessor('stream-processor', StreamProcessor);
`;

export function getWorkletUrl() {
  const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
  return URL.createObjectURL(blob);
}