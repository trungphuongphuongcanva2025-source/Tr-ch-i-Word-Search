/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { 
  Play, 
  RotateCcw, 
  Eye, 
  EyeOff,
  Settings, 
  Download, 
  CheckCircle, 
  AlertCircle, 
  Sparkles, 
  Timer, 
  ChevronRight, 
  ChevronLeft,
  Undo,
  FileSpreadsheet,
  Users,
  Award
} from "lucide-react";

// ==========================================
// SOUND SYNTHESIS USING WEB AUDIO API
// ==========================================
const playTingSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = "sine";
    // Quick pleasant frequency slide
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    osc.frequency.exponentialRampToValueAtTime(1046.50, ctx.currentTime + 0.12); // C6
    
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (e) {
    console.warn("AudioContext failed to start:", e);
  }
};

const playBuzzSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = "triangle";
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.25);
    
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {
    console.warn("AudioContext failed to start:", e);
  }
};

const playWinSound = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const now = ctx.currentTime;
    
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.start(start);
      osc.stop(start + duration);
    };
    
    // Play a nice happy chord arpeggio
    playTone(261.63, now, 0.2);       // C4
    playTone(329.63, now + 0.1, 0.2); // E4
    playTone(392.00, now + 0.2, 0.2); // G4
    playTone(523.25, now + 0.3, 0.4); // C5
  } catch (e) {
    console.warn("AudioContext failed:", e);
  }
};

// ==========================================
// DATA DEFINITIONS & HELPERS
// ==========================================
interface WordPlacement {
  original: string;
  placed: string;
  found: boolean;
  positions: { r: number; c: number }[];
}

interface CellCoords {
  r: number;
  c: number;
}

const DEFAULT_WORDS_RAW = `PHAN UNG TOA NHIET
PHAN UNG THU NHIET
BIEN THIEN ENTHALPY
DIEU KIEN CHUAN
NHIET TAO THANH`;

// Helper to calculate cells in a straight line between two grid coordinates
const getLineCells = (start: CellCoords, end: CellCoords): CellCoords[] | null => {
  const dr = end.r - start.r;
  const dc = end.c - start.c;
  
  const absDr = Math.abs(dr);
  const absDc = Math.abs(dc);
  
  const isHorizontal = dr === 0;
  const isVertical = dc === 0;
  const isDiagonal = absDr === absDc;
  
  if (!isHorizontal && !isVertical && !isDiagonal) {
    return null; // Not a straight line in 8 directions
  }
  
  const steps = Math.max(absDr, absDc);
  const stepR = dr === 0 ? 0 : dr / steps;
  const stepC = dc === 0 ? 0 : dc / steps;
  
  const path: CellCoords[] = [];
  for (let i = 0; i <= steps; i++) {
    path.push({
      r: Math.round(start.r + i * stepR),
      c: Math.round(start.c + i * stepC)
    });
  }
  return path;
};

// Check if cell is in selection path
const isCellInPath = (r: number, c: number, path: CellCoords[]): boolean => {
  return path.some(cell => cell.r === r && cell.c === c);
};

// Format seconds into MM:SS
const formatTime = (seconds: number) => {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

// ==========================================
// MAIN COMPONENT
// ==========================================
export default function App() {
  // --- Setup Page State ---
  const [inputText, setInputText] = useState<string>(DEFAULT_WORDS_RAW);
  const [allowDiagonal, setAllowDiagonal] = useState<boolean>(true);
  const [allowReverse, setAllowReverse] = useState<boolean>(true);
  const [groupName, setGroupName] = useState<string>("");
  const [isGameActive, setIsGameActive] = useState<boolean>(false);
  
  // --- Game Play State ---
  const [grid, setGrid] = useState<string[][]>([]);
  const [wordsToFind, setWordsToFind] = useState<WordPlacement[]>([]);
  const [foundCells, setFoundCells] = useState<string[]>([]); // Keys as "r-c"
  const [errorCells, setErrorCells] = useState<string[]>([]); // Keys as "r-c"
  
  // --- Selection / Dragging state ---
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [startCell, setStartCell] = useState<CellCoords | null>(null);
  const [selectionPath, setSelectionPath] = useState<CellCoords[]>([]);
  
  // --- Game Utilities ---
  const [timeLeft, setTimeLeft] = useState<number>(600); // 10 minutes (600s)
  const [showAnswers, setShowAnswers] = useState<boolean>(false);
  const [showWinModal, setShowWinModal] = useState<boolean>(false);
  
  // Audio configuration (mute/unmute toggles)
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // --- Custom Dialog State ---
  const [dialogConfig, setDialogConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    type: "alert" | "confirm";
    onConfirm: () => void;
  } | null>(null);

  const showAlert = (title: string, message: string) => {
    setDialogConfig({
      isOpen: true,
      title,
      message,
      type: "alert",
      onConfirm: () => setDialogConfig(null)
    });
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setDialogConfig({
      isOpen: true,
      title,
      message,
      type: "confirm",
      onConfirm: () => {
        onConfirm();
        setDialogConfig(null);
      }
    });
  };

  // References
  const gridContainerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Word Counter for Setup Screen
  const wordsCount = inputText.split("\n").map(w => w.trim()).filter(w => w.length > 0).length;

  // Track if MathJax should re-render
  useEffect(() => {
    if ((window as any).MathJax?.typesetPromise) {
      (window as any).MathJax.typesetPromise().catch((err: any) => console.log("MathJax error:", err));
    }
  }, [isGameActive, showAnswers, wordsToFind]);

  // Handle countdown timer
  useEffect(() => {
    if (isGameActive && timeLeft > 0 && !showWinModal) {
      timerRef.current = setTimeout(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      // Handle timer expiration
      if (!isMuted) playBuzzSound();
      showAlert("HẾT GIỜ", "Đã hết thời gian! Hãy nhấn 'Làm lại' để bắt đầu thử thách mới nhé.");
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isGameActive, timeLeft, showWinModal]);

  // --- Word Search Grid Generation ---
  const handleStartGame = () => {
    // Normalize input to NFC (Normalization Form C) to resolve any decomposed Unicode (NFD) issues
    // which split Vietnamese characters (e.g. 'Ả', 'Ứ') into separate cells.
    const normalizedInput = inputText.normalize("NFC");
    const rawLines = normalizedInput.split("\n").map(line => line.trim()).filter(line => line.length > 0);
    
    if (rawLines.length === 0) {
      showAlert("THÔNG BÁO", "Vui lòng nhập ít nhất một từ khóa để bắt đầu chơi.");
      return;
    }
    
    if (rawLines.length > 10) {
      showAlert("GIỚI HẠN TỪ KHÓA", "Hệ thống chỉ hỗ trợ tối đa 10 từ khóa để đảm bảo hiển thị đẹp mắt.");
      return;
    }

    // Check words length
    const tooLongWords = rawLines.filter(w => w.replace(/\s+/g, "").length > 20);
    if (tooLongWords.length > 0) {
      showAlert("TỪ KHÓA QUÁ DÀI", "Mỗi từ khóa không được vượt quá 20 ký tự (không tính khoảng trắng).");
      return;
    }

    // Generate Board
    const maxWordLen = rawLines.length > 0 ? Math.max(...rawLines.map(line => line.replace(/\s+/g, "").length)) : 0;
    const R = Math.max(10, maxWordLen + 2);
    const C = Math.max(12, maxWordLen + 2);
    const placements: WordPlacement[] = rawLines.map(original => {
      // strip accents and spaces for placement. Wait, do we remove accents?
      // No! Image shows full Vietnamese letters with accents (e.g. 'È', 'Õ', 'Ở').
      // Let's remove spaces and convert to uppercase.
      const placed = original.replace(/\s+/g, "").toUpperCase();
      return {
        original,
        placed,
        found: false,
        positions: []
      };
    });

    // Sort by length descending to place longest first (increases generator success probability)
    const sortedIndices = placements
      .map((p, i) => ({ index: i, length: p.placed.length }))
      .sort((a, b) => b.length - a.length);

    // Directions vectors based on toggles
    const dirs: { dr: number; dc: number }[] = [];
    dirs.push({ dr: 0, dc: 1 }); // Horizontal L to R (Always available)
    dirs.push({ dr: 1, dc: 0 }); // Vertical T to B (Always available)

    if (allowDiagonal) {
      dirs.push({ dr: 1, dc: 1 });   // Diagonal Down-Right
      dirs.push({ dr: 1, dc: -1 });  // Diagonal Down-Left
    }

    if (allowReverse) {
      dirs.push({ dr: 0, dc: -1 });  // Horizontal R to L (Reverse)
      dirs.push({ dr: -1, dc: 0 });  // Vertical B to T (Reverse)
      if (allowDiagonal) {
        dirs.push({ dr: -1, dc: 1 });  // Diagonal Up-Right
        dirs.push({ dr: -1, dc: -1 }); // Diagonal Up-Left
      }
    }

    let generated = false;
    let finalGrid: string[][] = [];

    // Up to 100 tries to generate a fully packed, conflict-free grid
    for (let attempt = 0; attempt < 100; attempt++) {
      const tempGrid: string[][] = Array(R)
        .fill(null)
        .map(() => Array(C).fill(""));

      let success = true;

      for (const item of sortedIndices) {
        const p = placements[item.index];
        const word = p.placed;
        const len = word.length;

        // Collect all possible fitting candidate coordinates
        const candidates: { r: number; c: number; dr: number; dc: number }[] = [];

        for (let r = 0; r < R; r++) {
          for (let c = 0; c < C; c++) {
            for (const dir of dirs) {
              const endR = r + (len - 1) * dir.dr;
              const endC = c + (len - 1) * dir.dc;

              if (endR >= 0 && endR < R && endC >= 0 && endC < C) {
                // Validate if it can overlap cleanly with existing letters
                let possible = true;
                for (let i = 0; i < len; i++) {
                  const currR = r + i * dir.dr;
                  const currC = c + i * dir.dc;
                  const cellChar = tempGrid[currR][currC];
                  if (cellChar !== "" && cellChar !== word[i]) {
                    possible = false;
                    break;
                  }
                }

                if (possible) {
                  candidates.push({ r, c, dr: dir.dr, dc: dir.dc });
                }
              }
            }
          }
        }

        if (candidates.length === 0) {
          success = false;
          break; // Try entire board grid again
        }

        // Randomly choose a placement candidate
        const choice = candidates[Math.floor(Math.random() * candidates.length)];
        const savedPositions: { r: number; c: number }[] = [];

        for (let i = 0; i < len; i++) {
          const currR = choice.r + i * choice.dr;
          const currC = choice.c + i * choice.dc;
          tempGrid[currR][currC] = word[i];
          savedPositions.push({ r: currR, c: currC });
        }

        p.positions = savedPositions;
      }

      if (success) {
        // Fill empty spaces with random Vietnamese letters with authentic accents
        const vietFillerLetters = [
          "A", "À", "Á", "Ả", "Ã", "Ạ", "Ă", "Ằ", "Ắ", "Ẳ", "Ẵ", "Ặ", "Â", "Ầ", "Ấ", "Ẩ", "Ẫ", "Ậ",
          "B", "C", "D", "Đ",
          "E", "È", "É", "Ẻ", "Ẽ", "Ẹ", "Ê", "Ề", "Ế", "Ể", "Ễ", "Ệ",
          "G", "H",
          "I", "Ì", "Í", "Ỉ", "Ĩ", "Ị",
          "K", "L", "M", "N",
          "O", "Ò", "Ó", "Ỏ", "Õ", "Ọ", "Ô", "Ồ", "Ố", "Ổ", "Ỗ", "Ộ", "Ơ", "Ờ", "Ớ", "Ở", "Ỡ", "Ợ",
          "P", "Q", "R", "S", "T",
          "U", "Ù", "Ú", "Ủ", "Ũ", "Ụ", "Ư", "Ừ", "Ứ", "Ử", "Ữ", "Ự",
          "V", "X",
          "Y", "Ỳ", "Ý", "Ỷ", "Ỹ", "Ỵ"
        ];

        const normalizedFiller = vietFillerLetters.map(l => l.normalize("NFC"));

        for (let r = 0; r < R; r++) {
          for (let c = 0; c < C; c++) {
            if (tempGrid[r][c] === "") {
              tempGrid[r][c] = normalizedFiller[Math.floor(Math.random() * normalizedFiller.length)];
            }
          }
        }

        finalGrid = tempGrid;
        generated = true;
        break;
      }
    }

    if (!generated) {
      showAlert("LỖI SINH LƯỚI", "Không thể sinh lưới chữ vừa vặn với các từ khóa này. Xin vui lòng thử lại với ít từ khóa hơn hoặc từ ngắn hơn.");
      return;
    }

    // Set States
    setGrid(finalGrid);
    setWordsToFind(placements);
    setFoundCells([]);
    setErrorCells([]);
    setSelectionPath([]);
    setTimeLeft(600); // 10 minutes reset
    setShowAnswers(false);
    setShowWinModal(false);
    setIsGameActive(true);
  };

  // --- Restart current game ---
  const handleRestart = () => {
    showConfirm(
      "XÁC NHẬN LÀM LẠI",
      "Bạn có muốn làm lại màn chơi này? Tiến trình của bạn sẽ bị xóa.",
      () => {
        handleStartGame();
      }
    );
  };

  // --- Selection Event Handlers (Mouse & Touch Dragging) ---

  // Standard Mouse coordinates identifier
  const getCellFromEvent = (e: React.PointerEvent<HTMLDivElement> | PointerEvent) => {
    const target = e.target as HTMLElement;
    const cellEl = target.closest("[data-cell-coords]");
    if (cellEl) {
      const r = parseInt(cellEl.getAttribute("data-r") || "0");
      const c = parseInt(cellEl.getAttribute("data-c") || "0");
      return { r, c };
    }
    return null;
  };

  // Touch Movement Tracker (Resolves cell beneath fingerprint)
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging || !startCell) return;
    
    const touch = e.touches[0];
    const element = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!element) return;
    
    const cellEl = element.closest("[data-cell-coords]");
    if (cellEl) {
      const r = parseInt(cellEl.getAttribute("data-r") || "0");
      const c = parseInt(cellEl.getAttribute("data-c") || "0");
      
      const path = getLineCells(startCell, { r, c });
      if (path) {
        setSelectionPath(path);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Avoid double triggers
    const coords = getCellFromEvent(e);
    if (coords) {
      setIsDragging(true);
      setStartCell(coords);
      setSelectionPath([coords]);
      setErrorCells([]); // Clear error shakes immediately on click
    }
  };

  const handlePointerEnterCell = (r: number, c: number) => {
    if (!isDragging || !startCell) return;
    
    const path = getLineCells(startCell, { r, c });
    if (path) {
      setSelectionPath(path);
    }
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);

    if (selectionPath.length < 2) {
      setSelectionPath([]);
      setStartCell(null);
      return;
    }

    // Translate coordinates path into word strings (forward & backward)
    const forwardWord = selectionPath.map(cell => grid[cell.r][cell.c]).join("");
    const backwardWord = [...forwardWord].reverse().join("");

    // Find if it matches any words we need to find
    const matchingWordIndex = wordsToFind.findIndex(
      word => !word.found && (word.placed === forwardWord || word.placed === backwardWord)
    );

    if (matchingWordIndex !== -1) {
      // Word FOUND!
      const updatedWords = [...wordsToFind];
      updatedWords[matchingWordIndex].found = true;
      setWordsToFind(updatedWords);

      // Add selection cells to completed/found set permanently
      const newKeys = selectionPath.map(c => `${c.r}-${c.c}`);
      setFoundCells(prev => [...prev, ...newKeys]);

      if (!isMuted) playTingSound();

      // Check win condition
      const allFound = updatedWords.every(w => w.found);
      if (allFound) {
        setTimeout(() => {
          if (!isMuted) playWinSound();
          setShowWinModal(true);
        }, 300);
      }
    } else {
      // INCORRECT SELECTION!
      // Shake selection red, then empty selection path
      const incorrectKeys = selectionPath.map(c => `${c.r}-${c.c}`);
      setErrorCells(incorrectKeys);
      
      if (!isMuted) playBuzzSound();

      setTimeout(() => {
        setErrorCells([]);
      }, 500);
    }

    setSelectionPath([]);
    setStartCell(null);
  };

  // --- Print Styles / Word Document Export Mock ---
  const handleExportWord = () => {
    // We trigger window.print() which has beautiful styled print layout customized for templates
    window.print();
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-brand-bg font-sans p-3 sm:p-6 text-slate-800 relative select-none print:bg-white print:p-0">
      
      {/* ==========================================
          SETUP / CONFIGURATION SCREEN
          ========================================== */}
      {!isGameActive && (
        <div className="w-full max-w-2xl bg-brand-card rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_rgba(0,0,0,0.05)] border-2 border-brand-border-gray flex flex-col gap-6 animate-fade-in relative overflow-hidden">
          
          {/* Subtle Decorative Background Wave */}
          <div className="absolute top-0 right-0 w-48 h-48 bg-green-50 rounded-full blur-3xl -z-10 opacity-60"></div>
          <div className="absolute -bottom-10 -left-10 w-48 h-48 bg-blue-50 rounded-full blur-3xl -z-10 opacity-60"></div>

          {/* Heading */}
          <div className="text-center flex flex-col gap-1.5">
            <h1 className="text-2xl sm:text-4xl font-display font-black text-brand-blue tracking-[2px] uppercase">
              WORD SEARCH CUSTOM
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 font-bold font-sans">
              Công cụ tạo lưới tìm chữ tương tác, xuất bản phiếu bài tập hoàn hảo
            </p>
          </div>

          {/* Section 1: Vocabulary Input */}
          <div className="bg-brand-gray-light border-2 border-brand-border-gray rounded-2xl p-5 flex flex-col gap-3 relative">
            <div className="flex items-center justify-between">
              <span className="font-display font-extrabold text-slate-700 text-sm sm:text-base flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-brand-green" />
                Danh sách từ vựng
              </span>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                wordsCount > 10 ? "bg-red-50 text-red-600 border-red-100" : "bg-green-50 text-brand-green border-green-100"
              }`}>
                {wordsCount}/10 từ
              </span>
            </div>
            
            <textarea
              className="w-full min-h-[140px] sm:min-h-[180px] bg-white border-2 border-brand-border-gray rounded-xl p-3 text-sm sm:text-base font-mono focus:outline-none focus:ring-2 focus:ring-brand-blue transition-all shadow-sm"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Nhập danh sách từ vựng (mỗi từ một dòng)..."
            />
            
            <p className="text-[11px] text-slate-400 leading-relaxed font-sans font-medium">
              💡 Mỗi dòng là một từ khóa. Không khoảng trắng hoặc có khoảng trắng đều được (hệ thống sẽ tự loại bỏ khoảng trắng khi xếp vào lưới). Tối đa 10 từ. Mỗi từ không quá 20 ký tự.
            </p>
          </div>

          {/* Section 2: Difficulty Toggles */}
          <div className="bg-brand-gray-light border-2 border-brand-border-gray rounded-2xl p-5 flex flex-col gap-4">
            <span className="font-display font-extrabold text-slate-700 text-sm sm:text-base">
              ⚙️ Tùy chọn cấu hình độ khó
            </span>
            
            <div className="flex flex-col gap-3">
              {/* Toggle 1: Diagonal Placement */}
              <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border-2 border-brand-border-gray transition-all">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-sky-50 text-brand-blue rounded-xl border border-sky-100">
                    {/* Diagonal Arrow Icon */}
                    <svg className="w-5 h-5 transform rotate-45" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-slate-700 text-sm">Đặt từ theo đường chéo</h4>
                    <p className="text-xs text-slate-400 font-medium">Từ có thể nằm chéo xuôi/ngược, không chỉ ngang & dọc.</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={allowDiagonal} 
                    onChange={() => setAllowDiagonal(!allowDiagonal)} 
                    className="sr-only peer" 
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-green"></div>
                </label>
              </div>

              {/* Toggle 2: Reversed Placement */}
              <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border-2 border-brand-border-gray transition-all">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-orange-50 text-brand-orange rounded-xl border border-orange-100">
                    {/* Reverse Icon */}
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                    </svg>
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-slate-700 text-sm">Đặt từ ngược</h4>
                    <p className="text-xs text-slate-400 font-medium">Cho phép viết ngược từ (phải → trái, dưới → trên).</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    checked={allowReverse} 
                    onChange={() => setAllowReverse(!allowReverse)} 
                    className="sr-only peer" 
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-green"></div>
                </label>
              </div>
            </div>
          </div>

          {/* Section 3: Group Name Input */}
          <div className="flex flex-col gap-2">
            <label className="font-display font-extrabold text-slate-700 text-sm flex items-center gap-1.5 px-1">
              <Users className="w-4 h-4 text-brand-orange" />
              Tên Nhóm / Lớp (Tùy chọn hiển thị)
            </label>
            <input 
              type="text" 
              className="w-full bg-brand-gray-light border-2 border-brand-border-gray rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-blue"
              placeholder="Ví dụ: Nhóm 1, Lớp 10A2..."
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
            />
          </div>

          {/* Submit Action Buttons */}
          <div className="flex flex-col gap-3 mt-2">
            {/* Duolingo style primary green button */}
            <button
              onClick={handleStartGame}
              className="w-full bg-brand-green text-white hover:bg-[#4eb302] font-display font-black text-base sm:text-lg py-4 rounded-2xl transition-all border-b-4 border-b-brand-dark-green active:translate-y-1 active:border-b-0 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-white" />
              BẮT ĐẦU CHƠI
            </button>
            
            <button
              onClick={handleExportWord}
              className="w-full bg-white text-slate-700 hover:bg-slate-50 border-2 border-brand-border-gray border-b-4 active:translate-y-1 active:border-b-2 font-display font-bold text-sm py-3.5 rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4.5 h-4.5 text-brand-orange" />
              Xuất file Word / In đề bài
            </button>
          </div>
        </div>
      )}

      {/* ==========================================
          ACTIVE GAME SCREEN (Landscape Optimized)
          ========================================== */}
      {isGameActive && (
        <div className="w-full max-w-6xl bg-brand-card rounded-3xl p-4 sm:p-6 shadow-[0_8px_0_rgba(0,0,0,0.05)] border-2 border-brand-border-gray flex flex-col gap-4 sm:gap-6 animate-fade-in print:shadow-none print:border-none print:p-0">
          
          {/* TOP BANNER ROW */}
          <div className="flex flex-col md:flex-row items-center justify-between border-b-2 border-dashed border-brand-border-gray pb-4 gap-4 print:border-b-2 print:border-slate-300">
            
            {/* LEFT: Pink Group Banner */}
            <div className="relative h-10 px-8 bg-brand-pink text-brand-dark-pink font-display font-extrabold text-xs sm:text-sm flex items-center justify-center min-w-[160px] max-w-[240px] rounded-xl border-2 border-dashed border-brand-border-pink shadow-inner">
              <span className="uppercase tracking-wider truncate">
                NHÓM: {groupName ? groupName : "........"}
              </span>
            </div>

            {/* CENTER: Title */}
            <div className="text-center">
              <h1 className="text-2xl sm:text-3xl font-display font-black text-brand-blue tracking-[2px] uppercase">
                PHIẾU BÀI TẬP
              </h1>
            </div>

            {/* RIGHT: Teacher Sign-off */}
            <div className="flex flex-col items-end md:items-end text-center md:text-right">
              <span className="text-xs text-slate-400 font-sans tracking-wider font-semibold">Giáo viên:</span>
              <span className="font-cursive text-xl sm:text-2xl text-slate-800 leading-none mt-1 select-text">
                Nguyễn Trung Phương
              </span>
            </div>
          </div>

          {/* STATUS ROW: Timer, Sound Controller, Setup shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-gray-light p-3 rounded-2xl border border-brand-border-gray print:hidden">
            {/* Timer and Progress bar */}
            <div className="flex items-center gap-3 flex-1 min-w-[240px]">
              <div className="flex items-center gap-1.5 bg-white text-slate-800 font-bold px-3 py-1.5 rounded-lg border-2 border-brand-border-gray">
                <Timer className="w-4 h-4 text-brand-orange animate-pulse" />
                <span className="font-mono text-sm sm:text-base tracking-widest">{formatTime(timeLeft)}</span>
              </div>
              {/* Progress Bar Container */}
              <div className="h-3 flex-1 bg-slate-200 rounded-full overflow-hidden border border-brand-border-gray relative">
                <div 
                  className="h-full transition-all duration-1000 rounded-full bg-gradient-to-r from-[#FFD600] to-[#FF9600]"
                  style={{ width: `${(timeLeft / 600) * 100}%` }}
                ></div>
              </div>
            </div>

            {/* Utility Toggles */}
            <div className="flex items-center gap-2">
              {/* Mute button */}
              <button 
                onClick={() => setIsMuted(!isMuted)}
                className={`p-2 rounded-xl border transition-all ${
                  isMuted 
                    ? "bg-red-50 border-red-200 text-red-500" 
                    : "bg-white border-brand-border-gray text-slate-600 hover:bg-slate-50"
                }`}
                title={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
              >
                {isMuted ? (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                  </svg>
                )}
              </button>

              {/* Settings back shortcut */}
              <button
                onClick={() => {
                  showConfirm(
                    "QUAY LẠI CÀI ĐẶT",
                    "Quay lại màn hình cài đặt sẽ xóa trò chơi hiện tại. Bạn có chắc chắn?",
                    () => {
                      setIsGameActive(false);
                    }
                  );
                }}
                className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-600 border border-brand-border-gray rounded-xl transition-all text-xs sm:text-sm font-bold shadow-sm"
              >
                <Settings className="w-4 h-4" />
                Đổi từ khóa
              </button>
            </div>
          </div>

          {/* TWO COLUMN GRID LAYOUT */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
            
            {/* COLUMN 1: WORD SEARCH GRID (Left) */}
            <div className="flex flex-col items-center justify-center w-full">
              
              {/* Interaction Canvas Layer wrapping the puzzle grid */}
              <div 
                ref={gridContainerRef}
                className="relative bg-brand-card p-3 sm:p-5 rounded-3xl border-2 border-brand-border-gray shadow-[0_8px_0_rgba(0,0,0,0.05)] flex items-center justify-center touch-none print:p-0 print:border-none print:shadow-none w-full"
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                onTouchMove={handleTouchMove}
                onTouchEnd={handlePointerUp}
              >
                
                {/* Dynamic Word Grid container */}
                <div 
                  className="grid gap-1.5 sm:gap-2.5 max-w-full w-full"
                  style={{ gridTemplateColumns: `repeat(${grid[0]?.length || 12}, minmax(0, 1fr))` }}
                >
                  {grid.map((rowArr, rIdx) => 
                    rowArr.map((letter, cIdx) => {
                      const cellKey = `${rIdx}-${cIdx}`;
                      
                      // Active dragging highlights
                      const isActiveInDrag = isCellInPath(rIdx, cIdx, selectionPath);
                      
                      // Permanently found word cells (Green)
                      const isFound = foundCells.includes(cellKey);
                      
                      // Erroneous cell flashes (Red)
                      const isError = errorCells.includes(cellKey);
                      
                      // Answer revealing highlights (Orange)
                      const isAnswerKey = showAnswers && wordsToFind.some(
                        w => w.positions.some(pos => pos.r === rIdx && pos.c === cIdx)
                      );

                      // Combine visual state priorities
                      let cellClass = "bg-brand-gray-light text-brand-text hover:bg-slate-100 border-brand-border-gray border-b-3 hover:translate-y-[1px]";
                      
                      if (isActiveInDrag) {
                        cellClass = "bg-brand-blue text-white border-brand-dark-blue border-b-3 translate-y-[2px] scale-95 shadow-inner";
                      } else if (isError) {
                        cellClass = "bg-[#FF4B4B] text-white border-[#C42424] border-b-0 translate-y-[4px] animate-shake";
                      } else if (isFound) {
                        cellClass = "bg-brand-green text-white border-brand-dark-green border-b-3 shadow-md";
                      } else if (isAnswerKey) {
                        cellClass = "bg-brand-orange text-white border-brand-dark-orange border-b-3 font-extrabold";
                      }

                      const colCount = grid[0]?.length || 12;
                      const fontSizeClass = colCount > 15 
                        ? "text-[10px] sm:text-sm md:text-base" 
                        : colCount > 12 
                          ? "text-xs sm:text-base md:text-lg" 
                          : "text-sm sm:text-lg";

                      return (
                        <div
                          key={cellKey}
                          data-cell-coords="true"
                          data-r={rIdx}
                          data-c={cIdx}
                          onPointerEnter={() => handlePointerEnterCell(rIdx, cIdx)}
                          className={`flex items-center justify-center font-display font-bold ${fontSizeClass} rounded-lg border-x border-t border-brand-border-gray transition-all duration-75 select-none ${cellClass} aspect-square print:border print:border-slate-300 print:text-black print:bg-white print:translate-y-0 print:border-b-1`}
                        >
                          {letter}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* COLUMN 2: WORDS LIST PANEL (Right) */}
            <div className="flex flex-col gap-4 h-full print:border print:border-slate-300 print:p-4 print:rounded-2xl w-full">
              
              {/* Paper cut-out styled word card */}
              <div className="bg-brand-card border-2 border-brand-border-gray rounded-3xl p-5 shadow-[0_8px_0_rgba(0,0,0,0.05)] flex-1 min-h-[300px] flex flex-col gap-4">
                <div className="flex items-center justify-between border-b-2 border-dashed border-brand-border-gray pb-2">
                  <span className="font-display font-extrabold text-slate-400 text-xs sm:text-sm tracking-wider flex items-center gap-1.5">
                    <Award className="w-5 h-5 text-pink-500" />
                    DANH SÁCH TỪ KHÓA
                  </span>
                  <span className="text-xs text-brand-green font-bold bg-green-50 px-2 py-1 rounded-lg border border-green-100">
                    Đã tìm: {wordsToFind.filter(w => w.found).length}/{wordsToFind.length}
                  </span>
                </div>

                {/* Vertical scrollable Word list */}
                <div className="flex flex-col gap-2 overflow-y-auto max-h-[320px] pr-1.5">
                  {wordsToFind.map((wordObj, idx) => {
                    return (
                      <div 
                        key={idx}
                        className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                          wordObj.found 
                            ? "bg-green-50 border-green-200 text-brand-green line-through decoration-brand-green opacity-60" 
                            : "bg-brand-gray-light border-brand-border-gray text-slate-700 hover:translate-x-1"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs sm:text-sm">
                            {wordObj.found ? "✓ " : "• "}
                          </span>
                          {/* Supports MathJax dynamically inside labels */}
                          <span className={`font-display font-bold text-xs sm:text-sm tracking-wide uppercase select-text ${wordObj.found ? 'line-through' : ''}`}>
                            {wordObj.original}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Educational Helper Legend underneath keywords */}
                <div className="mt-auto pt-3 border-t border-dashed border-brand-border-gray text-[11px] text-slate-400 flex flex-col gap-1.5 font-sans">
                  <div className="flex items-center gap-1 font-semibold text-slate-500">
                    <span>💡 Kiến thức liên quan:</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 font-medium leading-normal">
                    <li>{"Phản ứng tỏa nhiệt có $\\Delta H < 0$"}</li>
                    <li>{"Phản ứng thu nhiệt có $\\Delta H > 0$"}</li>
                    <li>{"Điều kiện chuẩn: $298\\text{ K}$, $1\\text{ bar}$"}</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* LOWER ROW CONTROL PILL BUTTONS */}
          <div className="flex flex-wrap items-center justify-center gap-3 mt-4 print:hidden">
            {/* Restart Button */}
            <button
              onClick={handleRestart}
              className="px-6 py-3.5 bg-[#E5E5E5] hover:bg-slate-300 text-[#4B4B4B] font-display font-bold text-sm sm:text-base rounded-2xl transition-all border-b-4 border-b-[#C0C0C0] active:translate-y-1 active:border-b-0 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4.5 h-4.5" />
              LÀM LẠI
            </button>

            {/* Answer Key Toggle (Orange themed) */}
            <button
              onClick={() => setShowAnswers(!showAnswers)}
              className="px-6 py-3.5 bg-brand-orange hover:bg-amber-600 text-white font-display font-bold text-sm sm:text-base rounded-2xl transition-all border-b-4 border-b-brand-dark-orange active:translate-y-1 active:border-b-0 flex items-center gap-1.5 cursor-pointer"
            >
              {showAnswers ? (
                <>
                  <EyeOff className="w-4.5 h-4.5" />
                  ẨN ĐÁP ÁN
                </>
              ) : (
                <>
                  <Eye className="w-4.5 h-4.5" />
                  XEM ĐÁP ÁN
                </>
              )}
            </button>

            {/* Export worksheet/Print */}
            <button
              onClick={handleExportWord}
              className="px-6 py-3.5 bg-brand-green hover:bg-[#4eb302] text-white font-display font-bold text-sm sm:text-base rounded-2xl transition-all border-b-4 border-b-brand-dark-green active:translate-y-1 active:border-b-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4.5 h-4.5" />
              IN PHIẾU BÀI TẬP
            </button>
          </div>
        </div>
      )}

      {/* ==========================================
          CONGRATULATIONS WIN MODAL & CONFETTI
          ========================================== */}
      {showWinModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          
          {/* Confetti simulation overlay */}
          <ConfettiShower />

          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center border-2 border-green-200 shadow-2xl relative overflow-hidden flex flex-col gap-5">
            {/* Visual fireworks */}
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600 border border-green-200">
              <Award className="w-10 h-10 animate-bounce" />
            </div>

            <div className="flex flex-col gap-2">
              <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-green-600">
                XUẤT SẮC!
              </h2>
              <p className="text-slate-600 text-sm sm:text-base font-semibold">
                Bạn đã tìm thấy toàn bộ từ khóa thành công trước khi hết giờ!
              </p>
            </div>

            {/* Stat Box */}
            <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 flex flex-col gap-1 text-xs sm:text-sm font-semibold text-slate-500">
              <div className="flex justify-between">
                <span>Thời gian còn lại:</span>
                <span className="font-mono font-extrabold text-slate-800">{formatTime(timeLeft)}</span>
              </div>
              <div className="flex justify-between border-t border-dashed border-slate-200 pt-2 mt-2">
                <span>Số từ khóa tìm được:</span>
                <span className="font-extrabold text-emerald-600">{wordsToFind.length}/{wordsToFind.length}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={() => {
                  setShowWinModal(false);
                  setIsGameActive(false);
                }}
                className="w-full bg-[#58CC02] text-white hover:bg-[#4eb302] font-display font-bold py-3.5 rounded-2xl transition-all shadow-[0_4px_0_#429902] active:translate-y-1 active:shadow-none cursor-pointer"
              >
                Trở lại Cài đặt
              </button>
              
              <button
                onClick={() => {
                  setShowWinModal(false);
                  handleStartGame();
                }}
                className="w-full bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 font-display font-bold py-3 rounded-2xl transition-all cursor-pointer"
              >
                Chơi lại lượt mới
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable template element - Hidden in browser viewport, visible inside @media print */}
      <div className="hidden print:block absolute top-0 left-0 w-full p-4 font-sans bg-white text-black text-xs">
        <div className="text-center mb-6">
          <h1 className="text-xl font-bold uppercase tracking-wider">Phiếu Bài Tập Tìm Chữ (Word Search)</h1>
          <p className="text-xs text-gray-500 mt-1">{"Chủ đề: Nhiệt Hóa Học & Biến Thiên Enthalpy ($\\Delta_r H^o_{298}$)"}</p>
          <div className="flex justify-between w-full max-w-md mx-auto mt-4 text-xs font-semibold border-b border-gray-300 pb-2">
            <span>Họ và tên: .............................................................</span>
            <span>Nhóm/Lớp: {groupName ? groupName : "........"}</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-6">
          {/* Print grid */}
          <div 
            className="grid gap-2 p-4 border border-gray-400 bg-white rounded-lg"
            style={{ gridTemplateColumns: `repeat(${grid[0]?.length || 12}, minmax(0, 1fr))` }}
          >
            {grid.map((rowArr, rIdx) => 
              rowArr.map((letter, cIdx) => (
                <div key={`${rIdx}-${cIdx}`} className="w-6 h-6 flex items-center justify-center font-bold text-sm border border-gray-200">
                  {letter}
                </div>
              ))
            )}
          </div>

          {/* Print list */}
          <div className="w-full max-w-lg mt-4">
            <h3 className="font-bold border-b border-gray-300 pb-1 mb-2">DANH SÁCH TỪ CẦN TÌM:</h3>
            <div className="grid grid-cols-2 gap-2 text-xs uppercase font-mono">
              {wordsToFind.map((word, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 bg-black rounded-full"></span>
                  <span>{word.original}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ==========================================
          CUSTOM NOTIFICATION / CONFIRMATION MODAL
          ========================================== */}
      {dialogConfig?.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in print:hidden" style={{ zIndex: 9999 }}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center border-2 border-brand-border-gray shadow-2xl flex flex-col gap-5">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto border-2 ${
              dialogConfig.type === "confirm"
                ? "bg-amber-50 border-amber-200 text-brand-orange"
                : "bg-red-50 border-red-200 text-red-500"
            }`}>
              <AlertCircle className="w-8 h-8" />
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="text-xl sm:text-2xl font-display font-extrabold text-slate-800 tracking-tight uppercase">
                {dialogConfig.title}
              </h3>
              <p className="text-slate-500 text-sm sm:text-base font-bold leading-relaxed">
                {dialogConfig.message}
              </p>
            </div>

            <div className="flex gap-3 mt-1">
              {dialogConfig.type === "confirm" ? (
                <>
                  <button
                    onClick={() => setDialogConfig(null)}
                    className="flex-1 py-3 bg-[#E5E5E5] hover:bg-slate-300 text-[#4B4B4B] font-display font-bold text-sm rounded-2xl transition-all border-b-4 border-b-[#C0C0C0] active:translate-y-1 active:border-b-0 cursor-pointer"
                  >
                    HỦY BỎ
                  </button>
                  <button
                    onClick={dialogConfig.onConfirm}
                    className="flex-1 py-3 bg-brand-green text-white hover:bg-[#4eb302] font-display font-bold text-sm rounded-2xl transition-all border-b-4 border-b-brand-dark-green active:translate-y-1 active:border-b-0 cursor-pointer"
                  >
                    ĐỒNG Ý
                  </button>
                </>
              ) : (
                <button
                  onClick={dialogConfig.onConfirm}
                  className="w-full py-3 bg-brand-blue text-white hover:bg-sky-600 font-display font-bold text-sm rounded-2xl transition-all border-b-4 border-b-brand-dark-blue active:translate-y-1 active:border-b-0 cursor-pointer"
                >
                  OK
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// PURE REACT LIGHTWEIGHT CONFETTI SHOWER
// ==========================================
function ConfettiShower() {
  const [pieces, setPieces] = useState<any[]>([]);

  useEffect(() => {
    const colors = ["#FFC107", "#E91E63", "#00BCD4", "#4CAF50", "#9C27B0", "#FF5722"];
    const generated = Array(100).fill(null).map((_, i) => ({
      id: i,
      x: Math.random() * 100, // percentage left
      y: Math.random() * -30 - 10, // above screen
      size: Math.random() * 8 + 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      delay: Math.random() * 5,
      duration: Math.random() * 3 + 2,
      rotation: Math.random() * 360,
      sway: Math.random() * 20 - 10
    }));
    setPieces(generated);
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-10">
      {pieces.map((p) => (
        <div
          key={p.id}
          className="absolute rounded-sm animate-fall"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.color,
            transform: `rotate(${p.rotation}deg)`,
            opacity: 0.8,
            animation: `fall ${p.duration}s linear infinite`,
            animationDelay: `${p.delay}s`,
            "--sway": `${p.sway}px`
          } as any}
        ></div>
      ))}
      <style>{`
        @keyframes fall {
          0% {
            transform: translateY(0) rotate(0deg) translateX(0);
          }
          50% {
            transform: translateY(50vh) rotate(180deg) translateX(var(--sway));
          }
          100% {
            transform: translateY(105vh) rotate(360deg) translateX(0);
          }
        }
      `}</style>
    </div>
  );
}
