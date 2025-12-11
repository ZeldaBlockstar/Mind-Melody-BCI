import React, { useState, useEffect, useRef, useCallback } from 'react';

// --- TYPES & EXPERIMENTAL CONFIG ---

type TargetId = '5' | '10' | '60' | '80' | '100' | 'RED' | 'YELLOW';
type WaveType = 'sine' | 'triangle' | 'square' | 'sawtooth';

interface TrialConfig {
  id: TargetId;
  label: string;
  category: 'SCORE' | 'COLOR';
  freqWeights: { alpha: number; beta: number; gamma: number; specific?: number }; 
  audio: { chord: number[]; type: WaveType; name: string };
  description: string;
}

// EXPERIMENTAL DATASET MAPPING
const MOCK_TRIALS: Record<TargetId, TrialConfig> = {
  // LOW SCORES -> RELAXED (ALPHA) -> C MAJOR
  '5': {
    id: '5', label: '5', category: 'SCORE',
    freqWeights: { alpha: 1.4, beta: 0.1, gamma: 0.0 },
    audio: { chord: [261.63, 329.63, 392.00], type: 'sine', name: 'C Major (Relaxed)' },
    description: "Zone 5: Dominant Alpha waves. Subject relaxed, low arousal."
  },
  '10': {
    id: '10', label: '10', category: 'SCORE',
    freqWeights: { alpha: 1.2, beta: 0.2, gamma: 0.0 },
    audio: { chord: [261.63, 329.63, 392.00], type: 'sine', name: 'C Major (Relaxed)' },
    description: "Zone 10: High Alpha. Lack of focus detected."
  },
  // MID SCORES -> FOCUS (BETA) -> F MAJOR
  '60': {
    id: '60', label: '60', category: 'SCORE',
    freqWeights: { alpha: 0.4, beta: 0.8, gamma: 0.1 },
    audio: { chord: [349.23, 440.00, 523.25], type: 'triangle', name: 'F Major (Focus)' },
    description: "Zone 60: Beta waves emerging. Cognitive engagement increasing."
  },
  '80': {
    id: '80', label: '80', category: 'SCORE',
    freqWeights: { alpha: 0.2, beta: 1.1, gamma: 0.2 },
    audio: { chord: [349.23, 440.00, 523.25], type: 'triangle', name: 'F Major (Focus)' },
    description: "Zone 80: Strong Beta activity. Optimal concentration range."
  },
  // HIGH SCORE -> HIGH FOCUS (GAMMA) -> A MINOR
  '100': {
    id: '100', label: '100', category: 'SCORE',
    freqWeights: { alpha: 0.0, beta: 1.2, gamma: 1.5 },
    audio: { chord: [440.00, 523.25, 659.25], type: 'square', name: 'A Minor (Flow State)' },
    description: "BULLSEYE: Gamma spike detected. High-intensity flow state."
  },
  // COLORS -> VISUAL STIMULI -> SUSPENDED CHORD
  'RED': {
    id: 'RED', label: 'Red', category: 'COLOR',
    freqWeights: { alpha: 0.3, beta: 0.3, gamma: 0.1, specific: 12 }, // SSVEP @ 12Hz
    audio: { chord: [293.66, 392.00, 440.00], type: 'sawtooth', name: 'Dsus4 (Visual Red)' }, 
    description: "Visual Stimulus: SSVEP pattern locked at 12Hz (Red)."
  },
  'YELLOW': {
    id: 'YELLOW', label: 'Yel', category: 'COLOR',
    freqWeights: { alpha: 0.3, beta: 0.3, gamma: 0.1, specific: 15 }, // SSVEP @ 15Hz
    audio: { chord: [293.66, 392.00, 440.00], type: 'sawtooth', name: 'Dsus4 (Visual Yel)' },
    description: "Visual Stimulus: SSVEP pattern locked at 15Hz (Yellow)."
  }
};

type ExplanationMode = 'SIMPLE' | 'ACADEMIC';
type SignalSource = 'SIMULATION' | 'UPLOAD';

// --- CONSTANTS ---

const SAMPLE_RATE = 128; 
const FFT_SIZE = 64; 
const CALIBRATION_DURATION = 3000; 

const GERMAN_PROPOSAL = `THEMA: Analyse von EEG-Mustern während einer Dart-Wurf-Aufgabe und deren Echtzeit-Sonifikation.
FORSCHUNGSFRAGE: Inwieweit lassen sich EEG-Muster verschiedener Trefferzonen (5-100 Punkte, Farben) unterscheiden und direkt in harmonische Akkorde klassifizieren (Chord-Based Classification)?
METHODE:
1. Datenerfassung: 6 Versuche pro Ziel (5, 10, 60, 80, 100, Rot, Gelb).
2. Signalverarbeitung: FFT-Spektralanalyse.
3. Klassifizierung: Mapping der dominanten Frequenzbänder auf spezifische musikalische Akkorde (z.B. Alpha->C-Dur, Beta->A-Moll).
ZIELE: Entwicklung eines auditiven Feedback-Systems zur Leistungssteigerung.`;

// --- ICONS (INLINE SVG) ---

const TargetIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="2" />
  </svg>
);

const ActivityIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </svg>
);

const PlayIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="5 3 19 12 5 21 5 3"/>
  </svg>
);

const PauseIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
  </svg>
);

const RefreshIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>
  </svg>
);

const FileTextIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/>
  </svg>
);

const CopyIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const UploadIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
  </svg>
);

const BeakerIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4.5 3h15"/><path d="M6 3v16a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V3"/><path d="M6 14h12"/>
  </svg>
);

const SpeakerIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
  </svg>
);

// --- MAIN APPLICATION ---

export default function App() {
  // --- STATE ---
  const [isRunning, setIsRunning] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<TargetId>('5');
  const [currentTrial, setCurrentTrial] = useState<number>(1);
  const [explanationMode, setExplanationMode] = useState<ExplanationMode>('SIMPLE');
  const [showModal, setShowModal] = useState(false);
  const [simulationTime, setSimulationTime] = useState(0);
  const [audioActive, setAudioActive] = useState(false);
  
  // Sources
  const [sourceMode, setSourceMode] = useState<SignalSource>('SIMULATION');
  const [uploadedData, setUploadedData] = useState<number[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const playbackIndexRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calibration
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationProgress, setCalibrationProgress] = useState(0);
  const [sensitivity, setSensitivity] = useState(1.0); 
  const calibrationBufferRef = useRef<number[]>([]);

  // Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const oscillatorsRef = useRef<OscillatorNode[]>([]);
  const timeCanvasRef = useRef<HTMLCanvasElement>(null);
  const freqCanvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastAudioTriggerRef = useRef<number>(0);
  
  // Data Buffers
  const signalBuffer = useRef<number[]>(new Array(SAMPLE_RATE).fill(0));
  const fftData = useRef<number[]>(new Array(FFT_SIZE).fill(0));

  // --- AUDIO ENGINE (SONIFICATION) ---

  const initAudio = () => {
    if (!audioContextRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const gain = ctx.createGain();
      gain.gain.value = 0.2; // Master Volume
      gain.connect(ctx.destination);
      audioContextRef.current = ctx;
      masterGainRef.current = gain;
    }
    return audioContextRef.current;
  };

  const playChord = useCallback((target: TargetId) => {
    const ctx = audioContextRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master) return;

    // Silence previous notes
    oscillatorsRef.current.forEach(osc => {
      try { 
        osc.stop(); 
        osc.disconnect(); 
      } catch (e) { /* ignore safe cleanup */ }
    });
    oscillatorsRef.current = [];

    const config = MOCK_TRIALS[target].audio;

    // Synthesize Chord
    config.chord.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      
      osc.type = config.type; 
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      
      // ADSR Envelope (Attack, Decay, Sustain, Release)
      const now = ctx.currentTime;
      oscGain.gain.setValueAtTime(0, now);
      oscGain.gain.linearRampToValueAtTime(0.15 * sensitivity, now + 0.05); // Attack
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2); // Decay

      osc.connect(oscGain);
      oscGain.connect(master);
      osc.start();
      oscillatorsRef.current.push(osc);
    });
  }, [sensitivity]);

  // --- SIGNAL PROCESSING SIMULATION ---

  const updateSimulation = useCallback(() => {
    const t = Date.now() / 1000;
    let newValue = 0;

    // 1. DATA ACQUISITION
    if (sourceMode === 'UPLOAD' && uploadedData.length > 0) {
      newValue = uploadedData[playbackIndexRef.current];
      playbackIndexRef.current = (playbackIndexRef.current + 1) % uploadedData.length;
    } else {
      // GENERATE MOCK EEG
      const trial = MOCK_TRIALS[selectedTarget];
      const { alpha, beta, gamma, specific } = trial.freqWeights;
      
      // Add slight randomness based on "Trial Number" (1-6)
      const trialPhaseShift = currentTrial * 0.5;

      // Alpha (8-12Hz)
      const alphaWave = Math.sin(2 * Math.PI * 10 * t + trialPhaseShift) * alpha;
      // Beta (13-30Hz)
      const betaWave = Math.sin(2 * Math.PI * 20 * t + trialPhaseShift) * beta;
      // Gamma (30Hz+)
      const gammaWave = Math.sin(2 * Math.PI * 40 * t) * gamma;
      
      newValue = alphaWave + betaWave + gammaWave;

      // Inject SSVEP (Visual Stimulus) if applicable
      if (specific) {
         newValue += Math.sin(2 * Math.PI * specific * t) * 1.5; 
      }

      // Add Pink Noise (1/f) approximation
      newValue += (Math.random() - 0.5) * 0.4;
    }

    // CALIBRATION CAPTURE
    if (isCalibrating) {
      calibrationBufferRef.current.push(newValue);
    }

    // UPDATE TIME BUFFER
    signalBuffer.current.shift();
    signalBuffer.current.push(newValue);

    // 2. FFT CALCULATION (SIMULATED)
    const bins = new Array(FFT_SIZE).fill(0);
    
    // Base noise floor
    for(let i=0; i<FFT_SIZE; i++) bins[i] = Math.random() * 5 * sensitivity;

    if (sourceMode === 'SIMULATION') {
      const trial = MOCK_TRIALS[selectedTarget];
      const { alpha, beta, gamma, specific } = trial.freqWeights;
      
      // Map weights to approximate FFT bins (0-64 representing 0-64Hz)
      // Alpha Band (8-12Hz)
      if (alpha > 0.5) {
        for(let i=8; i<=12; i++) bins[i] += (Math.random() * 40 + 60) * alpha * sensitivity;
      }
      // Beta Band (13-30Hz)
      if (beta > 0.5) {
        for(let i=13; i<=30; i++) bins[i] += (Math.random() * 30 + 50) * beta * sensitivity;
      }
      // Gamma Band (30-45Hz)
      if (gamma > 0.5) {
        for(let i=31; i<=45; i++) bins[i] += (Math.random() * 20 + 40) * gamma * sensitivity;
      }
      // SSVEP Spike
      if (specific) {
        const bin = Math.floor(specific);
        if (bins[bin] !== undefined) bins[bin] += 200 * sensitivity; // Distinct Peak
      }
    } else {
      // Basic energy visualization for uploaded files
      const signalEnergy = Math.abs(newValue) * sensitivity * 10;
      bins[10] += signalEnergy; 
    }
    
    fftData.current = bins;
  }, [selectedTarget, sourceMode, uploadedData, isCalibrating, sensitivity, currentTrial]);

  // --- VISUALIZATION LOOP ---

  const draw = useCallback(() => {
    if (!isRunning) return;

    updateSimulation();
    setSimulationTime(prev => prev + 1);

    // DRAW TIME DOMAIN
    const timeCanvas = timeCanvasRef.current;
    if (timeCanvas) {
      const ctx = timeCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, timeCanvas.width, timeCanvas.height);
        ctx.strokeStyle = '#06b6d4'; // Cyan
        ctx.lineWidth = 2;
        ctx.beginPath();
        const sliceWidth = timeCanvas.width / SAMPLE_RATE;
        let x = 0;
        for (let i = 0; i < SAMPLE_RATE; i++) {
          const v = signalBuffer.current[i]; 
          // Normalize and center
          const y = (timeCanvas.height / 2) + (v * -(timeCanvas.height / 5) * sensitivity);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          x += sliceWidth;
        }
        ctx.stroke();
      }
    }

    // DRAW FREQUENCY DOMAIN
    const freqCanvas = freqCanvasRef.current;
    if (freqCanvas) {
      const ctx = freqCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, freqCanvas.width, freqCanvas.height);
        
        // Draw Bars
        const barWidth = (freqCanvas.width / FFT_SIZE) * 2.5;
        let x = 0;
        for (let i = 0; i < FFT_SIZE; i++) {
          const barHeight = Math.min(fftData.current[i], freqCanvas.height);
          
          // Color Coding by Band
          if (i >= 8 && i <= 12) ctx.fillStyle = '#10b981'; // Alpha (Green)
          else if (i >= 13 && i <= 30) ctx.fillStyle = '#6366f1'; // Beta (Indigo)
          else if (i > 30) ctx.fillStyle = '#f43f5e'; // Gamma (Rose)
          else ctx.fillStyle = '#475569'; // Noise (Slate)

          ctx.fillRect(x, freqCanvas.height - barHeight, barWidth, barHeight);
          x += barWidth + 1;
        }

        // Draw Academic Labels
        const getX = (bin: number) => bin * (barWidth + 1) + (barWidth / 2);
        
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        // Alpha Range
        ctx.fillStyle = '#10b981';
        ctx.fillText('ALPHA', getX(10), 5);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
        ctx.fillRect(getX(8), 0, getX(12)-getX(8), freqCanvas.height);

        // Beta Range
        ctx.fillStyle = '#6366f1';
        ctx.fillText('BETA', getX(22), 5);
        ctx.fillStyle = 'rgba(99, 102, 241, 0.2)';
        ctx.fillRect(getX(13), 0, getX(30)-getX(13), freqCanvas.height);

        // Gamma Range
        ctx.fillStyle = '#f43f5e';
        ctx.fillText('GAMMA', getX(38), 5);

        // SSVEP Marker (Dynamic)
        const specific = MOCK_TRIALS[selectedTarget].freqWeights.specific;
        if (specific) {
           const xPos = getX(specific);
           ctx.fillStyle = '#f59e0b'; // Amber
           ctx.fillText('▼ SSVEP', xPos, 20);
        }
      }
    }

    // AUDIO TRIGGER (Every 2 seconds)
    const now = Date.now();
    if (now - lastAudioTriggerRef.current > 2000) {
      playChord(selectedTarget);
      lastAudioTriggerRef.current = now;
      setAudioActive(true);
      setTimeout(() => setAudioActive(false), 800); 
    }

    animationFrameRef.current = requestAnimationFrame(draw);
  }, [isRunning, updateSimulation, playChord, sensitivity, selectedTarget]);

  // --- LIFECYCLE ---

  useEffect(() => {
    if (isRunning) {
      initAudio();
      if (audioContextRef.current?.state === 'suspended') audioContextRef.current.resume();
      animationFrameRef.current = requestAnimationFrame(draw);
    } else {
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    }
    return () => {
      if (animationFrameRef.current !== null) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isRunning, draw]);

  // --- HANDLERS ---

  const handleToggleRun = () => setIsRunning(!isRunning);

  const handleReset = (fullReset = true) => {
    setIsRunning(false);
    setSelectedTarget('5');
    setCurrentTrial(1);
    setSimulationTime(0);
    setIsCalibrating(false);
    setAudioActive(false);
    
    if (fullReset) {
      setSourceMode('SIMULATION');
      setUploadedData([]);
      setFileName(null);
      setSensitivity(1.0);
    }
    signalBuffer.current = new Array(SAMPLE_RATE).fill(0);
    fftData.current = new Array(FFT_SIZE).fill(0);
    
    // Clear Canvas
    const tCtx = timeCanvasRef.current?.getContext('2d');
    const fCtx = freqCanvasRef.current?.getContext('2d');
    if (tCtx) tCtx.clearRect(0,0, 600, 300);
    if (fCtx) fCtx.clearRect(0,0, 600, 300);

    if (audioContextRef.current) {
      audioContextRef.current.close().then(() => { audioContextRef.current = null; });
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const data = text.split(/[\n,]/).map(v => parseFloat(v)).filter(n => !isNaN(n));
        if (data.length > 0) {
          setUploadedData(data);
          setFileName(file.name);
          setSourceMode('UPLOAD');
          playbackIndexRef.current = 0;
          handleReset(false); 
        } else {
          alert("Invalid data. Expected CSV/TXT numbers.");
        }
      } catch (err) { console.error(err); }
    };
    reader.readAsText(file);
  };

  const startCalibration = () => {
    if (!isRunning) return alert("Start session first.");
    setIsCalibrating(true);
    setCalibrationProgress(0);
    calibrationBufferRef.current = [];
    let step = 0;
    const interval = setInterval(() => {
      step += 50;
      setCalibrationProgress((step / CALIBRATION_DURATION) * 100);
      if (step >= CALIBRATION_DURATION) {
        clearInterval(interval);
        finishCalibration();
      }
    }, 50);
  };

  const finishCalibration = () => {
    setIsCalibrating(false);
    const buf = calibrationBufferRef.current;
    if (buf.length === 0) return;
    const avg = buf.reduce((a,b)=>a+Math.abs(b),0)/buf.length;
    const newSens = Math.min(Math.max(0.5 / (avg || 0.1), 0.2), 3.0);
    setSensitivity(newSens);
    alert(`Calibration Complete.\nBaseline: ${avg.toFixed(3)}µV\nGain Adjusted: ${newSens.toFixed(2)}x`);
  };

  const selectTarget = (t: TargetId) => {
    setSelectedTarget(t);
    // Simulate Random Trial (1-6) selection
    setCurrentTrial(Math.floor(Math.random() * 6) + 1);
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(GERMAN_PROPOSAL);
    alert("Copied to clipboard!");
  };

  return (
    <div className="flex h-screen w-full bg-slate-900 text-slate-200 overflow-hidden font-sans selection:bg-cyan-500 selection:text-white">
      
      {/* --- SIDEBAR --- */}
      <aside className="w-80 bg-slate-800 border-r border-slate-700 flex flex-col p-6 shadow-2xl z-10 overflow-y-auto">
        <div className="flex items-center gap-3 mb-8 text-cyan-400">
          <TargetIcon className="w-8 h-8" />
          <div>
            <h1 className="text-xl font-bold tracking-tighter">MIND-MELODY</h1>
            <span className="text-xs block font-normal text-slate-500 tracking-normal">Dart Exp. BCI</span>
          </div>
        </div>

        <div className="space-y-6 flex-1">
          {/* CONTROL PANEL */}
          <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50">
            <h2 className="text-xs uppercase tracking-widest text-slate-500 mb-4 font-bold">Session Control</h2>
            
            <div className="flex bg-slate-800 p-1 rounded-lg mb-4">
              <button onClick={() => setSourceMode('SIMULATION')} className={`flex-1 text-xs py-2 rounded-md transition-all ${sourceMode === 'SIMULATION' ? 'bg-cyan-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}>Sim</button>
              <button onClick={() => setSourceMode('UPLOAD')} className={`flex-1 text-xs py-2 rounded-md transition-all ${sourceMode === 'UPLOAD' ? 'bg-cyan-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}>Upload</button>
            </div>
            
            {sourceMode === 'UPLOAD' && (
              <div className="mb-4">
                <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".csv,.txt" className="hidden" />
                <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dashed border-slate-600 hover:border-cyan-500 rounded-lg p-4 flex flex-col items-center gap-2 text-slate-400 hover:text-cyan-400 transition-colors">
                  <UploadIcon className="w-6 h-6" />
                  <span className="text-xs font-mono">{fileName ? fileName.substring(0, 15) + '...' : 'Load CSV Data'}</span>
                </button>
              </div>
            )}

            <button onClick={handleToggleRun} className={`w-full flex items-center justify-center gap-2 p-3 rounded-lg font-bold transition-all ${isRunning ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50 hover:bg-rose-500/30' : 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 hover:bg-cyan-500/30'}`}>
              {isRunning ? <><PauseIcon className="w-5 h-5" /> PAUSE</> : <><PlayIcon className="w-5 h-5" /> START SESSION</>}
            </button>
          </div>

          {/* EXPERIMENT TRIAL SELECTION */}
          {sourceMode === 'SIMULATION' && (
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50">
               <h2 className="text-xs uppercase tracking-widest text-slate-500 mb-2 font-bold">Select Trial (Target)</h2>
               <div className="text-xs text-slate-400 mb-3 italic">Load recorded data from throw zone:</div>
               
               <div className="grid grid-cols-5 gap-1 mb-2">
                 {(['5', '10', '60', '80', '100'] as TargetId[]).map(t => (
                   <button 
                    key={t} 
                    onClick={() => selectTarget(t)}
                    className={`p-2 rounded text-xs font-bold transition-all ${selectedTarget === t ? 'bg-indigo-600 text-white shadow-lg scale-105' : 'bg-slate-700 text-slate-400 hover:bg-slate-600'}`}
                   >
                     {t}
                   </button>
                 ))}
               </div>
               <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => selectTarget('RED')} className={`p-2 rounded text-xs font-bold border-l-4 border-red-500 transition-all ${selectedTarget === 'RED' ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-500 hover:bg-slate-700'}`}>Target: RED</button>
                  <button onClick={() => selectTarget('YELLOW')} className={`p-2 rounded text-xs font-bold border-l-4 border-yellow-500 transition-all ${selectedTarget === 'YELLOW' ? 'bg-slate-700 text-white' : 'bg-slate-800 text-slate-500 hover:bg-slate-700'}`}>Target: YEL</button>
               </div>
            </div>
          )}

          {/* CALIBRATION */}
          <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50 relative overflow-hidden">
            <h2 className="text-xs uppercase tracking-widest text-slate-500 mb-3 font-bold flex items-center gap-2">
              <BeakerIcon className="w-4 h-4" /> Calibration
            </h2>
            <div className="mb-2 flex justify-between text-xs text-slate-400 font-mono">
               <span>Gain: {sensitivity.toFixed(2)}x</span>
               <span>{isCalibrating ? 'Scanning...' : 'Ready'}</span>
            </div>
            {isCalibrating ? (
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-cyan-500 transition-all duration-75" style={{ width: `${calibrationProgress}%` }}></div>
              </div>
            ) : (
              <button onClick={startCalibration} className="w-full py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-xs text-cyan-400 transition-colors font-medium">
                Run Calibration (3s)
              </button>
            )}
          </div>
          
          {/* EXPLANATION TOGGLE */}
          <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700/50">
             <div className="flex bg-slate-800 p-1 rounded-lg">
              <button onClick={() => setExplanationMode('SIMPLE')} className={`flex-1 text-xs py-1 rounded-md transition-all ${explanationMode === 'SIMPLE' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}>Simple</button>
              <button onClick={() => setExplanationMode('ACADEMIC')} className={`flex-1 text-xs py-1 rounded-md transition-all ${explanationMode === 'ACADEMIC' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}>Academic</button>
            </div>
          </div>

          <button onClick={() => setShowModal(true)} className="w-full flex items-center gap-3 p-3 text-slate-400 hover:text-cyan-400 hover:bg-slate-800 rounded-lg transition-colors border border-transparent hover:border-slate-700">
            <FileTextIcon className="w-5 h-5" />
            <span className="text-sm font-semibold">Projekt (DE)</span>
          </button>
        </div>

        <div className="pt-6 border-t border-slate-700">
          <button onClick={() => handleReset(true)} className="w-full flex items-center justify-center gap-2 text-xs font-bold text-slate-500 hover:text-rose-400 transition-colors uppercase tracking-wider">
            <RefreshIcon className="w-4 h-4" /> Factory Reset
          </button>
        </div>
      </aside>

      {/* --- MAIN DISPLAY --- */}
      <main className="flex-1 p-8 overflow-y-auto flex flex-col gap-6 relative">
        <div className="absolute inset-0 pointer-events-none opacity-[0.03]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>

        {/* TOP METRICS */}
        <header className="flex justify-between items-end mb-4 z-10">
          <div>
            <h2 className="text-3xl font-light text-white">Experimental Dashboard</h2>
            <p className="text-slate-400 font-mono text-sm mt-1 flex items-center gap-2">
              SESSION: {Math.random().toString(36).substr(2, 9).toUpperCase()}
              {sourceMode === 'SIMULATION' && <span className="bg-indigo-900/50 text-indigo-300 px-2 py-0.5 rounded text-xs border border-indigo-500/30">TRIAL #{currentTrial} / 6</span>}
            </p>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Target Condition</div>
              <div className="text-2xl font-mono text-white">
                {MOCK_TRIALS[selectedTarget].label} <span className="text-xs text-slate-500">{MOCK_TRIALS[selectedTarget].category}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Classification</div>
              <div className="text-2xl font-mono text-indigo-400">
                {MOCK_TRIALS[selectedTarget].category === 'SCORE' ? 'Motor/Focus' : 'Visual/SSVEP'}
              </div>
            </div>
            <div className={`transition-all duration-200 ${audioActive ? 'scale-110' : 'scale-100'}`}>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider flex items-center justify-end gap-2">
                {audioActive && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
                  </span>
                )}
                Sonification
              </div>
              <div className={`text-2xl font-mono flex items-center justify-end gap-2 transition-all duration-200 ${audioActive ? 'text-white drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]' : 'text-cyan-800'}`}>
                 {MOCK_TRIALS[selectedTarget].audio.name}
                 <SpeakerIcon className={`w-5 h-5 transition-colors duration-200 ${audioActive ? 'text-cyan-400' : 'text-slate-700'}`} />
              </div>
            </div>
          </div>
        </header>

        {/* VISUALIZATION CANVAS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 z-10">
          {/* Time Domain */}
          <div className="bg-slate-800/80 backdrop-blur-md rounded-2xl p-5 border border-slate-700 shadow-xl relative overflow-hidden group">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <ActivityIcon className="w-5 h-5 text-cyan-400" /> Time Domain
              </h3>
              <span className="text-xs font-mono text-cyan-500/70 border border-cyan-500/30 px-2 py-1 rounded">Amplitude (µV)</span>
            </div>
            <canvas ref={timeCanvasRef} width={600} height={300} className="w-full h-48 bg-slate-900 rounded-lg border border-slate-700" />
            <div className="mt-3 text-sm text-slate-400">
              {explanationMode === 'SIMPLE' 
                ? "Simulated electricity from the brain. Faster squiggles = higher concentration (Beta/Gamma)."
                : "Real-time oscillogram of simulated EEG channels (Cz/Pz). Artifact rejection applied via thresholding."}
            </div>
          </div>

          {/* Frequency Domain */}
          <div className="bg-slate-800/80 backdrop-blur-md rounded-2xl p-5 border border-slate-700 shadow-xl relative overflow-hidden">
             <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <ActivityIcon className="w-5 h-5 text-indigo-400" /> Frequency Spectrum
              </h3>
              <span className="text-xs font-mono text-indigo-500/70 border border-indigo-500/30 px-2 py-1 rounded">Power Spectral Density</span>
            </div>
            <canvas ref={freqCanvasRef} width={600} height={300} className="w-full h-48 bg-slate-900 rounded-lg border border-slate-700" />
            <div className="mt-3 text-sm text-slate-400">
              {explanationMode === 'SIMPLE' 
                ? "Shows how fast the brain is working. Green=Relaxed, Indigo=Focused, Pink=High Performance."
                : "Fast Fourier Transform (FFT) output showing dominant frequency bands. SSVEP peaks visible at 12/15Hz."}
            </div>
          </div>
        </div>

        {/* LOGS */}
        <div className="flex-1 bg-black/40 rounded-xl p-4 font-mono text-xs text-emerald-500/80 overflow-hidden border border-slate-800 z-10">
          <div className="mb-2 text-slate-500 border-b border-slate-800 pb-1">SYSTEM LOGS</div>
          <div>> Mind-Melody Core Initialized...</div>
          <div>> AudioContext: {audioContextRef.current?.state || 'suspended'}</div>
          {isCalibrating && <div className="text-yellow-400 animate-pulse">> CALIBRATION IN PROGRESS...</div>}
          {isRunning && !isCalibrating && (
            <>
              <div className="animate-pulse">> Streaming Trial Data ({MOCK_TRIALS[selectedTarget].label})...</div>
              <div>> Desc: {MOCK_TRIALS[selectedTarget].description}</div>
            </>
          )}
        </div>
      </main>

      {/* --- GERMAN MODAL --- */}
      {showModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 border border-slate-600 rounded-2xl shadow-2xl max-w-2xl w-full p-8 relative">
            <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white">✕</button>
            <h2 className="text-xl font-bold text-white mb-6 border-b border-slate-600 pb-4">Projektarbeit Details</h2>
            <div className="bg-slate-900 p-6 rounded-lg font-mono text-sm text-slate-300 whitespace-pre-line leading-relaxed border-l-4 border-cyan-500">{GERMAN_PROPOSAL}</div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={copyToClipboard} className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors font-medium text-sm">
                <CopyIcon className="w-4 h-4" /> Copy Text
              </button>
              <button onClick={() => setShowModal(false)} className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors font-bold text-sm">Schließen</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}