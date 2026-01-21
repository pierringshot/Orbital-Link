export interface AgentConfig {
  id: string;
  name: string;
  systemInstruction: string;
  voiceName: string;
  color: string;
  isConnected: boolean;
  volume: number; // 0-1
  chaosLevel: number; // 0-100, maps to temperature
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export interface AgentStatus {
  state: ConnectionState;
  isSpeaking: boolean;
  audioLevel: number; // For visualization 0-1
  frequencyData: number[]; // Spectrum data for visualization (normalized 0-1)
  latestTranscript: string; // Real-time subtitles
}

export interface AudioStreamConfig {
  sampleRate: number;
}

export interface ChatMessage {
  id: string;
  speakerId: string;
  speakerName: string;
  text: string;
  timestamp: number;
  isUser: boolean;
}