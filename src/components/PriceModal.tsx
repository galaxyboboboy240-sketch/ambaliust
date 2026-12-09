import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { PRODUCTS, ProductId, formatRupiah } from '../types/game';

interface PriceModalProps {
  productId: ProductId;
  initialPrice: number;
  onSave: (productId: ProductId, newPrice: number) => void;
  onClose: () => void;
}

export function PriceModal({ productId, initialPrice, onSave, onClose }: PriceModalProps) {
  const def = PRODUCTS[productId];
  const [price, setPrice] = useState(initialPrice);
  const unitCost = Math.round(def.wholesaleBoxPrice / def.itemsPerBox);
  const margin = price - unitCost;

  const updateClamped = (val: number) => {
    setPrice(Math.max(def.minPrice, Math.min(def.maxPrice, val)));
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/75 p-3 sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-700/70 bg-stone-900 p-5 sm:p-6 text-stone-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-stone-400">Atur Harga Rak</div>
            <h2 className="font-display mt-0.5 text-xl font-bold text-white">
              {def.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 text-stone-300 hover:bg-stone-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between border-y border-stone-800 py-3 text-xs text-stone-400">
          <span>Modal per unit: <strong className="font-mono-num text-stone-200">{formatRupiah(unitCost)}</strong></span>
          <span>Harga pasar: <strong className="font-mono-num text-stone-200">{formatRupiah(def.basePrice)}</strong></span>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => updateClamped(price - 1000)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 bg-stone-800 text-white hover:bg-stone-700"
          >
            <Minus className="h-4 w-4" />
          </button>
          <div className="text-center">
            <div className="font-mono-num text-3xl font-bold text-amber-300">
              {formatRupiah(price)}
            </div>
            <div className={`mt-1 font-mono-num text-xs font-medium ${margin >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              Estimasi laba: {formatRupiah(margin)}/pcs
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateClamped(price + 1000)}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-700 bg-stone-800 text-white hover:bg-stone-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <input
          type="range"
          min={def.minPrice}
          max={def.maxPrice}
          step={500}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
          className="mt-5 w-full accent-emerald-500"
        />

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-stone-700 bg-stone-800 px-4 py-2.5 text-sm font-medium text-stone-200 hover:bg-stone-700 whitespace-nowrap shrink-0"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(productId, price);
              onClose();
            }}
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 whitespace-nowrap shrink-0"
          >
            Simpan Harga
          </button>
        </div>
      </div>
    </div>
  );
}
