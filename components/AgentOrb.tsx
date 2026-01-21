import React, { useRef, useEffect } from 'react';
import { AgentConfig, AgentStatus, ConnectionState } from '../types';
import { Mic, Radio, Loader2, Activity, ZapOff, ArrowDownCircle, Lock } from 'lucide-react';

interface AgentOrbProps {
  config: AgentConfig;
  status: AgentStatus;
  isUserIntervening: boolean;
  isReceivingTransmission?: boolean;
  isBlocked?: boolean;
  activeSpeakerId?: string | null;
  nearbyAgentIds?: string[];
  onClick: () => void;
}

export const AgentOrb: React.FC<AgentOrbProps> = ({ 
  config, 
  status, 
  isUserIntervening, 
  isReceivingTransmission, 
  isBlocked,
  activeSpeakerId,
  nearbyAgentIds,
  onClick 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Sticky transcript logic - Show live text
  const displayTranscript = status.latestTranscript && status.latestTranscript.trim() !== '' 
      ? status.latestTranscript 
      : '';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let time = 0;
    
    const hexToRgb = (hex: string) => {
      const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
      return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      } : { r: 0, g: 0, b: 0 };
    };

    const rgb = hexToRgb(config.color);

    const render = () => {
      time += 0.01;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const opacityMultiplier = isBlocked ? 0.3 : 1.0;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const maxRadius = 70; // Slightly smaller for mobile fit
      const level = Math.pow(status.audioLevel, 1.5); 
      const pulse = level * 20;

      const isConnected = status.state === ConnectionState.CONNECTED;
      const isSpeaking = status.isSpeaking;
      const isConnecting = status.state === ConnectionState.CONNECTING;

      // 1. Grid Ring
      ctx.save();
      ctx.globalAlpha = opacityMultiplier;
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.1);
      ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.2)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 15]);
      ctx.beginPath();
      ctx.arc(0, 0, maxRadius + 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (isConnected) {
         // Spectrum
         const bars = 32;
         const step = (Math.PI * 2) / bars;
         const freqData = status.frequencyData || new Array(16).fill(0);
         
         ctx.save();
         ctx.globalAlpha = opacityMultiplier;
         ctx.translate(cx, cy);
         ctx.rotate(-time * 0.2);
         
         for (let i = 0; i < bars; i++) {
            const freqIndex = i % freqData.length;
            const freqValue = freqData[freqIndex];
            const angle = i * step;
            const barHeight = 4 + (freqValue * 50);
            const x1 = Math.cos(angle) * (maxRadius - 5);
            const y1 = Math.sin(angle) * (maxRadius - 5);
            const x2 = Math.cos(angle) * (maxRadius - 5 - barHeight);
            const y2 = Math.sin(angle) * (maxRadius - 5 - barHeight);

            ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${0.3 + freqValue})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
         }
         ctx.restore();

         // Center Logic
         if (!isSpeaking) {
             if (isUserIntervening) {
                // Mic Listening
                ctx.beginPath();
                ctx.arc(cx, cy, maxRadius - 20, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(239, 68, 68, 0.1)`; 
                ctx.strokeStyle = `rgba(239, 68, 68, 0.5)`;
                ctx.fill();
                ctx.stroke();
             } else if (isReceivingTransmission) {
                // Link Effect: Inward Absorption
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(time * 2); 
                ctx.beginPath();
                ctx.arc(0, 0, maxRadius - 10, 0, Math.PI * 2);
                ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.6)`;
                ctx.lineWidth = 2;
                ctx.setLineDash([2, 10]);
                ctx.stroke();
                ctx.restore();

                // Inner Glow
                ctx.beginPath();
                ctx.arc(cx, cy, maxRadius - 30, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.2)`;
                ctx.fill();
                
                // Core
                ctx.beginPath();
                ctx.arc(cx, cy, maxRadius - 40, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`;
                ctx.fill();

             } else {
                // Idle / Blocked
                ctx.globalAlpha = opacityMultiplier;
                ctx.beginPath();
                ctx.arc(cx, cy, maxRadius - 25, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.05)`;
                ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.1)`;
                ctx.fill();
                ctx.stroke();
             }
         } else {
             // SPEAKING
             // Core Pulse
             ctx.globalAlpha = 1.0;
             ctx.beginPath();
             ctx.arc(cx, cy, (maxRadius - 30) + pulse, 0, Math.PI * 2);
             ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${0.6 + level * 0.4})`;
             ctx.shadowBlur = 20;
             ctx.shadowColor = config.color;
             ctx.fill();
             ctx.shadowBlur = 0;
             
             // Bright Center
             ctx.beginPath();
             ctx.arc(cx, cy, (maxRadius - 50) + pulse * 0.5, 0, Math.PI * 2);
             ctx.fillStyle = '#ffffff';
             ctx.fill();
         }

      } else if (isConnecting) {
         ctx.save();
         ctx.translate(cx, cy);
         ctx.rotate(time * 8);
         ctx.strokeStyle = config.color;
         ctx.lineWidth = 3;
         ctx.setLineDash([15, 10]);
         ctx.beginPath();
         ctx.arc(0, 0, maxRadius - 10, 0, Math.PI * 2);
         ctx.stroke();
         ctx.restore();
      } else {
         ctx.beginPath();
         ctx.arc(cx, cy, maxRadius - 20, 0, Math.PI * 2);
         ctx.strokeStyle = '#334155';
         ctx.lineWidth = 2;
         ctx.setLineDash([5, 5]);
         ctx.stroke();
         ctx.fillStyle = 'rgba(30, 41, 59, 0.5)';
         ctx.fill();
      }
      
      animationFrameId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationFrameId);
  }, [config.color, config.isConnected, status.audioLevel, status.frequencyData, status.isSpeaking, status.state, isUserIntervening, isReceivingTransmission, isBlocked]);

  const getStatusIcon = () => {
    if (status.state === ConnectionState.CONNECTING) return <Loader2 className="animate-spin text-white" size={24} />;
    if (status.state === ConnectionState.DISCONNECTED) return <ZapOff className="text-slate-500" size={24} />;
    if (isBlocked && !isUserIntervening) return <Lock className="text-slate-400" size={20} />;
    if (status.isSpeaking) return <Activity className="text-white animate-pulse" size={28} />;
    if (isUserIntervening) return <Mic className="text-red-400 animate-pulse" size={24} />;
    if (isReceivingTransmission) return <ArrowDownCircle className="text-cyan-400 animate-bounce" size={24} />;
    return <Radio className="text-white/80" size={24} />; 
  };

  return (
    <div 
      className={`relative flex flex-col items-center justify-center cursor-pointer group w-full max-w-[200px] md:max-w-[300px] transition-all duration-300 ${isBlocked && !isUserIntervening ? 'opacity-40 grayscale scale-95' : 'opacity-100 scale-100'}`}
      onClick={onClick}
    >
      <div className="relative">
        <canvas 
          ref={canvasRef} 
          width={220} 
          height={220} 
          className="w-36 h-36 md:w-52 md:h-52"
        />
        
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
           <div className={`
              p-2 rounded-full backdrop-blur-sm transition-all duration-300
              ${status.state === ConnectionState.CONNECTED ? 'bg-black/20' : 'bg-black/50'}
              ${status.isSpeaking ? 'scale-110 shadow-[0_0_30px_rgba(255,255,255,0.4)]' : 'scale-100'}
           `}>
             {getStatusIcon()}
           </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1 pointer-events-none w-full relative z-20 -mt-2">
        {/* Name Tag */}
        <div className="bg-slate-950/90 backdrop-blur-md px-3 py-1 rounded border border-white/10 text-[10px] font-mono tracking-[0.2em] text-cyan-50 shadow-lg flex items-center gap-2">
            <div className={`w-1.5 h-1.5 rounded-full ${config.isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            {config.name.toUpperCase()}
        </div>
        
        {/* LIVE ACTIVE SUBTITLES */}
        <div className="min-h-[40px] flex items-center justify-center w-[120%] -ml-[10%] px-1 text-center">
            {displayTranscript ? (
                <div className={`
                    text-sm md:text-base font-bold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,1)] 
                    bg-black/40 px-3 py-1 rounded-lg backdrop-blur-sm
                    leading-tight
                    animate-in fade-in slide-in-from-bottom-1 duration-200
                `}>
                   "{displayTranscript}"
                </div>
            ) : null}
        </div>
      </div>
    </div>
  );
};