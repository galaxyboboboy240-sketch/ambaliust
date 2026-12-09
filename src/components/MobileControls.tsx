import { useEffect, useRef, useState } from 'react';
import { Hand, PackageMinus, Tag } from 'lucide-react';
import { GameHudState, HoverTarget } from '../types/game';

interface MobileControlsProps {
  hud: GameHudState;
  onMove: (x: number, z: number) => void;
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
  onDropBox: () => void;
}

function getPrimaryActionLabel(target: HoverTarget | null, hud: GameHudState): string | null {
  if (!target) return null;
  switch (target.type) {
    case 'crate':
      return 'Ambil Kotak';
    case 'shelf_slot':
      if (hud.heldBox) return 'Taruh ke Rak';
      return target.productId ? 'Ubah Harga' : null;
    case 'price_tag':
      return 'Ubah Harga';
    case 'computer':
      return 'Buka PC';
    case 'checkout_item':
      return 'Pindai';
    case 'cash_drawer':
      return hud.checkout.active && hud.checkout.allScanned ? 'Buka Laci' : null;
    case 'card_terminal':
      return hud.checkout.active && hud.checkout.allScanned ? 'Proses EDC' : null;
    case 'door_sign':
      return hud.isStoreClosing ? 'Buka Toko' : 'Tutup Toko';
    default:
      return null;
  }
}

export function MobileControls({
  hud,
  onMove,
  onPrimaryAction,
  onSecondaryAction,
  onDropBox,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const maxRadius = 38;

  useEffect(() => {
    return () => {
      onMove(0, 0);
    };
  }, [onMove]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      const scale = maxRadius / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobOffset({ x: dx, y: dy });

    const normX = dx / maxRadius;
    const normY = dy / maxRadius;
    const mag = Math.hypot(normX, normY);
    if (mag < 0.14) {
      onMove(0, 0);
    } else {
      onMove(normX, -normY);
    }
  };

  const resetJoystick = () => {
    pointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const primaryLabel = getPrimaryActionLabel(hud.hoverTarget, hud);
  const showSecondaryPrice =
    Boolean(hud.heldBox) &&
    hud.hoverTarget?.type === 'shelf_slot' &&
    Boolean(hud.hoverTarget.secondaryPrompt);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-between safe-hud-padding pb-4 sm:pb-6">
      {/* Left Thumb Analog Virtual Joystick */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== null) return;
            pointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            e.stopPropagation();
            resetJoystick();
          }}
          onPointerCancel={(e) => {
            if (pointerIdRef.current !== e.pointerId) return;
            resetJoystick();
          }}
          aria-label="Analog berjalan"
          className="touch-none-surface relative flex h-28 w-28 items-center justify-center rounded-full border border-stone-200/25 bg-stone-950/65 shadow-lg select-none"
        >
          <div className="h-14 w-14 rounded-full border border-stone-200/15" />
          <div
            className="absolute h-11 w-11 rounded-full border border-emerald-300/60 bg-emerald-500/85 shadow-md"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      {/* Right Thumb Contextual Action Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2.5">
        {showSecondaryPrice && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSecondaryAction();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-200/25 bg-stone-900/90 px-4 py-2 text-xs font-semibold text-stone-100 shadow-lg active:scale-95 whitespace-nowrap shrink-0"
          >
            <Tag className="h-4 w-4 text-amber-300" />
            <span>Ubah Harga</span>
          </button>
        )}

        {hud.heldBox && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDropBox();
            }}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-600/90 px-4 py-2.5 text-xs font-semibold text-white shadow-lg active:scale-95 whitespace-nowrap shrink-0"
          >
            <PackageMinus className="h-4 w-4" />
            <span>Taruh Kotak</span>
          </button>
        )}

        {primaryLabel && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrimaryAction();
            }}
            className="inline-flex min-h-[54px] min-w-[124px] items-center justify-center gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-xl active:scale-95 whitespace-nowrap shrink-0"
          >
            <Hand className="h-4 w-4" />
            <span>{primaryLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
