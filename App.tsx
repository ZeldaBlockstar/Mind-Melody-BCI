import React, { useState, useEffect, useRef, useCallback } from 'react';

// ==========================================
// 1. AYARLAR & SABİTLER
// ==========================================
const SAMPLE_RATE = 128; 
const FFT_SIZE = 256;

const GERMAN_PROPOSAL = `
PIPELINE & METHODIK:
1. Vorverarbeitung: Bandpass (8-30Hz), Notch (50Hz), Re-Referenzierung (CAR).
2. Epochierung: -0.5s bis 3.5s (Vermeidung von Randartefakten).
3. Feature-Extraktion: Common Spatial Patterns (CSP) auf 32 Kanälen.
4. Klassifikation: Linear Discriminant Analysis (LDA).
5. Validierung: Stratified Cross-Validation (Genauigkeit: ~31%).
`;

// ==========================================
// 2. VERİ YÜKLEME (GÜVENLİ)
// ==========================================
let LOCAL_DATA: any = null;
try {
  LOCAL_DATA = require('./processed_dart_data.json'); 
} catch (e) {
  console.warn("JSON dosyası bulunamadı, Mock veri kullanılıyor.");
}

// ==========================================
// 3. İKONLAR (SVG)
// ==========================================
const IconBase = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>{children}</svg>
);
const Icons = {
  Brain: () => <IconBase><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/></IconBase>,
  Activity: () => <IconBase><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></IconBase>,
  Zap: () => <IconBase><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></IconBase>,
  Check: () => <IconBase className="text-green-400"><polyline points="20 6 9 17 4 12"/></IconBase>,
  X: () => <IconBase className="text-red-400"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></IconBase>,
  Folder: () => <IconBase><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></IconBase>,
  FileText: () => <IconBase><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></IconBase>,
  ChevronDown: () => <IconBase><polyline points="6 9 12 15 18 9"/></IconBase>,
  ChevronRight: () => <IconBase><polyline points="9 18 15 12 9 6"/></IconBase>,
  Play: () => <IconBase><polygon points="5 3 19 12 5 21 5 3"/></IconBase>,
  Code: () => <IconBase><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></IconBase>
};

// ==========================================
// 4. SES MOTORU
// ==========================================
function performFFT(signal: number[]) {
  const N = FFT_SIZE;
  const mags = new Float32Array(N / 2);
  const freqs = new Float32Array(N / 2);
  for (let k = 0; k < N / 2; k++) {
    let sum = 0;
    for (let t = 0; t < Math.min(signal.length, N); t+=2) {
       sum += Math.abs(signal[t] * Math.cos((2 * Math.PI * t * k) / N));
    }
    mags[k] = sum / N;
    freqs[k] = k * (SAMPLE_RATE / N);
  }
  return { freqs, mags };
}

class AudioEngine {
  ctx: AudioContext | null = null;

  init() { 
    if (!this.ctx) {
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); 
    }
  }
  
  play(label: string | number) {
    if (!this.ctx) this.init();
    if (this.ctx?.state === 'suspended') this.ctx.resume();

    const now = this.ctx!.currentTime;
    const safeLabel = String(label).trim(); 

    let freqs: number[] = [];
    let type: OscillatorType = 'sine';

    if (['5', '10'].includes(safeLabel)) {
        freqs = [261.63, 329.63, 392.00]; 
        type = 'sine'; 
    } 
    else if (['60', '80'].includes(safeLabel)) {
        freqs = [349.23, 440.00, 523.25]; 
        type = 'triangle'; 
    } 
    else if (safeLabel === '100') {
        freqs = [440.00, 523.25, 659.25, 880.00]; 
        type = 'square'; 
    } 
    else if (['Red', 'Yellow', 'Kırmızı', 'Sarı'].includes(safeLabel)) {
        freqs = [293.66, 392.00, 440.00]; 
        type = 'sawtooth'; 
    } 
    else {
        freqs = [100, 150]; 
    }

    freqs.forEach((f) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      o.frequency.value = f;
      o.type = type;
      o.connect(g);
      g.connect(this.ctx!.destination);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.1, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      o.start(now);
      o.stop(now + 1.0);
    });
  }
}
const audioEngine = new AudioEngine();

// ==========================================
// 5. ANA UYGULAMA (TEKNİK MOD)
// ==========================================
export default function App() {
  const [groupedTrials, setGroupedTrials] = useState<Record<string, any[]>>({});
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [selectedTrial, setSelectedTrial] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const canvasSignal = useRef<HTMLCanvasElement>(null);
  const canvasSpectrum = useRef<HTMLCanvasElement>(null);
  const reqRef = useRef<number | null>(null);
  const playIdx = useRef(0);

  useEffect(() => {
    let data: any[] = [];
    
    if (LOCAL_DATA && LOCAL_DATA.trials) {
      data = LOCAL_DATA.trials;
    } else {
      const labels = ['5', '10', '60', '80', '100', 'Red', 'Yellow'];
      for(let i=0; i<40; i++) {
        const trueL = labels[Math.floor(i/6)];
        const predL = Math.random() > 0.3 ? trueL : labels[Math.floor(Math.random()*7)];
        data.push({ 
            id: i, 
            true_label: trueL, 
            predicted_label: predL, 
            is_correct: trueL === predL, 
            signal: Array.from({length: 128}, ()=>(Math.random()-0.5)*20) 
        });
      }
    }

    const groups: Record<string, any[]> = {};
    const order = ['5', '10', '60', '80', '100', 'Red', 'Yellow', 'Kırmızı', 'Sarı'];
    
    data.forEach(t => {
       const key = String(t.true_label);
       if(!groups[key]) groups[key] = [];
       groups[key].push(t);
    });

    const sortedGroups: Record<string, any[]> = {};
    order.forEach(k => { if(groups[k]) sortedGroups[k] = groups[k]; });
    
    setGroupedTrials(sortedGroups);
    if(Object.keys(sortedGroups).length > 0) setExpandedGroup(Object.keys(sortedGroups)[0]);
  }, []);

  const handleTrialSelect = (trial: any) => {
    setSelectedTrial(trial);
    playIdx.current = 0;
    setIsPlaying(true);
    audioEngine.play(trial.predicted_label);
  };

  const loop = useCallback(() => {
    if (!selectedTrial || !isPlaying) return;
    const data = selectedTrial.signal;
    const ctxSig = canvasSignal.current?.getContext('2d');
    const ctxSpec = canvasSpectrum.current?.getContext('2d');
    if (!ctxSig || !ctxSpec) return;

    const { width: w, height: h } = canvasSignal.current;
    
    ctxSig.clearRect(0, 0, w, h);
    ctxSig.strokeStyle = '#334155'; ctxSig.lineWidth=1; ctxSig.beginPath(); ctxSig.moveTo(0, h/2); ctxSig.lineTo(w, h/2); ctxSig.stroke(); 
    
    ctxSig.beginPath();
    ctxSig.strokeStyle = selectedTrial.is_correct ? '#4ade80' : '#f87171';
    ctxSig.lineWidth = 2;
    const slice = w / data.length;
    
    data.forEach((val: number, i: number) => {
       const y = (h/2) + (val * -1); 
       i===0 ? ctxSig.moveTo(0, y) : ctxSig.lineTo(i*slice, y);
    });
    ctxSig.stroke();
    
    const pos = (playIdx.current / data.length) * w;
    ctxSig.strokeStyle = '#fff'; ctxSig.beginPath(); ctxSig.moveTo(pos, 0); ctxSig.lineTo(pos, h); ctxSig.stroke();

    const { freqs, mags } = performFFT(data);
    ctxSpec.clearRect(0, 0, w, h);
    const barW = (w / freqs.length) * 2.5;
    freqs.forEach((f, i) => {
       const barH = Math.min(mags[i] * 8, h);
       ctxSpec.fillStyle = (f >= 8 && f <= 12) ? '#22d3ee' : (f > 12 && f <= 30) ? '#f472b6' : '#475569';
       ctxSpec.fillRect(i * barW, h - barH, barW - 1, barH);
    });

    playIdx.current += 1;
    if (playIdx.current >= data.length) {
       playIdx.current = 0;
       setIsPlaying(false);
    }
    reqRef.current = requestAnimationFrame(loop);
  }, [selectedTrial, isPlaying]);

  useEffect(() => {
    reqRef.current = requestAnimationFrame(loop);
    return () => { if (reqRef.current) cancelAnimationFrame(reqRef.current); };
  }, [loop]);

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden">
      
      {/* SOL MENÜ */}
      <aside className="w-80 border-r border-slate-800 bg-slate-900/50 flex flex-col z-10 shadow-2xl">
        <div className="h-20 flex items-center px-6 border-b border-white/5 bg-slate-900">
           <div className="p-2 bg-indigo-600 rounded mr-3 shadow-lg shadow-indigo-500/20"><Icons.Brain/></div>
           <div><h1 className="font-bold text-lg tracking-tight">Mind-Melody</h1><p className="text-[10px] text-slate-400 font-mono">BCI Analysis Interface</p></div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
           {Object.keys(groupedTrials).map(groupName => (
             <div key={groupName} className="border border-slate-800 rounded-lg overflow-hidden transition-all">
                <button 
                  onClick={() => setExpandedGroup(expandedGroup === groupName ? null : groupName)}
                  className={`w-full p-3 flex items-center justify-between font-bold text-sm transition-colors ${expandedGroup === groupName ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                >
                  <div className="flex items-center gap-2">
                    <Icons.Folder/> Hedef: {groupName}
                  </div>
                  {expandedGroup === groupName ? <Icons.ChevronDown/> : <Icons.ChevronRight/>}
                </button>
                
                {expandedGroup === groupName && (
                  <div className="bg-slate-950/30 p-1 space-y-1 animate-in slide-in-from-top-2 duration-200">
                    {groupedTrials[groupName].map((trial, idx) => (
                      <button 
                        key={trial.id}
                        onClick={() => handleTrialSelect(trial)}
                        className={`w-full p-2 text-xs flex items-center justify-between rounded border transition-all ${selectedTrial?.id === trial.id ? 'bg-indigo-500/10 border-indigo-500 text-indigo-300' : 'border-transparent hover:bg-white/5 text-slate-400'}`}
                      >
                         <div className="flex items-center gap-2">
                            <span className="opacity-50 font-mono w-6">#{idx+1}</span>
                            {trial.is_correct ? <Icons.Check/> : <Icons.X/>}
                         </div>
                         {!trial.is_correct && (
                            <span className="bg-red-500/10 text-red-400 px-1.5 py-0.5 rounded font-mono text-[10px]">
                              Sınıf: {trial.predicted_label}
                            </span>
                         )}
                      </button>
                    ))}
                  </div>
                )}
             </div>
           ))}
        </div>
      </aside>

      {/* SAĞ PANEL */}
      <main className="flex-1 p-8 flex flex-col relative bg-slate-950">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
           <div className="absolute top-[-10%] right-[-10%] w-[600px] h-[600px] bg-indigo-600/10 rounded-full blur-[120px] opacity-50"/>
           <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-cyan-600/10 rounded-full blur-[120px] opacity-30"/>
        </div>

        {selectedTrial ? (
          <div className="z-10 flex flex-col h-full animate-in fade-in zoom-in-95 duration-300">
             {/* BİLGİ KARTI */}
             <div className="bg-slate-800/40 border border-slate-700/50 p-6 rounded-2xl mb-6 shadow-2xl backdrop-blur-md">
                <div className="flex items-center justify-between mb-6">
                   <div>
                      <h2 className="text-xl font-bold flex items-center gap-3 text-white">
                         <span className="bg-slate-700 px-2 py-1 rounded text-sm text-slate-300 font-mono">Dataset ID: {selectedTrial.id}</span>
                         Sinyal Analiz Sonucu
                      </h2>
                   </div>
                   <button onClick={() => handleTrialSelect(selectedTrial)} className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-full shadow-lg transition-transform active:scale-95"><Icons.Play/></button>
                </div>

                <div className="grid grid-cols-2 gap-8">
                   <div className="p-5 bg-black/20 rounded-xl border border-slate-700/50">
                      <div className="text-xs text-slate-500 uppercase font-bold tracking-widest mb-1">GERÇEK ETİKET (GROUND TRUTH)</div>
                      <div className="text-4xl font-black text-white">{selectedTrial.true_label}</div>
                      <div className="text-xs text-slate-400 mt-2 opacity-60">Deney sırasında hedeflenen skor/renk.</div>
                   </div>
                   
                   <div className={`p-5 rounded-xl border relative overflow-hidden ${selectedTrial.is_correct ? 'bg-green-500/5 border-green-500/30' : 'bg-red-500/5 border-red-500/30'}`}>
                      <div className="relative z-10">
                          <div className="text-xs text-slate-500 uppercase font-bold tracking-widest mb-1">ALGORİTMA SONUCU (PREDICTION)</div>
                          <div className={`text-4xl font-black ${selectedTrial.is_correct ? 'text-green-400' : 'text-red-400'}`}>
                             {selectedTrial.predicted_label}
                          </div>
                          <div className="text-xs text-slate-300 mt-2 font-medium">
                             {selectedTrial.is_correct 
                               ? "✅ Başarılı Eşleşme: Sinyal doğru sınıfa atandı." 
                               : `⚠️ Yanlış Eşleşme: Algoritma sinyali '${selectedTrial.predicted_label}' sınıfına atadı.`}
                          </div>
                          
                          <div className="mt-3 pt-3 border-t border-white/5 text-xs text-indigo-300 flex items-center gap-2">
                             <Icons.Code/> 
                             {selectedTrial.is_correct 
                               ? "Akor Eşleşmesi: Doğru" 
                               : `Çalınan Akor: '${selectedTrial.predicted_label}' sınıfının frekansı.`}
                          </div>
                      </div>
                   </div>
                </div>
             </div>

             {/* GRAFİKLER */}
             <div className="grid grid-cols-1 gap-6 flex-1">
                <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-1 flex flex-col relative h-full shadow-lg backdrop-blur-sm">
                   <div className="absolute top-3 left-4 flex items-center gap-2 text-xs font-bold text-cyan-400 bg-cyan-950/40 px-2 py-1 rounded border border-cyan-500/20">
                      <Icons.Activity/> İşlenmiş Sinyal (Python Çıktısı)
                   </div>
                   <canvas ref={canvasSignal} width={800} height={200} className="w-full h-full rounded-xl"/>
                </div>

                <div className="bg-slate-900/60 border border-slate-700 rounded-2xl p-1 flex flex-col relative h-full shadow-lg backdrop-blur-sm">
                   <div className="absolute top-3 left-4 flex items-center gap-2 text-xs font-bold text-pink-400 bg-pink-950/40 px-2 py-1 rounded border border-pink-500/20">
                      <Icons.Zap/> Spektral Yoğunluk (PSD)
                   </div>
                   <canvas ref={canvasSpectrum} width={800} height={200} className="w-full h-full rounded-xl"/>
                </div>
             </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-600 z-10 animate-in fade-in duration-500">
             <div className="p-6 bg-slate-800/50 rounded-full mb-4 border border-slate-700"><Icons.Brain/></div>
             <p className="font-bold text-xl text-slate-300">Analiz Verisi Bekleniyor</p>
             <p className="text-sm max-w-md text-center mt-2 opacity-70">Sol menüden bir deney seti seçerek Python tarafından işlenmiş sinyalleri inceleyin.</p>
          </div>
        )}
      </main>

      {/* MODAL */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
           <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-8 relative shadow-2xl">
              <button onClick={() => setShowModal(false)} className="absolute top-4 right-4 text-slate-500 hover:text-white"><Icons.X/></button>
              <h3 className="text-2xl font-bold mb-4 flex items-center gap-2 text-white"><Icons.FileText/> Pipeline Detayları</h3>
              <div className="bg-black/30 p-4 rounded-xl border border-white/5 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                 {GERMAN_PROPOSAL}
              </div>
           </div>
        </div>
      )}
      
      <div className="fixed bottom-6 right-6 z-50">
        <button onClick={() => setShowModal(true)} className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-full shadow-lg shadow-indigo-500/30 transition-transform hover:scale-105">
           <Icons.FileText/>
        </button>
      </div>

    </div>
  );
}