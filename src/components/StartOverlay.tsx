import { Play } from 'lucide-react';
import { formatRupiah } from '../types/game';

interface StartOverlayProps {
  hasSavedProgress: boolean;
  savedDay: number;
  savedBalance: number;
  isTouchMode: boolean;
  onStart: () => void;
}

export function StartOverlay({
  hasSavedProgress,
  savedDay,
  savedBalance,
  isTouchMode,
  onStart,
}: StartOverlayProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/80 p-4 sm:p-6">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-700/60 bg-stone-900 p-5 sm:p-8 text-stone-100 shadow-2xl">
        <div className="text-xs font-semibold tracking-wide text-emerald-400">
          SIMULASI SUPERMARKET FIRST-PERSON 3D
        </div>
        <h1 className="font-display mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Toko Segar 3D
        </h1>
        <p className="mt-2 text-xs sm:text-sm leading-relaxed text-stone-300">
          Kelola stok rak, atur harga jual, pindai belanjaan pelanggan di kasir, dan pesan barang grosir melalui komputer toko sebelum jam tutup pukul 20:00.
        </p>

        {isTouchMode ? (
          <div className="mt-5 grid grid-cols-2 gap-3 border-y border-stone-800 py-4 text-sm">
            <div>
              <div className="font-semibold text-white">Analog Kiri</div>
              <div className="text-xs text-stone-400">Berjalan di dalam toko</div>
            </div>
            <div>
              <div className="font-semibold text-white">Geser Layar</div>
              <div className="text-xs text-stone-400">Lihat sekeliling</div>
            </div>
            <div>
              <div className="font-semibold text-white">Ketuk Objek / Tombol</div>
              <div className="text-xs text-stone-400">Ambil, isi rak, pindai kasir</div>
            </div>
            <div>
              <div className="font-semibold text-white">Tombol Menu</div>
              <div className="text-xs text-stone-400">Jeda, tutup buku & reset</div>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 border-y border-stone-800 py-5 text-sm">
            <div>
              <div className="font-semibold text-white">W A S D</div>
              <div className="text-xs text-stone-400">Berjalan di dalam toko</div>
            </div>
            <div>
              <div className="font-semibold text-white">Mouse</div>
              <div className="text-xs text-stone-400">Melihat sekeliling</div>
            </div>
            <div>
              <div className="font-semibold text-white">Klik Kiri</div>
              <div className="text-xs text-stone-400">Ambil kotak, isi rak, pindai kasir</div>
            </div>
            <div>
              <div className="font-semibold text-white">Tombol E</div>
              <div className="text-xs text-stone-400">Buka komputer atau ubah harga rak</div>
            </div>
            <div>
              <div className="font-semibold text-white">G / Klik Kanan</div>
              <div className="text-xs text-stone-400">Taruh kotak ke lantai</div>
            </div>
            <div>
              <div className="font-semibold text-white">P / ESC</div>
              <div className="text-xs text-stone-400">Buka menu jeda & reset toko</div>
            </div>
          </div>
        )}

        <div className="mt-5 sm:mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-stone-400">
            {hasSavedProgress ? (
              <span>
                Progres tersimpan: Hari ke-{savedDay} ·{' '}
                <span className="font-mono-num font-semibold text-emerald-400">
                  {formatRupiah(savedBalance)}
                </span>
              </span>
            ) : (
              <span>
                Modal awal:{' '}
                <span className="font-mono-num font-semibold text-emerald-400">
                  Rp 500.000
                </span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onStart}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>{hasSavedProgress ? 'Lanjutkan Main' : 'Mulai Main'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
