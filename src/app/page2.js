"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, 
  Camera, 
  Settings, 
  Key, 
  Play, 
  Square, 
  Maximize,
  ScanBarcode,
  Terminal
} from 'lucide-react';

export default function Home() {
  // --- Hydration Fix ---
  const [hasMounted, setHasMounted] = useState(false);

  // --- State ---
  const [logs, setLogs] = useState([]);
  const [license, setLicense] = useState("");
  const [sdkVersion, setSdkVersion] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [scannerModel, setScannerModel] = useState("");
  const [isA4, setIsA4] = useState(false);
  
  // Status Koneksi
  const [connections, setConnections] = useState({
    cmd: false,
    main: false,
    side: false,
    ir: false
  });

  // Referensi WebSocket
  const wsCmd = useRef(null);
  const wsMain = useRef(null);
  const wsSide = useRef(null);
  const wsIr = useRef(null);

  // Referensi Canvas
  const mainCanvas = useRef(null);
  const sideCanvas = useRef(null);
  const irCanvas = useRef(null);

  // State Form untuk Barcode
  const [barcodeFile, setBarcodeFile] = useState("d:\\1.jpg");
  const [grabConfig] = useState({
    type: 'Main',
    dpi: 0,
  });

  // Set hasMounted to true on client-side
  useEffect(() => {
    setHasMounted(true);
    
    // Cleanup WebSockets on unmount
    return () => {
      [wsCmd, wsMain, wsSide, wsIr].forEach(wsRef => {
        if (wsRef.current) wsRef.current.close();
      });
    };
  }, []);

  // --- Helper: Tambah Log ---
  const addLog = (message) => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [`[${time}] ${message}`, ...prev].slice(0, 50));
  };

  // --- Logika WebSocket ---
  const connectSvc = (type, port) => {
    if (typeof window === 'undefined') return;

    const url = `ws://127.0.0.1:${port}/`;
    const ws = new WebSocket(url);

    ws.onopen = () => {
      setConnections(prev => ({ ...prev, [type]: true }));
      addLog(`Berhasil terhubung ke Server ${type.toUpperCase()}.`);
    };

    ws.onclose = () => {
      setConnections(prev => ({ ...prev, [type]: false }));
      addLog(`Terputus dari Server ${type.toUpperCase()}.`);
    };

    ws.onerror = () => {
      addLog(`Gagal menyambung ke port ${port}. Pastikan software CZUR sudah berjalan.`);
    };

    if (type === 'cmd') {
      ws.onmessage = (e) => handleCmdMessage(JSON.parse(e.data));
      wsCmd.current = ws;
    } else {
      const canvasRef = type === 'main' ? mainCanvas : type === 'side' ? sideCanvas : irCanvas;
      ws.onmessage = (e) => {
        if (!canvasRef.current) return;
        const ctx = canvasRef.current.getContext('2d');
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);
        };
        img.src = 'data:image/jpeg;base64,' + e.data;
      };
      if (type === 'main') wsMain.current = ws;
      if (type === 'side') wsSide.current = ws;
      if (type === 'ir') wsIr.current = ws;
    }
  };

  const handleCmdMessage = (data) => {
    switch (data.id) {
      case 130: setSdkVersion(data.version || "Error"); break;
      case 107: setDeviceId(data.did || "Tidak Ada"); break;
      case 6: setScannerModel(data.model || "Tidak Diketahui"); break;
      case 326: // Hasil Barcode
        addLog(`Barcode Terdeteksi: [${data.text}]`);
        break;
      case 2: // Respon Inisialisasi
        addLog(data.error === 0 ? "Inisialisasi Plugin Berhasil" : `Gagal Inisialisasi: Error ${data.error}`);
        break;
      default:
        if (data.error !== undefined && data.error !== 0) {
          addLog(`Kesalahan Server: ${data.error}`);
        }
    }
  };

  // --- Aksi Perintah ---
  const sendCmd = (obj) => {
    if (wsCmd.current && wsCmd.current.readyState === WebSocket.OPEN) {
      wsCmd.current.send(JSON.stringify(obj));
    } else {
      addLog("Kesalahan: Server Perintah belum terhubung!");
    }
  };

  const initializePlugin = () => sendCmd({ id: 1, license });
  const deletePlugin = () => sendCmd({ id: 3 });
  const getDeviceModel = () => sendCmd({ id: 5 });
  const getDeviceID = () => sendCmd({ id: 7 });
  const openCamera = (index) => sendCmd({ id: 9, index });
  const closeCamera = (index) => sendCmd({ id: 11, index });

  const setA4 = (on) => {
    setIsA4(on);
    sendCmd({ id: 110, on: on ? 1 : 0 });
  };

  const grabBase64 = () => {
    sendCmd({
      id: 68,
      index: grabConfig.type === 'Main' ? 0 : 1,
      dpi: parseInt(grabConfig.dpi),
      color: 0,
      round: 0,
      adjust: 0,
      bcr: 1, // Aktifkan pengenalan barcode
      bpd: 0,
      quality: 75
    });
  };

  const startBarcodeRecog = () => {
    sendCmd({
      id: 102,
      freq: 8,
      left: 0.0,
      top: 0.0,
      right: 1.0,
      bottom: 1.0,
      flag: 2,
      content: barcodeFile
    });
    addLog("Memulai deteksi barcode...");
  };

  const stopBarcodeRecog = () => {
    sendCmd({ id: 104 });
    addLog("Deteksi barcode dihentikan.");
  };

  // Prevent rendering until hydrated to avoid mismatch with browser extensions
  if (!hasMounted) {
    return <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950" />;
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 p-4 md:p-8 dark:bg-zinc-950 dark:text-zinc-50">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header & Koneksi */}
        <header className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6 dark:bg-zinc-900 dark:border-zinc-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-zinc-800 flex items-center gap-2 dark:text-zinc-100">
                <Camera className="text-blue-600" /> Dashboard Pemindai CZUR
              </h1>
              <p className="text-zinc-500 text-sm">Implementasi Next.js untuk CZUR SDK</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ConnectionBtn label="CMD" active={connections.cmd} onClick={() => connectSvc('cmd', 25014)} />
              <ConnectionBtn label="Main Cam" active={connections.main} onClick={() => connectSvc('main', 9999)} />
              <ConnectionBtn label="Side Cam" active={connections.side} onClick={() => connectSvc('side', 10001)} />
              <ConnectionBtn label="IR Cam" active={connections.ir} onClick={() => connectSvc('ir', 10002)} />
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Kolom Kiri: Pratinjau */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-black rounded-2xl overflow-hidden shadow-xl aspect-video relative">
              <canvas ref={mainCanvas} width={640} height={480} className="w-full h-full object-contain" />
              <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${connections.main ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                Pratinjau Kamera Utama
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-zinc-800 rounded-xl overflow-hidden aspect-video relative">
                <canvas ref={sideCanvas} width={640} height={360} className="w-full h-full object-contain opacity-80" />
                <div className="absolute bottom-2 left-2 text-[10px] text-white/70 bg-black/30 px-2 rounded">Kamera Samping</div>
              </div>
              <div className="bg-zinc-800 rounded-xl overflow-hidden aspect-video relative">
                <canvas ref={irCanvas} width={640} height={360} className="w-full h-full object-contain opacity-80" />
                <div className="absolute bottom-2 left-2 text-[10px] text-white/70 bg-black/30 px-2 rounded">Kamera Inframerah</div>
              </div>
            </div>
            
            {/* Bagian Log Terminal */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden h-48 flex flex-col dark:bg-zinc-900 dark:border-zinc-800">
              <div className="bg-zinc-50 px-4 py-2 border-b border-zinc-200 flex items-center justify-between dark:bg-zinc-800 dark:border-zinc-700">
                <span className="text-xs font-semibold text-zinc-600 flex items-center gap-2 uppercase tracking-wider dark:text-zinc-300">
                  <Terminal size={14}/> Log Terminal
                </span>
                <button onClick={() => setLogs([])} className="text-[10px] text-zinc-400 hover:text-zinc-600 uppercase font-bold">Bersihkan</button>
              </div>
              <div className="p-4 overflow-y-auto font-mono text-sm space-y-1 flex-grow">
                {logs.length === 0 ? (
                  <p className="text-zinc-300 italic">Menunggu aktivitas...</p>
                ) : (
                  logs.map((log, i) => (
                    <div key={i} className={`${i === 0 ? 'text-blue-600 font-semibold' : 'text-zinc-500'}`}>
                      {log}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Kontrol */}
          <div className="space-y-6">
            
            {/* Kartu SDK & Lisensi */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <Key size={16}/> Lisensi SDK
              </h3>
              <input 
                type="text" 
                value={license}
                onChange={(e) => setLicense(e.target.value)}
                placeholder="Masukkan Kode Lisensi..." 
                className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all dark:bg-zinc-800 dark:border-zinc-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <button onClick={initializePlugin} className="bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-xl text-sm font-medium transition-colors">
                  Inisialisasi
                </button>
                <button onClick={deletePlugin} className="bg-zinc-100 hover:bg-zinc-200 text-zinc-600 py-2 rounded-xl text-sm font-medium transition-colors dark:bg-zinc-800 dark:text-zinc-300">
                  Hapus
                </button>
              </div>
              <div className="pt-2 border-t border-zinc-100 space-y-2 dark:border-zinc-800">
                <DataRow label="SDK Ver" value={sdkVersion} onQuery={() => sendCmd({id: 129})} />
                <DataRow label="Model" value={scannerModel} onQuery={getDeviceModel} />
                <DataRow label="ID Scanner" value={deviceId} onQuery={getDeviceID} />
              </div>
            </div>

            {/* Kartu Kontrol Kamera */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <Settings size={16}/> Pengaturan Kamera
              </h3>
              <div className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl dark:bg-zinc-800">
                <span className="text-sm font-medium">Mode Lebar A4</span>
                <button 
                  onClick={() => setA4(!isA4)}
                  className={`w-12 h-6 rounded-full transition-colors relative ${isA4 ? 'bg-blue-600' : 'bg-zinc-300'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${isA4 ? 'left-7' : 'left-1'}`} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => openCamera(0)} className="bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 py-3 rounded-xl text-xs font-bold uppercase tracking-tighter dark:bg-green-950 dark:border-green-900 dark:text-green-400">
                  Aktifkan Kamera
                </button>
                <button onClick={() => closeCamera(0)} className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-3 rounded-xl text-xs font-bold uppercase tracking-tighter dark:bg-red-950 dark:border-red-900 dark:text-red-400">
                  Matikan Kamera
                </button>
              </div>
            </div>

            {/* Kartu Pengenalan Barcode */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-6 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <ScanBarcode size={16}/> Pengenalan Barcode
              </h3>
              
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-zinc-400 uppercase ml-1">Path File Target</label>
                  <input 
                    type="text" 
                    value={barcodeFile}
                    onChange={(e) => setBarcodeFile(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg outline-none dark:bg-zinc-800 dark:border-zinc-700"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={startBarcodeRecog} className="bg-zinc-900 text-white py-3 rounded-xl text-xs font-bold uppercase hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900">
                    Mulai Deteksi
                  </button>
                  <button onClick={stopBarcodeRecog} className="bg-zinc-100 text-zinc-600 py-3 rounded-xl text-xs font-bold uppercase hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400">
                    Berhenti
                  </button>
                </div>
                
                <button 
                  onClick={grabBase64}
                  className="w-full bg-blue-50 text-blue-700 border border-blue-100 py-3 rounded-xl text-xs font-bold uppercase hover:bg-blue-100 dark:bg-blue-950 dark:border-blue-900 dark:text-blue-400"
                >
                  Ambil Base64 & BCR
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

// --- Komponen Helper Kecil ---

function ConnectionBtn({ label, active, onClick }) {
  return (
    <button 
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all border ${
        active 
          ? 'bg-green-50 border-green-200 text-green-700 dark:bg-green-950 dark:border-green-900 dark:text-green-400' 
          : 'bg-white border-zinc-200 text-zinc-400 hover:border-blue-300 hover:text-blue-500 dark:bg-zinc-900 dark:border-zinc-800'
      }`}
    >
      <div className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-green-500' : 'bg-zinc-300'}`} />
      {label}
    </button>
  );
}

function DataRow({ label, value, onQuery }) {
  return (
    <div className="flex items-center gap-2">
      <button 
        onClick={onQuery}
        className="p-1 bg-zinc-100 rounded hover:bg-zinc-200 text-zinc-500 dark:bg-zinc-800 dark:hover:bg-zinc-700"
      >
        <Activity size={12} />
      </button>
      <div className="flex-grow flex justify-between items-center text-xs">
        <span className="text-zinc-400 font-medium">{label}:</span>
        <span className="text-zinc-700 font-mono truncate max-w-[120px] dark:text-zinc-300">{value || "---"}</span>
      </div>
    </div>
  );
}