import { useState, useEffect, useCallback, useRef } from "react";

// ────────────────────────────────────────
// Types
// ────────────────────────────────────────
interface TileData {
  id: number;
  value: number;
  row: number;
  col: number;
}

interface AnnotatedTile extends TileData {
  isNew?: boolean;
  isMerged?: boolean;
}

type Dir = "up" | "down" | "left" | "right";

// ────────────────────────────────────────
// Constants
// ────────────────────────────────────────
const GRID = 4;
const SLIDE_MS = 150;

const TILE_COLORS: Record<number, { bg: string; text: string }> = {
  2: { bg: "#eee4da", text: "#776e65" },
  4: { bg: "#ede0c8", text: "#776e65" },
  8: { bg: "#f2b179", text: "#f9f6f2" },
  16: { bg: "#f59563", text: "#f9f6f2" },
  32: { bg: "#f67c5f", text: "#f9f6f2" },
  64: { bg: "#f65e3b", text: "#f9f6f2" },
  128: { bg: "#edcf72", text: "#f9f6f2" },
  256: { bg: "#edcc61", text: "#f9f6f2" },
  512: { bg: "#edc850", text: "#f9f6f2" },
  1024: { bg: "#edc53f", text: "#f9f6f2" },
  2048: { bg: "#edc22e", text: "#f9f6f2" },
  4096: { bg: "#3c3a32", text: "#f9f6f2" },
  8192: { bg: "#2d2b24", text: "#f9f6f2" },
};

function tileAppearance(value: number) {
  return TILE_COLORS[value] || { bg: "#3c3a32", text: "#f9f6f2" };
}

function tileFontSize(value: number, cellPx: number): string {
  const base = cellPx * 0.45;
  if (value < 100) return `${base}px`;
  if (value < 1000) return `${base * 0.78}px`;
  if (value < 10000) return `${base * 0.62}px`;
  return `${base * 0.5}px`;
}

// ────────────────────────────────────────
// Game Logic (pure)
// ────────────────────────────────────────
let nextId = 0;

function freshTile(row: number, col: number, val?: number): TileData {
  return {
    id: nextId++,
    value: val ?? (Math.random() < 0.9 ? 2 : 4),
    row,
    col,
  };
}

function emptySlots(tiles: TileData[]): [number, number][] {
  const taken = new Set(tiles.map((t) => t.row * GRID + t.col));
  const out: [number, number][] = [];
  for (let r = 0; r < GRID; r++)
    for (let c = 0; c < GRID; c++)
      if (!taken.has(r * GRID + c)) out.push([r, c]);
  return out;
}

function spawn(tiles: TileData[]): TileData | null {
  const slots = emptySlots(tiles);
  if (!slots.length) return null;
  const [r, c] = slots[Math.floor(Math.random() * slots.length)];
  return freshTile(r, c);
}

function movesExist(tiles: TileData[]): boolean {
  if (tiles.length < GRID * GRID) return true;
  const g: number[][] = Array.from({ length: GRID }, () =>
    Array(GRID).fill(0)
  );
  for (const t of tiles) g[t.row][t.col] = t.value;
  for (let r = 0; r < GRID; r++)
    for (let c = 0; c < GRID; c++) {
      if (c < GRID - 1 && g[r][c] === g[r][c + 1]) return true;
      if (r < GRID - 1 && g[r][c] === g[r + 1][c]) return true;
    }
  return false;
}

interface MoveResult {
  phase1: TileData[];
  phase2: AnnotatedTile[];
  score: number;
  moved: boolean;
  over: boolean;
}

function doSlide(currentTiles: TileData[], dir: Dir): MoveResult {
  const dr = dir === "up" ? -1 : dir === "down" ? 1 : 0;
  const dc = dir === "left" ? -1 : dir === "right" ? 1 : 0;

  const grid: (TileData | null)[][] = Array.from({ length: GRID }, () =>
    Array(GRID).fill(null)
  );
  for (const t of currentTiles) grid[t.row][t.col] = { ...t };

  const rows = dr > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  const cols = dc > 0 ? [3, 2, 1, 0] : [0, 1, 2, 3];

  const p1: TileData[] = [];
  const merges: { src: number; tgt: number; val: number }[] = [];
  let gained = 0;
  let moved = false;
  const merged = new Set<string>();

  for (const r of rows) {
    for (const c of cols) {
      const tile = grid[r][c];
      if (!tile) continue;

      let nr = r,
        nc = c;

      while (true) {
        const tr = nr + dr,
          tc = nc + dc;
        if (tr < 0 || tr >= GRID || tc < 0 || tc >= GRID) break;
        const cell = grid[tr][tc];
        if (!cell) {
          nr = tr;
          nc = tc;
        } else if (
          cell.value === tile.value &&
          !merged.has(`${tr},${tc}`)
        ) {
          nr = tr;
          nc = tc;
          break;
        } else {
          break;
        }
      }

      if (nr !== r || nc !== c) {
        moved = true;
        grid[r][c] = null;
        const target = grid[nr][nc];

        if (target) {
          const nv = tile.value * 2;
          gained += nv;
          merged.add(`${nr},${nc}`);
          // Source tile slides to target position (for animation)
          p1.push({ ...tile, row: nr, col: nc });
          merges.push({ src: tile.id, tgt: target.id, val: nv });
          // Update target value in grid for subsequent merge checks
          target.value = nv;
        } else {
          const mt = { ...tile, row: nr, col: nc };
          grid[nr][nc] = mt;
          p1.push(mt);
        }
      } else {
        p1.push({ ...tile });
      }
    }
  }

  // Phase 2: remove consumed tiles, apply value updates, spawn new tile
  const srcSet = new Set(merges.map((m) => m.src));
  const updates = new Map(merges.map((m) => [m.tgt, m.val]));
  const p2: AnnotatedTile[] = p1
    .filter((t) => !srcSet.has(t.id))
    .map((t) => {
      const v = updates.get(t.id);
      return v !== undefined
        ? { ...t, value: v, isMerged: true }
        : { ...t };
    });

  const nt = spawn(p2);
  if (nt) p2.push({ ...nt, isNew: true });

  return { phase1: p1, phase2: p2, score: gained, moved, over: !movesExist(p2) };
}

function initTiles(): TileData[] {
  nextId = 0;
  const t: TileData[] = [];
  const a = spawn(t);
  if (a) t.push(a);
  const b = spawn(t);
  if (b) t.push(b);
  return t;
}

// ────────────────────────────────────────
// Components
// ────────────────────────────────────────

function ScoreBox({
  label,
  value,
  bumped,
}: {
  label: string;
  value: number;
  bumped?: boolean;
}) {
  return (
    <div
      className={`bg-[#bbada0] rounded-lg px-4 py-1.5 text-center min-w-[75px] ${
        bumped ? "score-bump" : ""
      }`}
    >
      <div className="text-[10px] font-bold text-[#eee4da] tracking-[0.1em] uppercase">
        {label}
      </div>
      <div className="text-xl font-extrabold text-white leading-tight">
        {value.toLocaleString()}
      </div>
    </div>
  );
}

function Tile({
  tile,
  cellPx,
  gap,
}: {
  tile: AnnotatedTile;
  cellPx: number;
  gap: number;
}) {
  const x = gap + tile.col * (cellPx + gap);
  const y = gap + tile.row * (cellPx + gap);
  const { bg, text } = tileAppearance(tile.value);
  const fs = tileFontSize(tile.value, cellPx);
  const animCls = tile.isNew ? "tile-new" : tile.isMerged ? "tile-merged" : "";

  return (
    <div
      className="absolute"
      style={{
        transform: `translate(${x}px, ${y}px)`,
        width: cellPx,
        height: cellPx,
        transition: `transform ${SLIDE_MS}ms ease-in-out`,
        zIndex: tile.isMerged ? 10 : tile.isNew ? 20 : 1,
      }}
    >
      <div
        className={`w-full h-full rounded-[6px] flex items-center justify-center font-extrabold ${animCls}`}
        style={{
          backgroundColor: bg,
          color: text,
          fontSize: fs,
          lineHeight: 1,
        }}
      >
        {tile.value}
      </div>
    </div>
  );
}

// ────────────────────────────────────────
// Main App
// ────────────────────────────────────────

export default function App() {
  const [tiles, setTiles] = useState<AnnotatedTile[]>(() => initTiles());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => {
    try {
      const s = localStorage.getItem("2048-best");
      return s ? parseInt(s, 10) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [over, setOver] = useState(false);
  const [won, setWon] = useState(false);
  const [keepGoing, setKeepGoing] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [scoreBumped, setScoreBumped] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const timeoutRef = useRef<number>(0);
  const [dims, setDims] = useState({ cell: 0, gap: 0 });

  // Responsive board sizing via ResizeObserver
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const calc = () => {
      const w = el.offsetWidth;
      const gap = Math.round(w * 0.026);
      const cell = Math.floor((w - (GRID + 1) * gap) / GRID);
      setDims({ cell, gap });
    };
    calc();
    const obs = new ResizeObserver(calc);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Core move handler
  const doMove = useCallback(
    (dir: Dir) => {
      if (animating || over || (won && !keepGoing)) return;
      const res = doSlide(tiles, dir);
      if (!res.moved) return;

      setAnimating(true);
      // Phase 1: slide tiles to new positions (CSS transition animates)
      setTiles(res.phase1);

      // Phase 2: after slide animation, resolve merges & spawn
      timeoutRef.current = window.setTimeout(() => {
        setTiles(res.phase2);
        if (res.score > 0) {
          setScoreBumped(true);
          setTimeout(() => setScoreBumped(false), 200);
        }
        setScore((s) => {
          const ns = s + res.score;
          setBest((b) => {
            const nb = Math.max(b, ns);
            try {
              localStorage.setItem("2048-best", String(nb));
            } catch {
              /* ignore */
            }
            return nb;
          });
          return ns;
        });
        if (!won && res.phase2.some((t) => t.value >= 2048)) setWon(true);
        setOver(res.over);
        setAnimating(false);
      }, SLIDE_MS);
    },
    [tiles, animating, over, won, keepGoing]
  );

  // Keyboard controls
  useEffect(() => {
    const keyMap: Record<string, Dir> = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
    };
    const handler = (e: KeyboardEvent) => {
      const d = keyMap[e.key];
      if (d) {
        e.preventDefault();
        doMove(d);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [doMove]);

  // Touch / swipe controls
  const onTouchStart = (e: React.TouchEvent) => {
    touchRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    touchRef.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    doMove(
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? "right"
          : "left"
        : dy > 0
        ? "down"
        : "up"
    );
  };

  const newGame = () => {
    clearTimeout(timeoutRef.current);
    setTiles(initTiles());
    setScore(0);
    setOver(false);
    setWon(false);
    setKeepGoing(false);
    setAnimating(false);
  };

  const { cell: cellPx, gap } = dims;

  return (
    <div className="min-h-screen bg-[#faf8ef] flex flex-col items-center justify-center p-4 select-none">
      {/* ── Header ── */}
      <div className="w-full max-w-[500px] mb-3">
        <div className="flex items-end justify-between mb-2">
          <div>
            <h1 className="text-6xl font-black text-[#776e65] leading-none tracking-tight">
              2048
            </h1>
          </div>
          <div className="flex gap-2">
            <ScoreBox label="SCORE" value={score} bumped={scoreBumped} />
            <ScoreBox label="BEST" value={best} />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-[#776e65] text-sm">
            Join the tiles, get to <b>2048!</b>
          </p>
          <button
            onClick={newGame}
            className="px-5 py-2 bg-[#8f7a66] text-white font-bold rounded-lg hover:bg-[#9f8a76] active:scale-95 transition-all text-sm cursor-pointer"
          >
            New Game
          </button>
        </div>
      </div>

      {/* ── Board ── */}
      <div
        ref={boardRef}
        className="relative w-full max-w-[500px] bg-[#bbada0] rounded-xl overflow-hidden"
        style={{ aspectRatio: "1", touchAction: "none" }}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {/* Background empty cells */}
        {Array.from({ length: GRID * GRID }, (_, i) => {
          const r = Math.floor(i / GRID),
            c = i % GRID;
          const x = gap + c * (cellPx + gap);
          const y = gap + r * (cellPx + gap);
          return (
            <div
              key={`bg-${i}`}
              className="absolute rounded-[6px]"
              style={{
                left: x,
                top: y,
                width: cellPx || 1,
                height: cellPx || 1,
                backgroundColor: "rgba(238,228,218,0.35)",
              }}
            />
          );
        })}

        {/* Live tiles */}
        {cellPx > 0 &&
          tiles.map((tile) => (
            <Tile key={tile.id} tile={tile} cellPx={cellPx} gap={gap} />
          ))}

        {/* Game Over overlay */}
        {over && (
          <div className="absolute inset-0 rounded-xl flex flex-col items-center justify-center z-50 bg-[rgba(238,228,218,0.73)] overlay-fade">
            <p className="text-5xl font-black text-[#776e65] mb-6">
              Game Over!
            </p>
            <button
              onClick={newGame}
              className="px-8 py-3 bg-[#8f7a66] text-white font-bold rounded-lg hover:bg-[#9f8a76] active:scale-95 transition-all text-lg cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Win overlay */}
        {won && !keepGoing && !over && (
          <div className="absolute inset-0 rounded-xl flex flex-col items-center justify-center z-50 bg-[rgba(237,194,46,0.5)] overlay-fade">
            <p className="text-5xl font-black text-[#f9f6f2] mb-6 drop-shadow-lg">
              You Win! 🎉
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setKeepGoing(true)}
                className="px-6 py-3 bg-[#8f7a66] text-white font-bold rounded-lg hover:bg-[#9f8a76] active:scale-95 transition-all cursor-pointer"
              >
                Keep Going
              </button>
              <button
                onClick={newGame}
                className="px-6 py-3 bg-[#8f7a66] text-white font-bold rounded-lg hover:bg-[#9f8a76] active:scale-95 transition-all cursor-pointer"
              >
                New Game
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Instructions ── */}
      <div className="mt-4 text-sm text-[#776e65] text-center max-w-[500px] space-y-2">
        <p>
          <strong>HOW TO PLAY:</strong> Use your <strong>arrow keys</strong> (
          <kbd className="px-1.5 py-0.5 bg-[#bbada0] text-white rounded text-xs">
            ← ↑ ↓ →
          </kbd>
          ) or <strong>swipe</strong> to move the tiles.
        </p>
        <p>
          When two tiles with the same number touch, they{" "}
          <strong>merge into one!</strong>
        </p>
      </div>
    </div>
  );
}
