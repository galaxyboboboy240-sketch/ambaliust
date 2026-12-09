import { useState } from 'react';
import { DoorClosed, Play, RotateCcw, X } from 'lucide-react';
import { formatGameTime, formatRupiah } from '../types/game';

interface PauseModalProps {
  day: number;
  minuteOfDay: number;
  balance: number;
  storeRating: number;
  activeCustomersCount: number;
  onResume: () => void;
  onCloseDayEarly: () => void;
  onResetStore: () => void;
}

export function PauseModal({
  day,
  minuteOfDay,
  balance,
  storeRating,
  activeCustomersCount,
  onResume,
  onCloseDayEarly,
  onResetStore,
}: PauseModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/80 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-700/70 bg-stone-900 p-5 sm:p-7 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-emerald-400">
              PROGRES TERSIMPAN OTOMATIS
            </div>
            <h2 className="font-display mt-1 text-2xl font-bold text-white">
              Menu Jeda
            </h2>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Tutup menu jeda"
            className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5 border-y border-stone-800 py-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-stone-400">Hari & Jam</span>
            <span className="font-mono-num font-semibold text-white">
              Hari ke-{day} · {formatGameTime(minuteOfDay)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-400">Saldo Toko</span>
            <span className="font-mono-num font-semibold text-emerald-400">
              {formatRupiah(balance)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-stone-400">Rating Toko</span>
            <span className="font-mono-num font-semibold text-amber-300">
              ★ {storeRating.toFixed(1)} / 5.0
            </span>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Lanjutkan Main</span>
          </button>

          {activeCustomersCount === 0 && (
            <button
              type="button"
              onClick={onCloseDayEarly}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-5 py-2.5 text-sm font-semibold text-stone-100 transition-colors hover:bg-stone-700 whitespace-nowrap shrink-0"
            >
              <DoorClosed className="h-4 w-4" />
              <span>Tutup Buku Hari Ini</span>
            </button>
          )}

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/40 px-5 py-2.5 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-950/70 hover:text-rose-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset Toko</span>
            </button>
          ) : (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4">
              <div className="text-xs font-medium text-rose-200">
                Hapus semua progres dan mulai ulang dari Hari ke-1 dengan modal Rp 500.000?
              </div>
              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-stone-700 bg-stone-800 px-3.5 py-2 text-xs font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={onResetStore}
                  className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
                >
                  Ya, Reset Toko
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 text-center text-xs text-stone-500">
          Tekan P atau ESC untuk membuka/menutup menu jeda
        </div>
      </div>
    </div>
  );
}
