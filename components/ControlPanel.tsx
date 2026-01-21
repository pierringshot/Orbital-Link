import React, { useRef } from 'react';
import { AgentConfig, AgentStatus, ConnectionState, ChatMessage } from '../types';
import { PREBUILT_VOICES, AGENT_COLORS } from '../constants';
import { Settings, Volume2, VolumeX, Plus, Trash2, Power, Download, Upload, Mic, Camera, Flame, Zap } from 'lucide-react';

interface ControlPanelProps {
  agents: AgentConfig[];
  selectedAgentId: string | null;
  agentStatuses: Record<string, AgentStatus>;
  isMicActive: boolean;
  isCameraActive: boolean;
  isGlobalMute: boolean;
  messages: ChatMessage[];
  onSelectAgent: (id: string) => void;
  onUpdateAgent: (id: string, updates: Partial<AgentConfig>) => void;
  onAddAgent: () => void;
  onRemoveAgent: (id: string) => void;
  onToggleConnection: (id: string) => void;
  onToggleGlobalMic: (active: boolean) => void;
  onToggleCamera: () => void;
  onToggleGlobalMute: () => void;
  onLoadConfig: (agents: AgentConfig[]) => void;
  onKickstart: () => void; 
}

const ControlPanel: React.FC<ControlPanelProps> = ({
  agents,
  selectedAgentId,
  agentStatuses,
  isMicActive,
  isCameraActive,
  isGlobalMute,
  messages,
  onSelectAgent,
  onUpdateAgent,
  onAddAgent,
  onRemoveAgent,
  onToggleConnection,
  onToggleGlobalMic,
  onToggleCamera,
  onToggleGlobalMute,
  onLoadConfig,
  onKickstart
}) => {
  const selectedAgent = agents.find(a => a.id === selectedAgentId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveConfig = () => {
    const data = JSON.stringify(agents, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orbital-link-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadConfig = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const loadedAgents = JSON.parse(event.target?.result as string);
          if (Array.isArray(loadedAgents)) {
            onLoadConfig(loadedAgents);
          }
        } catch (err) {
          console.error("Failed to load config", err);
          alert("Invalid configuration file.");
        }
      };
      reader.readAsText(file);
    }
  };

  // Check if any agent is connected to enable Kickstart
  const anyConnected = agents.some(a => agentStatuses[a.id]?.state === ConnectionState.CONNECTED);
  
  // Filter messages for selected agent
  const agentMessages = messages.filter(m => m.speakerId === selectedAgentId).slice(-20); // Last 20 messages

  return (
    <div className="fixed bottom-0 left-0 right-0 h-auto md:h-1/3 bg-slate-950/90 border-t border-slate-800 backdrop-blur-xl p-4 md:p-6 flex flex-col md:flex-row gap-6 overflow-hidden z-50">
      
      {/* Mobile / Global Controls Bar (Always Visible) */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-cyan-500 via-fuchsia-500 to-amber-500 opacity-20" />

      {/* Global Buttons (Center) */}
      <div className="absolute -top-14 left-1/2 -translate-x-1/2 md:top-auto md:bottom-6 md:left-auto md:right-6 md:translate-x-0 z-50 flex gap-4 items-end">
        {/* Global Mute */}
        <button
            onClick={onToggleGlobalMute}
            className={`
                hidden md:flex h-12 w-12 rounded-full items-center justify-center border-2 transition-all duration-200
                ${isGlobalMute
                    ? 'bg-red-900/50 border-red-500 text-red-400' 
                    : 'bg-slate-800 border-slate-600 text-slate-400 hover:text-white hover:bg-slate-700'
                }
            `}
            title="Mute All Agents"
        >
            {isGlobalMute ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>

        {/* Kickstart Conversation Button */}
        <button
            onClick={onKickstart}
            disabled={!anyConnected}
            className={`
                hidden md:flex h-12 w-12 rounded-full items-center justify-center border-2 transition-all duration-200
                ${anyConnected
                    ? 'bg-amber-600 border-amber-400 hover:bg-amber-500 shadow-[0_0_20px_rgba(245,158,11,0.6)] cursor-pointer' 
                    : 'bg-slate-800 border-slate-600 opacity-50 cursor-not-allowed'
                }
            `}
            title="KICKSTART CONVERSATION (Throw a topic)"
        >
            <Zap size={20} className={anyConnected ? "text-white fill-white" : "text-slate-400"} />
        </button>

        {/* Camera Toggle */}
        <button
            onClick={onToggleCamera}
            className={`
                h-12 w-12 md:h-14 md:w-14 rounded-full flex items-center justify-center border-2 transition-all duration-200
                ${isCameraActive 
                    ? 'bg-fuchsia-600 border-fuchsia-400 shadow-[0_0_20px_rgba(192,38,211,0.6)]' 
                    : 'bg-slate-800 border-slate-600 hover:border-fuchsia-400 hover:bg-slate-700'
                }
            `}
            title="Toggle Vision"
        >
            <Camera size={20} className={isCameraActive ? "text-white" : "text-slate-400"} />
        </button>

        {/* Mic Toggle */}
        <button
            onMouseDown={() => onToggleGlobalMic(true)}
            onMouseUp={() => onToggleGlobalMic(false)}
            onTouchStart={() => onToggleGlobalMic(true)}
            onTouchEnd={() => onToggleGlobalMic(false)}
            className={`
                h-20 w-20 md:h-24 md:w-24 rounded-full flex items-center justify-center border-4 shadow-[0_0_40px_rgba(0,0,0,0.5)] transition-all duration-200
                ${isMicActive 
                    ? 'bg-red-600 border-red-400 scale-110 shadow-[0_0_50px_rgba(220,38,38,0.6)] animate-pulse' 
                    : 'bg-slate-800 border-slate-600 hover:border-cyan-400 hover:bg-slate-700'
                }
            `}
        >
            <Mic size={32} className={isMicActive ? "text-white" : "text-slate-400"} />
            <span className="absolute -bottom-8 text-[10px] font-mono font-bold tracking-widest text-slate-400 uppercase bg-black/50 px-2 py-1 rounded whitespace-nowrap">
                {isMicActive ? "INTERVENING" : "HOLD TO SPEAK"}
            </span>
        </button>
      </div>

      {/* Sidebar: List of Agents */}
      <div className="w-full md:w-1/4 flex flex-col gap-4 border-r-0 md:border-r border-slate-800 pr-0 md:pr-6 pb-20 md:pb-0 overflow-hidden">
        <div className="flex justify-between items-center text-slate-400 font-mono text-sm uppercase tracking-wider">
          <span>Agents</span>
          <div className="flex gap-2">
            <button onClick={handleSaveConfig} title="Save Config" className="hover:text-cyan-400 transition-colors"><Download size={16}/></button>
            <button onClick={() => fileInputRef.current?.click()} title="Load Config" className="hover:text-cyan-400 transition-colors"><Upload size={16}/></button>
            <input type="file" ref={fileInputRef} onChange={handleLoadConfig} className="hidden" accept=".json" />
            <div className="w-px h-4 bg-slate-700 mx-1"></div>
            <button onClick={onAddAgent} className="hover:text-cyan-400 transition-colors"><Plus size={18} /></button>
          </div>
        </div>
        
        <div className="flex flex-col gap-2 overflow-y-auto max-h-[150px] md:max-h-full">
          {agents.map(agent => {
            const status = agentStatuses[agent.id]?.state || ConnectionState.DISCONNECTED;
            let statusColor = "text-slate-600";
            if (status === ConnectionState.CONNECTED) statusColor = "text-green-500";
            if (status === ConnectionState.CONNECTING) statusColor = "text-amber-500";
            if (status === ConnectionState.ERROR) statusColor = "text-red-500";

            return (
            <div 
              key={agent.id}
              onClick={() => onSelectAgent(agent.id)}
              className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between ${
                selectedAgentId === agent.id 
                  ? 'bg-slate-800 border-cyan-500/50 shadow-[0_0_15px_rgba(6,182,212,0.1)]' 
                  : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex flex-col gap-1 overflow-hidden">
                <div className="flex items-center gap-3">
                    <div 
                    className="w-3 h-3 rounded-full flex-none" 
                    style={{ backgroundColor: agent.color }}
                    />
                    <span className="font-semibold text-sm truncate">{agent.name}</span>
                </div>
                {/* Connection Indicator Text */}
                <div className={`text-[9px] font-mono tracking-wider pl-6 ${statusColor}`}>
                    {status}
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                 <button 
                  onClick={(e) => { e.stopPropagation(); onToggleConnection(agent.id); }}
                  className={`p-1.5 rounded-md transition-colors ${
                    status === ConnectionState.CONNECTED 
                    ? 'text-green-400 hover:bg-slate-700' 
                    : 'text-slate-500 hover:text-white hover:bg-slate-700'
                  }`}
                >
                  <Power size={14} />
                </button>
              </div>
            </div>
          )})}
        </div>
      </div>

      {/* Main Content: Selected Agent Settings */}
      {selectedAgent && (
        <div className="hidden md:grid grid-cols-4 gap-6 flex-1 animate-fadeIn overflow-y-auto">
          {/* Column 1: Config */}
          <div className="flex flex-col gap-4">
             <div className="flex items-center gap-2 text-cyan-400 font-mono text-xs uppercase mb-2">
                <Settings size={14} />
                Identity
             </div>
             
             <div className="space-y-1">
                <label className="text-xs text-slate-500">Name</label>
                <input 
                  type="text" 
                  value={selectedAgent.name}
                  onChange={(e) => onUpdateAgent(selectedAgent.id, { name: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 focus:outline-none transition-colors"
                />
             </div>

             <div className="space-y-1">
                <label className="text-xs text-slate-500">Voice</label>
                <select 
                  value={selectedAgent.voiceName}
                  onChange={(e) => onUpdateAgent(selectedAgent.id, { voiceName: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 focus:outline-none"
                >
                  {PREBUILT_VOICES.map(voice => (
                    <option key={voice} value={voice}>{voice}</option>
                  ))}
                </select>
             </div>

             <div className="space-y-1">
                <label className="text-xs text-slate-500">Color</label>
                <div className="flex gap-2 flex-wrap">
                  {AGENT_COLORS.map(color => (
                    <button
                      key={color}
                      onClick={() => onUpdateAgent(selectedAgent.id, { color })}
                      className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 ${selectedAgent.color === color ? 'border-white' : 'border-transparent'}`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
             </div>
          </div>

          {/* Column 2: System Instruction */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-fuchsia-400 font-mono text-xs uppercase mb-2">
               <span>Persona</span>
            </div>
            <textarea 
              value={selectedAgent.systemInstruction}
              onChange={(e) => onUpdateAgent(selectedAgent.id, { systemInstruction: e.target.value })}
              className="flex-1 bg-slate-900 border border-slate-700 rounded p-3 text-sm font-mono text-slate-300 focus:border-fuchsia-500 focus:outline-none resize-none leading-relaxed h-full"
              placeholder="Define the agent's persona..."
            />
          </div>

          {/* Column 3: Controls */}
          <div className="flex flex-col gap-6 border-l border-slate-800 pl-4">
             <div className="w-full">
               <div className="flex justify-between items-center mb-2">
                 <span className="text-xs text-amber-500 font-mono uppercase">Chaos (Temp)</span>
                 <span className="text-xs text-amber-500 font-mono">{selectedAgent.chaosLevel ?? 0}%</span>
               </div>
               <div className="flex items-center gap-2">
                 <Flame size={16} className="text-amber-600" />
                 <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    step="1"
                    value={selectedAgent.chaosLevel ?? 0}
                    onChange={(e) => onUpdateAgent(selectedAgent.id, { chaosLevel: parseInt(e.target.value) })}
                    className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-amber-500 [&::-webkit-slider-thumb]:rounded-full"
                  />
               </div>
             </div>

             <div className="w-full">
               <span className="text-xs text-slate-500 uppercase tracking-widest mb-2 block">Voice Volume</span>
               <div className="flex items-center gap-3 w-full">
                  <Volume2 size={16} className="text-slate-400" />
                  <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.05"
                    value={selectedAgent.volume}
                    onChange={(e) => onUpdateAgent(selectedAgent.id, { volume: parseFloat(e.target.value) })}
                    className="w-full h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-cyan-500 [&::-webkit-slider-thumb]:rounded-full"
                  />
               </div>
             </div>

             <button 
                onClick={() => onRemoveAgent(selectedAgent.id)}
                className="flex items-center gap-2 text-red-500 hover:text-red-400 hover:bg-red-500/10 px-4 py-2 rounded-lg transition-colors text-sm w-full justify-center mt-auto"
             >
                <Trash2 size={16} />
                Delete Agent
             </button>
          </div>

          {/* Column 4: Interaction Logs */}
          <div className="flex flex-col gap-2 border-l border-slate-800 pl-4 h-full overflow-hidden">
             <div className="flex items-center gap-2 text-green-400 font-mono text-xs uppercase mb-2">
                <span>Recent Logs</span>
             </div>
             <div className="flex-1 bg-slate-900/50 rounded-lg p-2 overflow-y-auto text-[10px] font-mono space-y-2 border border-slate-800/50">
                {agentMessages.length === 0 && <div className="text-slate-600 italic p-2">No activity recorded...</div>}
                {agentMessages.map(msg => (
                    <div key={msg.id} className="border-l-2 border-slate-700 pl-2">
                        <div className="text-slate-500 mb-0.5">{new Date(msg.timestamp).toLocaleTimeString()}</div>
                        <div className="text-slate-300 leading-tight">{msg.text}</div>
                    </div>
                ))}
             </div>
          </div>
        </div>
      )}
      
      {!selectedAgent && (
         <div className="hidden md:flex flex-1 items-center justify-center text-slate-600 font-mono">
            Select an agent to configure
         </div>
      )}
    </div>
  );
};

export default ControlPanel;