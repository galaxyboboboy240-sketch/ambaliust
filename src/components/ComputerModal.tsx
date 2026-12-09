import { Minus, PackagePlus, Plus, X } from 'lucide-react';
import { PRODUCT_LIST, ProductId, formatRupiah } from '../types/game';

interface ComputerModalProps {
  balance: number;
  prices: Record<ProductId, number>;
  shelfStock: Record<ProductId, number>;
  warehouseBoxes: Record<ProductId, number>;
  onOrderBox: (productId: ProductId) => void;
  onChangePrice: (productId: ProductId, newPrice: number) => void;
  onClose: () => void;
}

export function ComputerModal({
  balance,
  prices,
  shelfStock,
  warehouseBoxes,
  onOrderBox,
  onChangePrice,
  onClose,
}: ComputerModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-stone-950/75 p-3 sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-2xl border border-stone-700/70 bg-stone-900 text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-stone-800 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              Komputer Grosir · Pemesanan Stok
            </h2>
            <p className="text-[11px] sm:text-xs text-stone-400">
              Kotak pesanan akan langsung dikirim ke Area Gudang di dekat pintu masuk.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-[11px] text-stone-400">Saldo Toko</div>
              <div className="font-mono-num text-sm sm:text-base font-bold text-emerald-400">
                {formatRupiah(balance)}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup komputer"
              className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 text-stone-300 transition-colors hover:bg-stone-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Product List Table */}
        <div className="flex-1 overflow-y-auto divide-y divide-stone-800 px-4 sm:px-6">
          {PRODUCT_LIST.map((prod) => {
            const currentPrice = prices[prod.id];
            const unitCost = Math.round(prod.wholesaleBoxPrice / prod.itemsPerBox);
            const profitPerUnit = currentPrice - unitCost;
            const canAfford = balance >= prod.wholesaleBoxPrice;

            return (
              <div
                key={prod.id}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 py-4"
              >
                <div className="min-w-[180px] flex-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="inline-block h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: prod.primaryColor }}
                    />
                    <span className="font-display text-sm font-semibold text-white">
                      {prod.name}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-400">
                    <span>Isi {prod.itemsPerBox} pcs/kotak</span>
                    <span aria-hidden="true">·</span>
                    <span>Rak: <strong className="font-mono-num text-stone-200">{shelfStock[prod.id]}</strong></span>
                    <span aria-hidden="true">·</span>
                    <span>Gudang: <strong className="font-mono-num text-stone-200">{warehouseBoxes[prod.id]}</strong> kotak</span>
                  </div>
                </div>

                {/* Retail Price Quick Adjust + Order */}
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
                  <div className="flex items-center gap-2">
                    <div className="text-left sm:text-right mr-1">
                      <div className="text-[11px] text-stone-400">Harga Jual</div>
                      <div className={`font-mono-num text-xs ${profitPerUnit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        Laba {formatRupiah(profitPerUnit)}/pcs
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangePrice(prod.id, currentPrice - 1000)}
                      disabled={currentPrice <= prod.minPrice}
                      aria-label={`Kurangi harga ${prod.shortName}`}
                      className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono-num w-22 sm:w-24 text-center text-sm font-semibold text-white">
                      {formatRupiah(currentPrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangePrice(prod.id, currentPrice + 1000)}
                      disabled={currentPrice >= prod.maxPrice}
                      aria-label={`Tambah harga ${prod.shortName}`}
                      className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 text-stone-200 hover:bg-stone-700 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Order Button */}
                  <button
                    type="button"
                    onClick={() => onOrderBox(prod.id)}
                    disabled={!canAfford}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-stone-800 disabled:text-stone-500 whitespace-nowrap shrink-0"
                  >
                    <PackagePlus className="h-4 w-4" />
                    <span>Pesan · {formatRupiah(prod.wholesaleBoxPrice)}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-stone-800 px-4 py-3 sm:px-6 sm:py-3.5 text-xs text-stone-400">
          <span className="hidden sm:inline">Tekan ESC atau klik Tutup untuk kembali bermain</span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto min-h-[44px] sm:min-h-0 rounded-lg border border-stone-700 bg-stone-800 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-700 whitespace-nowrap shrink-0"
          >
            Kembali ke Toko
          </button>
        </div>
      </div>
    </div>
  );
}
