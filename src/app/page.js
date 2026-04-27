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
  Terminal,
  FileImage,
  Layers,
  Image as ImageIcon
} from 'lucide-react';

export default function Home() {
  // --- Perbaikan Hidrasi ---
  const [hasMounted, setHasMounted] = useState(false);

  // --- State Utama ---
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

  // Referensi Canvas untuk Live Stream
  const mainCanvas = useRef(null);
  const sideCanvas = useRef(null);
  const irCanvas = useRef(null);

  // --- State Camera Function (Sesuai Screenshoot) ---
  const [camFunc, setCamFunc] = useState({
    devType: 0, // 0: Main, 1: Side, 2: IR
    filePath: "d:\\1.jpg",
    dpi: 0,
    colorMode: 0,
    keepRound: false,
    autoAdjust: false,
    readBarcode: true,
    detectBlank: false,
    jpgQuality: 75,
    tiffCompress: 1 // 1: No Compression, 4: G4, 5: LZW, 7: JPEG
  });

  // State Barcode Recognition (Khusus)
  const [barcodeFile, setBarcodeFile] = useState("d:\\1.jpg");

  // Inisialisasi di sisi klien
  useEffect(() => {
    setHasMounted(true);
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
      case 14: // Grab Image Response
        addLog(data.error === 0 ? "Pemotretan Berhasil, memproses gambar..." : `Gagal memotret: Error ${data.error}`);
        break;
      case 301: // Image saved notification
        addLog(`Gambar tersimpan: ${data.file1}`);
        break;
      case 326: // BCR Result
        addLog(`Barcode Terdeteksi: [${data.text}]`);
        break;
      case 2:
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
  const getDeviceModel = () => sendCmd({ id: 5 });
  const getDeviceID = () => sendCmd({ id: 7 });
  const openCamera = (index) => sendCmd({ id: 9, index });
  const closeCamera = (index) => sendCmd({ id: 11, index });

  // --- Camera Function Logic (ID: 13 & ID: 68) ---
  const obtainImageFile = () => {
    sendCmd({
      id: 13,
      index: camFunc.devType,
      file: camFunc.filePath,
      dpi: parseInt(camFunc.dpi),
      color: camFunc.colorMode,
      round: camFunc.keepRound ? 1 : 0,
      adjust: camFunc.autoAdjust ? 1 : 0,
      bcr: camFunc.readBarcode ? 1 : 0,
      bpd: camFunc.detectBlank ? 1 : 0,
      quality: parseInt(camFunc.jpgQuality),
      compress: camFunc.tiffCompress
    });
  };

  const obtainBase64Data = () => {
    sendCmd({
      id: 68,
      index: camFunc.devType,
      dpi: parseInt(camFunc.dpi),
      color: camFunc.colorMode,
      round: camFunc.keepRound ? 1 : 0,
      adjust: camFunc.autoAdjust ? 1 : 0,
      bcr: camFunc.readBarcode ? 1 : 0,
      bpd: camFunc.detectBlank ? 1 : 0,
      quality: parseInt(camFunc.jpgQuality)
    });
  };

  // --- Barcode Recognition Logic (ID: 102 & 104) ---
  const startBarcodeRecog = () => {
    sendCmd({
      id: 102,
      freq: 8,
      left: 0.0, top: 0.0, right: 1.0, bottom: 1.0,
      flag: 2,
      content: barcodeFile
    });
    addLog("Memulai deteksi barcode...");
  };

  const stopBarcodeRecog = () => {
    sendCmd({ id: 104 });
    addLog("Deteksi barcode dihentikan.");
  };

  if (!hasMounted) return <div className="min-h-screen bg-zinc-950" />;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 p-4 md:p-8 dark:bg-zinc-950 dark:text-zinc-50">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header & Koneksi */}
        <header className="bg-white rounded-2xl shadow-sm border border-zinc-200 p-6 dark:bg-zinc-900 dark:border-zinc-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-zinc-800 flex items-center gap-2 dark:text-zinc-100">
                <Camera className="text-blue-600" /> Dashboard CZUR Pro
              </h1>
              <p className="text-zinc-500 text-sm">Integrasi Next.js untuk SDK Pemindai</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ConnectionBtn label="CMD" active={connections.cmd} onClick={() => connectSvc('cmd', 25014)} />
              <ConnectionBtn label="Main" active={connections.main} onClick={() => connectSvc('main', 9999)} />
              <ConnectionBtn label="Side" active={connections.side} onClick={() => connectSvc('side', 10001)} />
              <ConnectionBtn label="IR" active={connections.ir} onClick={() => connectSvc('ir', 10002)} />
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Kolom Kiri: Pratinjau Kamera */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-black rounded-2xl overflow-hidden shadow-xl aspect-video relative">
              <canvas ref={mainCanvas} width={640} height={480} className="w-full h-full object-contain" />
              <div className="absolute top-4 left-4 bg-black/50 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${connections.main ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
                Live: Kamera Utama
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-zinc-800 rounded-xl overflow-hidden aspect-video relative border border-zinc-700">
                <canvas ref={sideCanvas} width={640} height={360} className="w-full h-full object-contain opacity-90" />
                <div className="absolute bottom-2 left-2 text-[10px] text-white/70 bg-black/50 px-2 py-1 rounded">Kamera Samping</div>
              </div>
              <div className="bg-zinc-800 rounded-xl overflow-hidden aspect-video relative border border-zinc-700">
                <canvas ref={irCanvas} width={640} height={360} className="w-full h-full object-contain opacity-90" />
                <div className="absolute bottom-2 left-2 text-[10px] text-white/70 bg-black/50 px-2 py-1 rounded">Inframerah</div>
              </div>
            </div>
            
            {/* Terminal Log */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden h-48 flex flex-col dark:bg-zinc-900 dark:border-zinc-800">
              <div className="bg-zinc-50 px-4 py-2 border-b border-zinc-200 flex items-center justify-between dark:bg-zinc-800 dark:border-zinc-700">
                <span className="text-xs font-semibold text-zinc-600 flex items-center gap-2 uppercase tracking-wider dark:text-zinc-300">
                  <Terminal size={14}/> Log Aktivitas
                </span>
                <button onClick={() => setLogs([])} className="text-[10px] text-zinc-400 hover:text-zinc-600 font-bold uppercase">Clear</button>
              </div>
              <div className="p-4 overflow-y-auto font-mono text-sm space-y-1 flex-grow scrollbar-thin scrollbar-thumb-zinc-300">
                {logs.length === 0 ? <p className="text-zinc-300 italic">Sistem siap...</p> : 
                  logs.map((log, i) => <div key={i} className={`${i === 0 ? 'text-blue-500' : 'text-zinc-500'}`}>{log}</div>)}
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Panel Kontrol */}
          <div className="space-y-6">
            
            {/* SDK & License */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-5 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-sm font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <Key size={16}/> Inisialisasi SDK
              </h3>
              <input 
                type="text" value={license} onChange={(e) => setLicense(e.target.value)}
                placeholder="Masukkan Lisensi..." 
                className="w-full px-4 py-2 bg-zinc-50 border border-zinc-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm dark:bg-zinc-800 dark:border-zinc-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <button onClick={initializePlugin} className="bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-xl text-xs font-bold transition-all">INITIALIZE</button>
                <button onClick={() => sendCmd({id: 3})} className="bg-zinc-100 hover:bg-zinc-200 text-zinc-600 py-2 rounded-xl text-xs font-bold transition-all dark:bg-zinc-800 dark:text-zinc-300">DELETE</button>
              </div>
              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                <DataRow label="SDK Ver" value={sdkVersion} onQuery={() => sendCmd({id: 129})} />
                <DataRow label="Scanner ID" value={deviceId} onQuery={getDeviceID} />
              </div>
            </div>

            {/* Camera Function (SESUAI SCREENSHOT) */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-5 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-xs font-bold text-red-500 uppercase tracking-widest flex items-center gap-2">
                <ImageIcon size={16}/> Camera Function
              </h3>
              
              <div className="space-y-3">
                {/* Camera Type & File Path */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">Camera Type</label>
                    <select 
                      value={camFunc.devType}
                      onChange={(e) => setCamFunc({...camFunc, devType: parseInt(e.target.value)})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700"
                    >
                      <option value={0}>Main</option>
                      <option value={1}>Side</option>
                      <option value={2}>Infrared</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">Image Format Path</label>
                    <input 
                      type="text" value={camFunc.filePath}
                      onChange={(e) => setCamFunc({...camFunc, filePath: e.target.value})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700 font-mono"
                    />
                  </div>
                </div>

                {/* DPI & Color Mode */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">DPI</label>
                    <input 
                      type="number" value={camFunc.dpi}
                      onChange={(e) => setCamFunc({...camFunc, dpi: e.target.value})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">Color Mode</label>
                    <select 
                      value={camFunc.colorMode}
                      onChange={(e) => setCamFunc({...camFunc, colorMode: parseInt(e.target.value)})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700"
                    >
                      <option value={0}>Color</option>
                      <option value={1}>Color Optimization</option>
                      <option value={2}>Grey Scale</option>
                      <option value={3}>Black & White</option>
                    </select>
                  </div>
                </div>

                {/* Opsi Checkbox (Grid) */}
                <div className="grid grid-cols-2 gap-2">
                  <Checkbox label="Keep Corners" checked={camFunc.keepRound} onChange={(v) => setCamFunc({...camFunc, keepRound: v})} />
                  <Checkbox label="Auto Adjust" checked={camFunc.autoAdjust} onChange={(v) => setCamFunc({...camFunc, autoAdjust: v})} />
                  <Checkbox label="Read Barcode" checked={camFunc.readBarcode} onChange={(v) => setCamFunc({...camFunc, readBarcode: v})} />
                  <Checkbox label="Detect Blank" checked={camFunc.detectBlank} onChange={(v) => setCamFunc({...camFunc, detectBlank: v})} />
                </div>

                {/* JPG Quality & TIFF */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">JPG Quality (0-100)</label>
                    <input 
                      type="number" value={camFunc.jpgQuality}
                      onChange={(e) => setCamFunc({...camFunc, jpgQuality: e.target.value})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-400 uppercase">TIFF Compression</label>
                    <select 
                      value={camFunc.tiffCompress}
                      onChange={(e) => setCamFunc({...camFunc, tiffCompress: parseInt(e.target.value)})}
                      className="w-full p-2 bg-zinc-50 border border-zinc-200 rounded-lg text-xs dark:bg-zinc-800 dark:border-zinc-700"
                    >
                      <option value={1}>No Compression</option>
                      <option value={4}>G4</option>
                      <option value={5}>LZW</option>
                      <option value={7}>JPEG</option>
                    </select>
                  </div>
                </div>

                {/* Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button onClick={obtainImageFile} className="bg-zinc-800 hover:bg-black text-white py-2.5 rounded-xl text-[10px] font-bold uppercase transition-all shadow-md">
                    Obtain Image File
                  </button>
                  <button onClick={obtainBase64Data} className="bg-zinc-100 hover:bg-zinc-200 text-zinc-800 py-2.5 rounded-xl text-[10px] font-bold uppercase transition-all border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700">
                    Obtain BASE64 Data
                  </button>
                </div>
              </div>
            </div>

            {/* Barcode Recognition */}
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm p-5 space-y-4 dark:bg-zinc-900 dark:border-zinc-800">
              <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                <ScanBarcode size={16}/> Barcode Recognition
              </h3>
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-zinc-400 uppercase ml-1">Path File (JPG)</label>
                  <input 
                    type="text" value={barcodeFile}
                    onChange={(e) => setBarcodeFile(e.target.value)}
                    className="w-full p-2 text-xs bg-zinc-50 border border-zinc-200 rounded-lg outline-none dark:bg-zinc-800 dark:border-zinc-700 font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={startBarcodeRecog} className="bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-[10px] font-bold uppercase transition-all">
                    START RECOGNITION
                  </button>
                  <button onClick={stopBarcodeRecog} className="bg-zinc-100 hover:bg-zinc-200 text-zinc-600 py-2.5 rounded-xl text-[10px] font-bold uppercase transition-all dark:bg-zinc-800 dark:text-zinc-300">
                    STOP
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

// --- Komponen Penunjang UI ---

function ConnectionBtn({ label, active, onClick }) {
  return (
    <button 
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-2 transition-all border ${
        active 
          ? 'bg-green-50 border-green-200 text-green-700 dark:bg-green-950 dark:border-green-900 dark:text-green-400 shadow-sm shadow-green-200/50' 
          : 'bg-white border-zinc-200 text-zinc-400 hover:border-blue-300 hover:text-blue-500 dark:bg-zinc-900 dark:border-zinc-800'
      }`}
    >
      <div className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-green-500 animate-pulse' : 'bg-zinc-300'}`} />
      {label}
    </button>
  );
}

function Checkbox({ label, checked, onChange }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer group">
      <input 
        type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="w-3.5 h-3.5 rounded border-zinc-300 text-blue-600 focus:ring-blue-500 dark:bg-zinc-800 dark:border-zinc-700"
      />
      <span className="text-[10px] font-medium text-zinc-500 group-hover:text-zinc-800 dark:group-hover:text-zinc-200 transition-colors uppercase tracking-tighter">
        {label}
      </span>
    </label>
  );
}

function DataRow({ label, value, onQuery }) {
  return (
    <div className="flex items-center gap-3">
      <button 
        onClick={onQuery}
        className="p-1.5 bg-zinc-50 rounded-lg hover:bg-zinc-200 text-zinc-400 hover:text-blue-500 transition-all dark:bg-zinc-800 dark:hover:bg-zinc-700"
      >
        <Activity size={12} />
      </button>
      <div className="flex-grow flex justify-between items-center text-[11px]">
        <span className="text-zinc-400 font-medium">{label}</span>
        <span className="text-zinc-700 font-mono font-bold dark:text-zinc-300">{value || "---"}</span>
      </div>
    </div>
  );
}