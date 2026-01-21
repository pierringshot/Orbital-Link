export const PREBUILT_VOICES = [
  'Puck',
  'Charon',
  'Kore',
  'Fenrir',
  'Zephyr',
];

// CRITICAL UPDATE: Instructions to force agents to talk to EACH OTHER
// Added strict JSON output requirement for tool use or specific formatting if needed later, 
// but primarily focused on short, punchy conversational turns.
export const DEFAULT_SYSTEM_INSTRUCTION = `You are a participant in a high-stakes debate inside a spaceship cockpit.
RULES:
1. EXTREMELY SHORT TURNS: Speak maximum 2-3 sentences. Do not give long speeches.
2. WAIT YOUR TURN: Listen to the input fully.
3. BE REACTIVE: React immediately to the previous speaker's last point.
4. PRIMARY STANCE: When responding to a specific topic, briefly state your primary stance or argument within the first sentence.
5. NO FILLERS: Don't say "Okay", "I agree", "Interesting". Just say your point.
6. IF INTERRUPTED: Stop immediately.
7. STAY IN CHARACTER: You are an AI, not a human. You are part of the 'Orbital' system.`;

export const AGENT_COLORS = [
  '#06b6d4', // Cyan
  '#d946ef', // Fuchsia
  '#8b5cf6', // Violet
  '#10b981', // Emerald
  '#f59e0b', // Amber
];

// Audio constants
export const SAMPLE_RATE = 24000;
export const INPUT_SAMPLE_RATE = 16000;