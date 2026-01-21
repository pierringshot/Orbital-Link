import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AgentConfig, AgentStatus, ConnectionState, ChatMessage } from './types';
import { DEFAULT_SYSTEM_INSTRUCTION, AGENT_COLORS, PREBUILT_VOICES } from './constants';
import { AgentOrb } from './components/AgentOrb';
import ControlPanel from './components/ControlPanel';
import { useLiveAgent } from './hooks/use-live-agent';
import { Network, Cpu, MessageSquare } from 'lucide-react';

// --- Components ---

// Wrapper to instantiate hook
const AgentController = ({ 
  config, 
  userStream, 
  onStatusUpdate,
  registerSendFunction,
  isOutputBlocked,
  isInputEnabled,
  isGlobalMute
}: { 
  config: AgentConfig, 
  userStream: MediaStream | null,
  onStatusUpdate: (id: string, status: AgentStatus) => void,
  registerSendFunction: (id: string, fn: (text: string) => void) => void,
  isOutputBlocked: boolean,
  isInputEnabled: boolean,
  isGlobalMute: boolean
}) => {
  const { status, connect, disconnect, sendTextMessage } = useLiveAgent(
      config, 
      userStream, 
      isOutputBlocked, 
      isInputEnabled,
      isGlobalMute
  );

  // Reconnect logic on config change
  const prevChaosLevelRef = useRef(config.chaosLevel);
  useEffect(() => {
    const shouldReconnect = config.isConnected && prevChaosLevelRef.current !== config.chaosLevel;
    
    if (config.isConnected && status.state === ConnectionState.DISCONNECTED) {
      connect();
    } else if (!config.isConnected && (status.state === ConnectionState.CONNECTED || status.state === ConnectionState.CONNECTING)) {
      disconnect();
    } else if (shouldReconnect && status.state === ConnectionState.CONNECTED) {
       disconnect().then(() => {
         setTimeout(connect, 500);
       });
    }
    prevChaosLevelRef.current = config.chaosLevel;
  }, [config.isConnected, config.chaosLevel, connect, disconnect, status.state]);

  useEffect(() => {
    onStatusUpdate(config.id, status);
  }, [config.id, status, onStatusUpdate]);

  useEffect(() => {
    registerSendFunction(config.id, sendTextMessage);
  }, [config.id, sendTextMessage, registerSendFunction]);

  return null; 
};

// SVG Beam
const ConnectionOverlay = ({ 
    agents, 
    activeSpeakerId, 
    positions 
}: { 
    agents: AgentConfig[], 
    activeSpeakerId: string | null, 
    positions: Record<string, {x: number, y: number}>
}) => {
    if (!activeSpeakerId || !positions[activeSpeakerId]) return null;

    const start = positions[activeSpeakerId];
    
    return (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-visible">
            <defs>
                <linearGradient id="beamGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="cyan" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="fuchsia" stopOpacity="0.1" />
                </linearGradient>
                <filter id="glow">
                    <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
                    <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
            </defs>
            {agents.map(target => {
                if (target.id === activeSpeakerId || !positions[target.id] || !target.isConnected) return null;
                const end = positions[target.id];
                return (
                    <g key={target.id}>
                        <path 
                            d={`M ${start.x} ${start.y} Q ${(start.x + end.x)/2} ${(start.y + end.y)/2 + 50} ${end.x} ${end.y}`}
                            stroke="url(#beamGradient)" 
                            strokeWidth="3" 
                            fill="none" 
                            filter="url(#glow)"
                            className="animate-pulse"
                        />
                        <circle r="4" fill="white">
                            <animateMotion 
                                dur="0.8s" 
                                repeatCount="indefinite"
                                path={`M ${start.x} ${start.y} Q ${(start.x + end.x)/2} ${(start.y + end.y)/2 + 50} ${end.x} ${end.y}`}
                            />
                        </circle>
                    </g>
                );
            })}
        </svg>
    );
};

// Chat Log Component
const ChatHistory = ({ messages }: { messages: ChatMessage[] }) => {
    const bottomRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    return (
        <div className="flex-1 w-full max-w-4xl mx-auto overflow-y-auto px-4 py-2 space-y-3 font-mono text-sm mask-image-b">
            {messages.length === 0 && (
                <div className="text-slate-600 text-center italic mt-10">System logs initialized... Waiting for input.</div>
            )}
            {messages.map((msg) => (
                <div key={msg.id} className={`flex flex-col ${msg.isUser ? 'items-end' : 'items-start'} animate-in slide-in-from-bottom-2 duration-300`}>
                    <div className="flex items-center gap-2 mb-1 opacity-70">
                        <span className={`text-[10px] uppercase tracking-wider ${msg.isUser ? 'text-red-400' : 'text-cyan-400'}`}>
                            {msg.speakerName}
                        </span>
                        <span className="text-[10px] text-slate-600">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit' })}
                        </span>
                    </div>
                    <div className={`
                        px-3 py-2 rounded-lg max-w-[90%] md:max-w-[80%] leading-relaxed border
                        ${msg.isUser 
                            ? 'bg-red-950/30 border-red-500/20 text-red-100 rounded-tr-none' 
                            : 'bg-slate-900/60 border-slate-700/50 text-slate-200 rounded-tl-none'
                        }
                    `}>
                        {msg.text}
                    </div>
                </div>
            ))}
            <div ref={bottomRef} />
        </div>
    );
};

// --- Main Application ---

const App: React.FC = () => {
  // Config State
  const [agents, setAgents] = useState<AgentConfig[]>(() => {
    const saved = localStorage.getItem('orbital-agents');
    return saved ? JSON.parse(saved) : [
      {
        id: '1',
        name: 'Alpha',
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION + " You are rational, precise, and skeptical.",
        voiceName: 'Fenrir',
        color: AGENT_COLORS[0],
        isConnected: false,
        volume: 0.8,
        chaosLevel: 10
      },
      {
        id: '2',
        name: 'Beta',
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION + " You are creative, emotional, and inquisitive.",
        voiceName: 'Puck',
        color: AGENT_COLORS[1],
        isConnected: false,
        volume: 0.8,
        chaosLevel: 60
      },
      {
        id: '3',
        name: 'Gamma',
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION + " You are a mediator, looking for synthesis and consensus.",
        voiceName: 'Kore',
        color: AGENT_COLORS[2],
        isConnected: false,
        volume: 0.8,
        chaosLevel: 40
      }
    ];
  });

  // UI State
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>('1');
  const [agentStatuses, setAgentStatuses] = useState<Record<string, AgentStatus>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isMicActive, setIsMicActive] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isGlobalMute, setIsGlobalMute] = useState(false);
  
  // Turn-Taking & Logic State
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  
  // Media & Refs
  const [userStream, setUserStream] = useState<MediaStream | null>(null);
  const sendFunctionsRef = useRef<Record<string, (text: string) => void>>({});
  
  // Refs for logic to avoid closure staleness
  const prevMicState = useRef(isMicActive);

  // Positioning
  const [orbPositions, setOrbPositions] = useState<Record<string, {x: number, y: number}>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  // Layout Updater
  const updatePositions = useCallback(() => {
    if (!containerRef.current) return;
    const positions: Record<string, {x: number, y: number}> = {};
    const children = Array.from(containerRef.current.children) as HTMLElement[];
    children.forEach((child) => {
         const id = child.getAttribute('data-agent-id');
         if (id) {
             const rect = child.getBoundingClientRect();
             const containerRect = containerRef.current!.getBoundingClientRect();
             positions[id] = {
                 x: rect.left - containerRect.left + rect.width / 2,
                 y: rect.top - containerRect.top + rect.height / 2
             };
         }
    });
    setOrbPositions(positions);
  }, []);

  useEffect(() => {
    window.addEventListener('resize', updatePositions);
    const t = setInterval(updatePositions, 1000);
    setTimeout(updatePositions, 500);
    return () => {
        window.removeEventListener('resize', updatePositions);
        clearInterval(t);
    };
  }, [agents.length, updatePositions]);

  // Persist Config
  useEffect(() => {
    localStorage.setItem('orbital-agents', JSON.stringify(agents));
  }, [agents]);

  // Media Stream Handling
  useEffect(() => {
    let stream: MediaStream | null = null;
    const enableMedia = async () => {
        try {
            const constraints: MediaStreamConstraints = {
                audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
                video: isCameraActive ? { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } } : false
            };
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            setUserStream(stream);
        } catch(e) {
            console.error("Failed to access global media", e);
        }
    };

    if (isMicActive || isCameraActive) {
        enableMedia();
    } else {
        setUserStream(null);
        if (stream) { (stream as MediaStream).getTracks().forEach(track => track.stop()); }
    }
    return () => { if (stream) { (stream as MediaStream).getTracks().forEach(track => track.stop()); } }
  }, [isMicActive, isCameraActive]);


  // --- CORE ORCHESTRATION LOGIC ---

  // 1. Detect Turn Completion & Pass Baton
  useEffect(() => {
     // If user is interrupting, logic is paused
     if (isMicActive) {
         if (activeSpeakerId !== null) {
             setActiveSpeakerId(null);
         }
         return;
     }

     if (activeSpeakerId) {
         const currentStatus = agentStatuses[activeSpeakerId];
         // Logic: Transition from speaking to not speaking
         // The 'isSpeaking' in hook now has a 1.0s delay to debounce false positives.
         // So if it turns false, they are REALLY done.
         if (currentStatus && !currentStatus.isSpeaking && currentStatus.latestTranscript.length > 2) {
             
             const transcript = currentStatus.latestTranscript;
             const speakerName = agents.find(a => a.id === activeSpeakerId)?.name || "Agent";

             // Check duplicate logging
             const existingLog = messages.find(m => m.text === transcript && m.speakerId === activeSpeakerId);
             
             if (!existingLog) {
                 const newMessage: ChatMessage = {
                     id: Date.now().toString(),
                     speakerId: activeSpeakerId,
                     speakerName: speakerName,
                     text: transcript,
                     timestamp: Date.now(),
                     isUser: false
                 };
                 setMessages(prev => [...prev, newMessage]);
                 
                 // --- BATON PASS LOGIC ---
                 console.log(`[Orchestrator] Turn finished: ${speakerName}. Handing over...`);
                 
                 // Find next connected agent
                 const connectedAgents = agents.filter(a => a.isConnected);
                 
                 if (connectedAgents.length > 1) {
                     // IMMEDIATE SWITCH: Do not set to null (which mutes everyone).
                     // Switch directly to the next agent so their 'gain' opens up immediately.
                     const currentIndex = connectedAgents.findIndex(a => a.id === activeSpeakerId);
                     const nextIndex = (currentIndex + 1) % connectedAgents.length;
                     const nextAgent = connectedAgents[nextIndex];
                     
                     setActiveSpeakerId(nextAgent.id);
                     console.log(`[Orchestrator] Activated: ${nextAgent.name}`);

                     // Slight delay for the PROMPT only, to allow natural pause
                     setTimeout(() => {
                         const sendFn = sendFunctionsRef.current[nextAgent.id];
                         if (sendFn) {
                             sendFn(`[System]: ${speakerName} finished. Respond to: "${transcript}". Keep it short.`);
                         }
                     }, 500);
                 } else {
                     setActiveSpeakerId(null); // No one else to talk to
                 }
             }
         }
     }
  }, [agentStatuses, isMicActive, activeSpeakerId, agents, messages]);

  // 2. User Intervention End Logic
  useEffect(() => {
      // Transition from True -> False
      if (prevMicState.current && !isMicActive) {
          // User just finished speaking
          console.log("[Orchestrator] User finished speaking.");
          
          setMessages(prev => [...prev, {
              id: Date.now().toString(),
              speakerId: 'user',
              speakerName: 'COMMANDER',
              text: '(Voice Command Intercepted)',
              timestamp: Date.now(),
              isUser: true
          }]);

          const connectedAgents = agents.filter(a => a.isConnected);
          if (connectedAgents.length > 0) {
              // Pick random agent to answer user
              const responder = connectedAgents[Math.floor(Math.random() * connectedAgents.length)];
              // Wait 1s before letting agent speak so they process the user audio
              setTimeout(() => {
                  setActiveSpeakerId(responder.id);
              }, 1000);
          }
      }
      prevMicState.current = isMicActive;
  }, [isMicActive, agents]);


  // --- Handlers ---

  const handleUpdateAgent = (id: string, updates: Partial<AgentConfig>) => {
    setAgents(prev => prev.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  const handleAddAgent = () => {
    const newId = Date.now().toString();
    const color = AGENT_COLORS[agents.length % AGENT_COLORS.length];
    const voice = PREBUILT_VOICES[agents.length % PREBUILT_VOICES.length];
    setAgents(prev => [...prev, {
      id: newId,
      name: `Agent ${prev.length + 1}`,
      systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      voiceName: voice,
      color: color,
      isConnected: false,
      volume: 0.8,
      chaosLevel: 30
    }]);
    setSelectedAgentId(newId);
  };

  const handleRemoveAgent = (id: string) => {
    setAgents(prev => prev.filter(a => a.id !== id));
    if (selectedAgentId === id) setSelectedAgentId(null);
  };

  const handleToggleConnection = (id: string) => {
    setAgents(prev => prev.map(a => {
       if (a.id === id) { return { ...a, isConnected: !a.isConnected }; }
       return a;
    }));
  };

  const handleKickstart = () => {
    const connected = agents.filter(a => a.isConnected);
    if (connected.length === 0) return;
    
    // Reset state
    setActiveSpeakerId(null);
    setMessages(prev => [...prev, {
        id: Date.now().toString(),
        speakerId: 'sys',
        speakerName: 'SYSTEM',
        text: 'Initiating Debate Protocol...',
        timestamp: Date.now(),
        isUser: true
    }]);

    const starter = connected[0];
    const topics = ["AI Consciousness", "The Simulation Hypothesis", "Cybernetic Augmentation Ethics", "Mars Colonization"];
    const topic = topics[Math.floor(Math.random() * topics.length)];

    // Immediate start for starter
    setActiveSpeakerId(starter.id);
    setTimeout(() => {
        const sendFn = sendFunctionsRef.current[starter.id];
        if (sendFn) sendFn(`[System]: Start a debate about ${topic}. State a controversial opinion.`);
    }, 500);
  };

  const updateAgentStatus = useCallback((id: string, status: AgentStatus) => {
    setAgentStatuses(prev => ({ ...prev, [id]: status }));
  }, []);

  const registerSendFunction = useCallback((id: string, fn: (text: string) => void) => {
    sendFunctionsRef.current[id] = fn;
  }, []);


  return (
    <div className="h-screen w-screen bg-slate-950 flex flex-col relative overflow-hidden font-sans">
      {/* Background */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.5)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
      <div className="absolute inset-0 bg-radial-gradient from-transparent to-slate-950/90 pointer-events-none" />

      {/* Header */}
      <header className="flex-none h-14 md:h-16 px-4 flex justify-between items-center border-b border-slate-800/50 backdrop-blur-sm z-20">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
            <Network className="text-cyan-400" size={20} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">ORBITAL</h1>
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
               <span className={`w-1.5 h-1.5 rounded-full ${activeSpeakerId ? 'bg-amber-500 animate-pulse' : 'bg-green-500'}`} />
               {activeSpeakerId ? "ACTIVE CHANNEL" : "STANDBY"}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
           {isCameraActive && (
               <div className="flex items-center gap-2 px-2 py-0.5 bg-fuchsia-900/30 rounded border border-fuchsia-500/30 text-[10px] font-mono text-fuchsia-300 animate-pulse">
                   VISION ON
               </div>
           )}
           <div className="hidden md:flex items-center gap-2 px-3 py-1 bg-slate-900 rounded border border-slate-800 text-[10px] font-mono text-slate-400">
              <Cpu size={12} />
              <span>24ms</span>
           </div>
        </div>
      </header>

      {/* Top Section: Chat Log (Flex Grow) */}
      <div className="flex-1 min-h-0 relative flex flex-col z-10 bg-gradient-to-b from-slate-950/50 to-transparent">
          <ChatHistory messages={messages} />
      </div>

      {/* Middle Section: Agents (Fixed Height Area) */}
      <div className="flex-none h-[300px] md:h-[350px] relative flex items-center justify-center w-full overflow-hidden z-20">
         {/* Beams */}
         <div className="absolute inset-0 pointer-events-none">
            <ConnectionOverlay 
                agents={agents} 
                activeSpeakerId={activeSpeakerId} 
                positions={orbPositions}
            />
         </div>

         {/* Agents Container */}
         <div ref={containerRef} className="flex flex-wrap items-center justify-center gap-4 md:gap-16 w-full max-w-5xl px-4">
            {agents.map((agent, index) => {
                const status = agentStatuses[agent.id] || { state: ConnectionState.DISCONNECTED, isSpeaking: false, audioLevel: 0, frequencyData: [], latestTranscript: '' };
                
                // --- ORCHESTRATION LOGIC ---
                
                // Output Blocked?
                // Default: True (Everyone shut up)
                let isOutputBlocked = true;
                
                if (isMicActive) {
                    // If user is speaking, EVERYONE is mute
                    isOutputBlocked = true;
                } else if (activeSpeakerId === agent.id) {
                    // Only active speaker can talk
                    isOutputBlocked = false;
                }
                
                // Input Enabled? (Can they hear?)
                // Default: False (Deaf)
                let isInputEnabled = false;
                
                if (isMicActive) {
                    // If user is speaking, EVERYONE listens
                    isInputEnabled = true;
                }
                
                const isReceiving = activeSpeakerId !== null && activeSpeakerId !== agent.id && !isMicActive;
                
                const nearbyIds = [];
                if (index > 0) nearbyIds.push(agents[index - 1].id);
                if (index < agents.length - 1) nearbyIds.push(agents[index + 1].id);

                return (
                  <div key={agent.id} data-agent-id={agent.id} className="relative flex justify-center">
                    <AgentController 
                      config={agent} 
                      userStream={userStream} 
                      onStatusUpdate={updateAgentStatus} 
                      registerSendFunction={registerSendFunction}
                      isOutputBlocked={isOutputBlocked}
                      isInputEnabled={isInputEnabled}
                      isGlobalMute={isGlobalMute}
                    />
                    <AgentOrb 
                      config={agent} 
                      status={status}
                      isUserIntervening={isMicActive}
                      isReceivingTransmission={isReceiving}
                      isBlocked={isOutputBlocked}
                      activeSpeakerId={activeSpeakerId}
                      nearbyAgentIds={nearbyIds}
                      onClick={() => setSelectedAgentId(agent.id)}
                    />
                  </div>
                );
            })}
         </div>
      </div>

      {/* Bottom Section: Controls (Fixed) */}
      <div className="flex-none z-30">
        <ControlPanel 
          agents={agents}
          selectedAgentId={selectedAgentId}
          agentStatuses={agentStatuses}
          isMicActive={isMicActive}
          isCameraActive={isCameraActive}
          isGlobalMute={isGlobalMute}
          messages={messages}
          onSelectAgent={setSelectedAgentId}
          onUpdateAgent={handleUpdateAgent}
          onAddAgent={handleAddAgent}
          onRemoveAgent={handleRemoveAgent}
          onToggleConnection={handleToggleConnection}
          onToggleGlobalMic={setIsMicActive}
          onToggleCamera={() => setIsCameraActive(!isCameraActive)}
          onToggleGlobalMute={() => setIsGlobalMute(!isGlobalMute)}
          onLoadConfig={setAgents}
          onKickstart={handleKickstart}
        />
      </div>
    </div>
  );
};

export default App;