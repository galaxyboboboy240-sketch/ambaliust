import { DoorClosed, FastForward, Pause, Volume2, VolumeX } from 'lucide-react';
import {
  GameHudState,
  PRODUCTS,
  formatGameTime,
  formatRupiah,
} from '../types/game';

interface GameHUDProps {
  hud: GameHudState;
  muted: boolean;
  onToggleMute: () => void;
  onRequestLock: () => void;
  onOpenPause: () => void;
  onToggleTimeScale: () => void;
  onCloseDayEarly: () => void;
}

export function GameHUD({
  hud,
  muted,
  onToggleMute,
  onRequestLock,
  onOpenPause,
  onToggleTimeScale,
  onCloseDayEarly,
}: GameHUDProps) {
  const isInteractive =
    hud.hoverTarget !== null &&
    hud.hoverTarget.type !== null &&
    hud.activeModal === 'none';

  const heldDef = hud.heldBox ? PRODUCTS[hud.heldBox.productId] : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-hud-padding sm:p-5">
      {/* Top Row: Minimalist Store Stats (Left) & Controls (Right) */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
        <div className="pointer-events-auto rounded-xl border border-stone-200/20 bg-stone-950/85 px-3 py-2 sm:px-4 sm:py-3 text-stone-100 shadow-lg">
          <div className="font-mono-num text-base sm:text-xl font-bold tracking-tight text-emerald-400">
            {formatRupiah(hud.balance)}
          </div>
          <div className="mt-0.5 sm:mt-1 flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium text-stone-300">
            <span>Hari {hud.day}</span>
            <span aria-hidden="true" className="text-stone-500">·</span>
            <span className="font-mono-num text-stone-100">
              {formatGameTime(hud.minuteOfDay)}
            </span>
            <span aria-hidden="true" className="text-stone-500">·</span>
            <span className="font-mono-num text-amber-300">
              ★ {hud.storeRating.toFixed(1)}
            </span>
            {hud.isStoreClosing && (
              <>
                <span aria-hidden="true" className="text-stone-500">·</span>
                <span className="text-rose-400">
                  {hud.activeCustomersCount > 0
                    ? `Tutup (${hud.activeCustomersCount})`
                    : 'Toko Tutup'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          {hud.hasStarted &&
            hud.activeModal === 'none' &&
            !hud.isPointerLocked &&
            !hud.isTouchMode && (
              <button
                type="button"
                onClick={onRequestLock}
                className="hidden sm:inline-flex rounded-lg border border-stone-200/20 bg-stone-950/85 px-3.5 py-2 text-xs font-medium text-stone-200 transition-colors hover:bg-stone-900 hover:text-white whitespace-nowrap shrink-0"
              >
                Klik layar untuk kunci kamera
              </button>
            )}
          {hud.isStoreClosing && hud.activeCustomersCount === 0 && (
            <button
              type="button"
              onClick={onCloseDayEarly}
              className="inline-flex min-h-[44px] sm:min-h-0 sm:h-10 items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-600 px-3 sm:px-3.5 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-emerald-500 whitespace-nowrap shrink-0"
            >
              <DoorClosed className="h-3.5 w-3.5" />
              <span>Tutup Buku{!hud.isTouchMode ? ' [T]' : ''}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTimeScale}
            aria-label="Ubah kecepatan waktu"
            className={`inline-flex min-h-[44px] sm:min-h-0 sm:h-10 items-center gap-1 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              hud.timeScale === 3
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : 'border-stone-200/20 bg-stone-950/85 text-stone-200 hover:bg-stone-900 hover:text-white'
            }`}
          >
            <FastForward className="h-3.5 w-3.5" />
            <span className="font-mono-num">{hud.timeScale}x</span>
            {!hud.isTouchMode && (
              <span className="text-[10px] text-stone-400">[F]</span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-lg border border-stone-200/20 bg-stone-950/85 text-stone-200 transition-colors hover:bg-stone-900 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Menu jeda"
            className="inline-flex min-h-[44px] sm:min-h-0 sm:h-10 items-center gap-1.5 rounded-lg border border-stone-200/20 bg-stone-950/85 px-3 sm:px-3.5 text-xs font-semibold text-stone-200 transition-colors hover:bg-stone-900 hover:text-white whitespace-nowrap shrink-0"
          >
            <Pause className="h-3.5 w-3.5" />
            <span>Menu</span>
          </button>
        </div>
      </div>

      {/* Center Dynamic Crosshair */}
      {hud.hasStarted && hud.activeModal === 'none' && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div
              className={`rounded-full transition-transform duration-150 ${
                isInteractive
                  ? 'h-3.5 w-3.5 scale-125 bg-emerald-400 ring-4 ring-emerald-400/35'
                  : 'h-2 w-2 bg-white/90 ring-2 ring-black/40'
              }`}
            />
          </div>
        </div>
      )}

      {/* Toast Notification & Bottom HUD */}
      <div className={`flex flex-col items-center gap-2 sm:gap-3 ${hud.isTouchMode ? 'mb-32 sm:mb-36' : ''}`}>
        {hud.toastMessage && (
          <div className="max-w-[90vw] rounded-lg border border-emerald-500/30 bg-stone-950/90 px-3.5 py-2 text-center text-xs sm:text-sm font-medium text-emerald-300 shadow-lg">
            {hud.toastMessage}
          </div>
        )}

        {/* Bottom Row: Held Box Status + Action Prompt + Active Checkout Mini Panel */}
        <div className="flex w-full items-end justify-between gap-2 sm:gap-4">
          {/* Held Box Indicator (Bottom-Left on desktop, compact above joystick on touch) */}
          <div className="min-w-0 sm:min-w-[210px]">
            {hud.heldBox && heldDef && (
              <div className="rounded-xl border border-amber-400/30 bg-stone-950/88 px-3 py-2 sm:px-4 sm:py-2.5 text-stone-100 shadow-lg">
                <div className="text-[11px] sm:text-xs font-medium text-amber-300">
                  Kotak Stok
                </div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 sm:gap-3">
                  <span className="font-display text-xs sm:text-sm font-semibold truncate">
                    {heldDef.shortName}
                  </span>
                  <span className="font-mono-num text-[11px] sm:text-xs text-stone-300 shrink-0">
                    {hud.heldBox.count}/{hud.heldBox.maxCount}
                  </span>
                </div>
                {!hud.isTouchMode && (
                  <div className="mt-1 text-[11px] text-stone-400">
                    [Klik Kiri] Taruh ke Rak · [G / Klik Kanan] Taruh Kotak
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Center Bottom Action Prompt */}
          <div className="flex flex-col items-center">
            {hud.hoverTarget && hud.activeModal === 'none' && (
              <div className="max-w-[60vw] sm:max-w-md rounded-xl border border-stone-200/20 bg-stone-950/90 px-3 py-2 sm:px-4 sm:py-2.5 text-center shadow-lg">
                <div className="text-xs sm:text-sm font-semibold text-white">
                  {hud.hoverTarget.prompt}
                </div>
                {hud.hoverTarget.secondaryPrompt && (
                  <div className="mt-0.5 text-[11px] sm:text-xs text-stone-300">
                    {hud.hoverTarget.secondaryPrompt}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Active Checkout Mini Panel (Bottom-Right) */}
          <div className="min-w-0 sm:min-w-[240px] flex justify-end">
            {hud.checkout.active && (
              <div className="w-48 sm:w-64 rounded-xl border border-stone-200/20 bg-stone-950/90 p-2.5 sm:p-3.5 text-stone-100 shadow-lg">
                <div className="flex items-center justify-between text-[11px] sm:text-xs text-stone-400">
                  <span className="truncate pr-1">Kasir · {hud.checkout.customerName}</span>
                  <span className="font-medium text-amber-300 shrink-0">
                    {hud.checkout.paymentMethod === 'cash' ? 'Tunai' : 'Kartu'}
                  </span>
                </div>

                <div className="mt-1.5 sm:mt-2 space-y-1 border-y border-stone-800 py-1.5 sm:py-2">
                  {hud.checkout.items.map((item, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between text-[11px] sm:text-xs ${
                        item.scanned ? 'text-emerald-400' : 'text-stone-200'
                      }`}
                    >
                      <span className="truncate pr-2">
                        {item.scanned ? '✓ ' : '• '}
                        {item.name}
                      </span>
                      <span className="font-mono-num shrink-0">
                        {formatRupiah(item.price)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-1.5 sm:mt-2 flex items-baseline justify-between">
                  <span className="text-[11px] sm:text-xs text-stone-400">Total</span>
                  <span className="font-mono-num text-xs sm:text-sm font-bold text-emerald-400">
                    {formatRupiah(hud.checkout.scannedTotal)}
                  </span>
                </div>

                {hud.checkout.allScanned && hud.checkout.paymentMethod === 'cash' && (
                  <div className="mt-1 flex items-baseline justify-between text-[11px] sm:text-xs">
                    <span className="text-stone-400">Tunai</span>
                    <span className="font-mono-num font-semibold text-sky-400">
                      {formatRupiah(hud.checkout.cashGiven)}
                    </span>
                  </div>
                )}

                <div className="mt-1.5 text-[10px] sm:text-[11px] font-medium text-stone-300">
                  {hud.checkout.allScanned
                    ? hud.checkout.paymentMethod === 'cash'
                      ? 'Ketuk Laci Kasir untuk kembalian'
                      : 'Ketuk Mesin EDC untuk kartu'
                    : 'Ketuk barang di kasir untuk pindai'}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
