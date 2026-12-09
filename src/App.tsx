/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CashRegisterModal } from './components/CashRegisterModal';
import { ComputerModal } from './components/ComputerModal';
import { DaySummaryModal } from './components/DaySummaryModal';
import { GameHUD } from './components/GameHUD';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { PriceModal } from './components/PriceModal';
import { StartOverlay } from './components/StartOverlay';
import { soundFX } from './game/audio';
import { SupermarketEngine } from './game/SupermarketEngine';
import { GameHudState, PRODUCTS } from './types/game';

const INITIAL_HUD: GameHudState = {
  balance: 500000,
  day: 1,
  minuteOfDay: 480,
  isStoreClosing: false,
  isPointerLocked: false,
  isTouchMode: false,
  hasStarted: false,
  activeModal: 'none',
  heldBox: null,
  hoverTarget: null,
  checkout: {
    active: false,
    customerName: '',
    items: [],
    scannedTotal: 0,
    totalAmount: 0,
    allScanned: false,
    paymentMethod: 'cash',
    cashGiven: 0,
  },
  prices: {
    milk: PRODUCTS.milk.basePrice,
    bread: PRODUCTS.bread.basePrice,
    coffee: PRODUCTS.coffee.basePrice,
    juice: PRODUCTS.juice.basePrice,
    cereal: PRODUCTS.cereal.basePrice,
  },
  shelfStockCounts: {
    milk: 0,
    bread: 0,
    coffee: 0,
    juice: 0,
    cereal: 0,
  },
  warehouseBoxCounts: {
    milk: 0,
    bread: 0,
    coffee: 0,
    juice: 0,
    cereal: 0,
  },
  toastMessage: null,
  daySummary: null,
  editingPriceProduct: null,
  dayRevenue: 0,
  dayExpenses: 0,
  storeRating: 4.2,
  hasSavedProgress: false,
  timeScale: 1,
  activeCustomersCount: 0,
  webglError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SupermarketEngine | null>(null);
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [engineRetryKey, setEngineRetryKey] = useState(0);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SupermarketEngine(mount, (nextState) => {
      setHud(nextState);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [engineRetryKey]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.setMuted(next);
  };

  const handleTouchMove = useCallback((x: number, z: number) => {
    engineRef.current?.setTouchMove(x, z);
  }, []);

  const handlePrimaryAction = useCallback(() => {
    engineRef.current?.triggerPrimaryAction();
  }, []);

  const handleSecondaryAction = useCallback(() => {
    engineRef.current?.triggerSecondaryAction();
  }, []);

  const handleDropBox = useCallback(() => {
    engineRef.current?.triggerDropBox();
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-stone-950 select-none">
      {/* Dedicated WebGL mount container */}
      <div
        ref={canvasMountRef}
        className="touch-none-surface h-full w-full"
        aria-label="Dunia 3D Toko Segar"
      />

      {/* Minimalist HUD */}
      {hud.hasStarted && (
        <GameHUD
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onRequestLock={() => engineRef.current?.requestLock()}
          onOpenPause={() => engineRef.current?.openPauseMenu()}
          onToggleTimeScale={() => engineRef.current?.toggleTimeScale()}
          onCloseDayEarly={() => engineRef.current?.closeDayEarly()}
        />
      )}

      {/* Dual-Thumb Android / Touch Controls */}
      {hud.hasStarted && hud.isTouchMode && hud.activeModal === 'none' && (
        <MobileControls
          hud={hud}
          onMove={handleTouchMove}
          onPrimaryAction={handlePrimaryAction}
          onSecondaryAction={handleSecondaryAction}
          onDropBox={handleDropBox}
        />
      )}

      {/* WebGL Error / Context Block Recovery Overlay */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 p-5">
          <div className="w-full max-w-md rounded-2xl border border-stone-700/70 bg-stone-900 p-6 text-stone-100 shadow-2xl">
            <div className="text-xs font-semibold tracking-wide text-amber-400">
              PEMULIHAN GRAFIS 3D
            </div>
            <h2 className="font-display mt-1.5 text-xl font-bold text-white">
              Grafis 3D Perlu Dimuat Ulang
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-stone-300">
              {hud.webglError}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setHud((prev) => ({ ...prev, webglError: null }));
                  setEngineRetryKey((k) => k + 1);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] flex-1 rounded-xl border border-stone-700 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-200 transition-colors hover:bg-stone-700"
              >
                Muat Ulang Halaman
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Start Overlay */}
      {!hud.hasStarted && !hud.webglError && (
        <StartOverlay
          hasSavedProgress={hud.hasSavedProgress}
          isTouchMode={hud.isTouchMode}
          savedDay={hud.day}
          savedBalance={hud.balance}
          onStart={() => engineRef.current?.startGame()}
        />
      )}

      {/* Wholesale Restock PC Modal */}
      {hud.activeModal === 'computer' && (
        <ComputerModal
          balance={hud.balance}
          prices={hud.prices}
          shelfStock={hud.shelfStockCounts}
          warehouseBoxes={hud.warehouseBoxCounts}
          onOrderBox={(pid) => engineRef.current?.orderBox(pid)}
          onChangePrice={(pid, price) => engineRef.current?.setProductPrice(pid, price)}
          onClose={() => engineRef.current?.closeModal(true)}
        />
      )}

      {/* Shelf Price Editor Modal */}
      {hud.activeModal === 'price' && hud.editingPriceProduct && (
        <PriceModal
          productId={hud.editingPriceProduct}
          initialPrice={hud.prices[hud.editingPriceProduct]}
          onSave={(pid, price) => engineRef.current?.setProductPrice(pid, price)}
          onClose={() => engineRef.current?.closeModal(true)}
        />
      )}

      {/* Cash Register Change Modal */}
      {hud.activeModal === 'cash_register' && hud.checkout.active && (
        <CashRegisterModal
          checkout={hud.checkout}
          onConfirm={() => engineRef.current?.confirmCashRegisterCheckout()}
          onClose={() => engineRef.current?.closeModal(true)}
        />
      )}

      {/* Pause Menu Modal */}
      {hud.activeModal === 'paused' && (
        <PauseModal
          day={hud.day}
          minuteOfDay={hud.minuteOfDay}
          balance={hud.balance}
          storeRating={hud.storeRating}
          activeCustomersCount={hud.activeCustomersCount}
          onResume={() => engineRef.current?.closeModal(true)}
          onCloseDayEarly={() => engineRef.current?.closeDayEarly()}
          onResetStore={() => engineRef.current?.resetStore()}
        />
      )}

      {/* End-of-Day Summary Modal */}
      {hud.activeModal === 'summary' && hud.daySummary && (
        <DaySummaryModal
          summary={hud.daySummary}
          minuteOfDay={hud.minuteOfDay}
          onNextDay={() => engineRef.current?.nextDay()}
        />
      )}
    </main>
  );
}
