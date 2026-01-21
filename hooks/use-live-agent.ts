import { useState, useEffect, useRef, useCallback } from 'react';
import { ConnectionState, AgentConfig, AgentStatus } from '../types';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { base64ToUint8Array, convertFloat32ToInt16, arrayBufferToBase64 } from '../utils/audio-utils';
import { getWorkletUrl } from '../services/worklet-code';
import { SAMPLE_RATE, INPUT_SAMPLE_RATE } from '../constants';

export function useLiveAgent(
  config: AgentConfig, 
  externalStream: MediaStream | null, 
  isBlocked: boolean = false,
  enableInput: boolean = false, // New prop to control if agent hears the mic
  isGlobalMute: boolean = false // New prop to mute output globally
) {
  const [status, setStatus] = useState<AgentStatus>({
    state: ConnectionState.DISCONNECTED,
    isSpeaking: false,
    audioLevel: 0,
    frequencyData: new Array(16).fill(0),
    latestTranscript: '',
  });

  // Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyzerRef = useRef<AnalyserNode | null>(null);
  const inputProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const currentSessionRef = useRef<any>(null);
  const isMounted = useRef(true);
  
  // Audio state refs
  const speakTimeoutRef = useRef<any>(null);
  const isSpeakingRef = useRef(false);
  
  // Transcript accumulation refs
  const currentTranscriptRef = useRef('');
  const turnCompleteRef = useRef(false);
  
  // Ref for blocking logic
  const isBlockedRef = useRef(isBlocked);
  const enableInputRef = useRef(enableInput);
  
  // Sync refs
  useEffect(() => {
    isBlockedRef.current = isBlocked;
    enableInputRef.current = enableInput;
    
    // HARD MUTE LOGIC (Output):
    if (gainNodeRef.current && audioContextRef.current) {
        // If blocked OR globally muted, immediate cut to 0. If unblocked, smooth ramp up.
        // We mute gain but do not stop the "isSpeaking" logic if only isGlobalMute is true.
        const targetGain = (isBlocked || isGlobalMute) ? 0 : config.volume;
        const rampTime = (isBlocked || isGlobalMute) ? 0.01 : 0.2; 
        gainNodeRef.current.gain.setTargetAtTime(targetGain, audioContextRef.current.currentTime, rampTime);
    }
    
    // If blocked, force stop speaking state (because we ignore incoming audio in 'onmessage')
    if (isBlocked && isSpeakingRef.current) {
        isSpeakingRef.current = false;
        setStatus(prev => ({ ...prev, isSpeaking: false }));
        if (speakTimeoutRef.current) clearTimeout(speakTimeoutRef.current);
    }
  }, [isBlocked, config.volume, enableInput, isGlobalMute]);

  // Initialize Audio Context & Worklet
  const initAudio = useCallback(async () => {
    if (!audioContextRef.current) {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: SAMPLE_RATE,
      });
      audioContextRef.current = ctx;

      const workletUrl = getWorkletUrl();
      await ctx.audioWorklet.addModule(workletUrl);
      URL.revokeObjectURL(workletUrl);

      const workletNode = new AudioWorkletNode(ctx, 'stream-processor');
      const gainNode = ctx.createGain();
      const analyzer = ctx.createAnalyser();
      
      analyzer.fftSize = 256; 
      analyzer.smoothingTimeConstant = 0.5;
      gainNode.gain.value = config.volume;

      workletNode.connect(gainNode);
      gainNode.connect(analyzer);
      analyzer.connect(ctx.destination);

      workletNodeRef.current = workletNode;
      gainNodeRef.current = gainNode;
      analyzerRef.current = analyzer;
    }

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }
  }, [config.volume]);

  // Handle Input (Mic)
  const connectInput = useCallback(async (stream: MediaStream) => {
    if (!audioContextRef.current || !currentSessionRef.current) return;
    
    try {
      inputProcessorRef.current?.disconnect();
      inputSourceRef.current?.disconnect();

      const source = audioContextRef.current.createMediaStreamSource(stream);
      const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        // INPUT GATE: Only send audio if enableInput is true.
        // This effectively makes the agent "deaf" unless we explicitly want it to listen.
        if (!currentSessionRef.current || !enableInputRef.current) return;

        const inputData = e.inputBuffer.getChannelData(0);
        const pcm16 = convertFloat32ToInt16(inputData);
        const base64 = arrayBufferToBase64(pcm16.buffer);

        if (sessionPromiseRef.current) {
            sessionPromiseRef.current.then(session => {
                session.sendRealtimeInput({
                    media: {
                        mimeType: 'audio/pcm;rate=' + audioContextRef.current?.sampleRate,
                        data: base64
                    }
                });
            });
        }
      };

      source.connect(processor);
      processor.connect(audioContextRef.current.destination);

      inputSourceRef.current = source;
      inputProcessorRef.current = processor;

      // Video Handling (Vision)
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
        
        if (!videoElRef.current) {
            videoElRef.current = document.createElement('video');
            videoElRef.current.muted = true;
            videoElRef.current.playsInline = true;
        }
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play().catch(e => console.error("Video play error:", e));

        if (!videoCanvasRef.current) {
            videoCanvasRef.current = document.createElement('canvas');
            videoCanvasRef.current.width = 640;
            videoCanvasRef.current.height = 480;
        }
        
        videoIntervalRef.current = window.setInterval(() => {
            // Only send vision if input is enabled
            if (!enableInputRef.current) return;

            const canvas = videoCanvasRef.current;
            const video = videoElRef.current;
            if (canvas && video && video.readyState >= 2 && sessionPromiseRef.current) {
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    const base64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
                    
                    sessionPromiseRef.current.then(session => {
                        session.sendRealtimeInput({
                            media: {
                                mimeType: 'image/jpeg',
                                data: base64
                            }
                        });
                    });
                }
            }
        }, 1000); 
      }

    } catch (err) {
      console.error("Input Connection Error:", err);
    }
  }, []);

  const disconnectInput = useCallback(() => {
    inputProcessorRef.current?.disconnect();
    inputSourceRef.current?.disconnect();
    if (videoIntervalRef.current) {
        clearInterval(videoIntervalRef.current);
        videoIntervalRef.current = null;
    }
    if (videoElRef.current) {
        videoElRef.current.pause();
        videoElRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (status.state === ConnectionState.CONNECTED && externalStream) {
        connectInput(externalStream);
    } else {
        disconnectInput();
    }
  }, [externalStream, status.state, connectInput, disconnectInput]);

  const connect = useCallback(async () => {
    if (status.state === ConnectionState.CONNECTED || status.state === ConnectionState.CONNECTING) return;
    
    try {
      setStatus(prev => ({ ...prev, state: ConnectionState.CONNECTING }));
      await initAudio();

      currentTranscriptRef.current = '';
      turnCompleteRef.current = false;

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const temperature = (config.chaosLevel || 0) / 100; // Normalized 0-1

      // Config update: Moved generation params to root
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voiceName } },
          },
          systemInstruction: config.systemInstruction,
          outputAudioTranscription: {}, 
          // Root level generation config
          temperature: temperature,
          candidateCount: 1,
        },
        callbacks: {
          onopen: () => {
            console.log(`Agent ${config.name} connected`);
            setStatus(prev => ({ ...prev, state: ConnectionState.CONNECTED }));
          },
          onmessage: (msg: LiveServerMessage) => {
            // Audio Handling
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            const textData = msg.serverContent?.outputTranscription?.text || msg.serverContent?.modelTurn?.parts?.[0]?.text;

            if (turnCompleteRef.current && (audioData || textData)) {
                 currentTranscriptRef.current = '';
                 turnCompleteRef.current = false;
                 setStatus(prev => ({ ...prev, latestTranscript: '' }));
            }

            if (audioData && workletNodeRef.current) {
               // STRICT: If blocked, ignore audio data completely. 
               // NOTE: isGlobalMute does NOT block the worklet write, so 'isSpeaking' visualization continues,
               // but the gain is 0 so it's silent.
               if (!isBlockedRef.current) {
                   const uint8 = base64ToUint8Array(audioData);
                   const int16 = new Int16Array(uint8.buffer);
                   const float32 = new Float32Array(int16.length);
                   for(let i=0; i<int16.length; i++) {
                     float32[i] = int16[i] / 32768.0;
                   }
                   workletNodeRef.current.port.postMessage({ command: 'write', buffer: float32 });
                   
                   // Update State
                   isSpeakingRef.current = true;
                   setStatus(prev => ({ ...prev, isSpeaking: true }));
                   
                   // Debounce: Wait 1.0 seconds of silence before declaring "Done"
                   if (speakTimeoutRef.current) clearTimeout(speakTimeoutRef.current);
                   speakTimeoutRef.current = setTimeout(() => {
                       isSpeakingRef.current = false;
                       setStatus(prev => ({ ...prev, isSpeaking: false }));
                   }, 1000); 
               }
            }

            if (textData) {
                currentTranscriptRef.current += textData;
                setStatus(prev => ({ ...prev, latestTranscript: currentTranscriptRef.current }));
            }

            if (msg.serverContent?.turnComplete) {
                turnCompleteRef.current = true;
            }
          },
          onclose: () => {
            console.log(`Agent ${config.name} disconnected`);
            setStatus(prev => ({ ...prev, state: ConnectionState.DISCONNECTED }));
          },
          onerror: (err) => {
            console.error(`Agent ${config.name} error`, err);
            setStatus(prev => ({ ...prev, state: ConnectionState.ERROR }));
          }
        }
      });

      sessionPromiseRef.current = sessionPromise;
      const session = await sessionPromise;
      currentSessionRef.current = session;

      if (externalStream) {
          connectInput(externalStream);
      }

    } catch (e) {
      console.error(e);
      setStatus(prev => ({ ...prev, state: ConnectionState.ERROR }));
    }
  }, [config, initAudio, externalStream, connectInput, status.state]);

  const disconnect = useCallback(async () => {
    currentSessionRef.current = null;
    disconnectInput();
    if (workletNodeRef.current) {
        workletNodeRef.current.port.postMessage({ command: 'clear' });
    }
    setStatus(prev => ({ ...prev, state: ConnectionState.DISCONNECTED, isSpeaking: false, latestTranscript: '' }));
  }, [disconnectInput]);

  const sendTextMessage = useCallback(async (text: string) => {
    if (!currentSessionRef.current) return;
    const session = currentSessionRef.current;
    try {
        if (typeof (session as any).send === 'function') {
            await (session as any).send({
                clientContent: {
                    turns: [{ role: 'user', parts: [{ text }] }],
                    turnComplete: true
                }
            });
        }
    } catch(e) {
        console.error("Failed to send text message", e);
    }
  }, []);

  // Audio Analyzer Loop
  useEffect(() => {
    let animationFrame: number;
    const updateLevel = () => {
      if (analyzerRef.current && status.state === ConnectionState.CONNECTED) {
        const binCount = analyzerRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(binCount);
        analyzerRef.current.getByteFrequencyData(dataArray);
        
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(sum / dataArray.length);
        const normalized = Math.min(1, rms / 128); 
        
        // If blocked, force visualization to 0
        const finalLevel = isBlockedRef.current ? 0 : normalized;

        const bands = 16;
        const freqData: number[] = [];
        const samplesPerBand = Math.floor(binCount / bands);
        
        for (let i = 0; i < bands; i++) {
            let bandSum = 0;
            for (let j = 0; j < samplesPerBand; j++) {
                bandSum += dataArray[i * samplesPerBand + j];
            }
            freqData.push(isBlockedRef.current ? 0 : Math.min(1, (bandSum / samplesPerBand) / 255));
        }

        setStatus(prev => ({ 
            ...prev, 
            audioLevel: finalLevel,
            frequencyData: freqData
        }));
      } else {
        setStatus(prev => ({ 
            ...prev, 
            audioLevel: Math.max(0, prev.audioLevel * 0.9),
            frequencyData: prev.frequencyData.map(v => Math.max(0, v * 0.9))
        }));
      }
      animationFrame = requestAnimationFrame(updateLevel);
    };
    updateLevel();
    return () => cancelAnimationFrame(animationFrame);
  }, [status.state]);

  // Volume / Blocking updates
  useEffect(() => {
    if (gainNodeRef.current) {
        const targetGain = (isBlocked || isGlobalMute) ? 0 : config.volume;
        gainNodeRef.current.gain.setTargetAtTime(targetGain, audioContextRef.current?.currentTime || 0, 0.1);
    }
  }, [config.volume, isBlocked, isGlobalMute]);

  useEffect(() => {
    return () => {
      isMounted.current = false;
      disconnect();
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []);

  return { status, connect, disconnect, sendTextMessage };
}