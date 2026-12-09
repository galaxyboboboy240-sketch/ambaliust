export type ProductId = 'milk' | 'bread' | 'coffee' | 'juice' | 'cereal';

export interface ProductDef {
  id: ProductId;
  name: string;
  shortName: string;
  unitLabel: string;
  wholesaleBoxPrice: number; // Cost per box
  itemsPerBox: number;
  basePrice: number; // Recommended retail price per unit
  minPrice: number;
  maxPrice: number;
  primaryColor: string;
  accentColor: string;
  labelBg: string;
}

export const PRODUCTS: Record<ProductId, ProductDef> = {
  milk: {
    id: 'milk',
    name: 'Susu Segar UHT',
    shortName: 'Susu Segar',
    unitLabel: '1L',
    wholesaleBoxPrice: 72000,
    itemsPerBox: 6,
    basePrice: 18000,
    minPrice: 10000,
    maxPrice: 35000,
    primaryColor: '#2563eb',
    accentColor: '#dbeafe',
    labelBg: '#eff6ff',
  },
  bread: {
    id: 'bread',
    name: 'Roti Tawar Gandum',
    shortName: 'Roti Tawar',
    unitLabel: '400g',
    wholesaleBoxPrice: 60000,
    itemsPerBox: 6,
    basePrice: 15000,
    minPrice: 8000,
    maxPrice: 30000,
    primaryColor: '#d97706',
    accentColor: '#fef3c7',
    labelBg: '#fffbeb',
  },
  coffee: {
    id: 'coffee',
    name: 'Kopi Arabika Bubuk',
    shortName: 'Kopi Arabika',
    unitLabel: '200g',
    wholesaleBoxPrice: 120000,
    itemsPerBox: 6,
    basePrice: 28000,
    minPrice: 15000,
    maxPrice: 55000,
    primaryColor: '#78350f',
    accentColor: '#fde68a',
    labelBg: '#fefce8',
  },
  juice: {
    id: 'juice',
    name: 'Jus Jeruk Murni',
    shortName: 'Jus Jeruk',
    unitLabel: '500ml',
    wholesaleBoxPrice: 66000,
    itemsPerBox: 6,
    basePrice: 16000,
    minPrice: 9000,
    maxPrice: 32000,
    primaryColor: '#ea580c',
    accentColor: '#ffedd5',
    labelBg: '#fff7ed',
  },
  cereal: {
    id: 'cereal',
    name: 'Sereal Sarapan Madu',
    shortName: 'Sereal Madu',
    unitLabel: '350g',
    wholesaleBoxPrice: 96000,
    itemsPerBox: 6,
    basePrice: 24000,
    minPrice: 14000,
    maxPrice: 45000,
    primaryColor: '#059669',
    accentColor: '#d1fae5',
    labelBg: '#ecfdf5',
  },
};

export const PRODUCT_LIST: ProductDef[] = Object.values(PRODUCTS);

export type InteractionType =
  | 'crate'
  | 'shelf_slot'
  | 'price_tag'
  | 'checkout_item'
  | 'cash_drawer'
  | 'card_terminal'
  | 'computer'
  | 'door_sign'
  | null;

export interface HoverTarget {
  type: InteractionType;
  prompt: string;
  secondaryPrompt?: string;
  productId?: ProductId;
  shelfIndex?: number;
  slotIndex?: number;
  crateId?: string;
  checkoutItemIndex?: number;
}

export interface HeldBoxState {
  productId: ProductId;
  count: number;
  maxCount: number;
}

export interface CheckoutDisplayState {
  active: boolean;
  customerName: string;
  items: {
    productId: ProductId;
    name: string;
    price: number;
    scanned: boolean;
  }[];
  scannedTotal: number;
  totalAmount: number;
  allScanned: boolean;
  paymentMethod: 'cash' | 'card';
  cashGiven: number;
}

export interface DaySummaryData {
  day: number;
  revenue: number;
  expenses: number;
  netProfit: number;
  customersServed: number;
  itemsSold: number;
  endingBalance: number;
  storeRating: number;
}

export interface GameHudState {
  balance: number;
  day: number;
  minuteOfDay: number; // 480 (08:00) to 1200 (20:00)
  isStoreClosing: boolean;
  isPointerLocked: boolean;
  hasStarted: boolean;
  activeModal: 'none' | 'computer' | 'price' | 'summary' | 'cash_register' | 'paused';
  heldBox: HeldBoxState | null;
  hoverTarget: HoverTarget | null;
  checkout: CheckoutDisplayState;
  prices: Record<ProductId, number>;
  shelfStockCounts: Record<ProductId, number>;
  warehouseBoxCounts: Record<ProductId, number>;
  toastMessage: string | null;
  daySummary: DaySummaryData | null;
  editingPriceProduct: ProductId | null;
  dayRevenue: number;
  dayExpenses: number;
  storeRating: number;
  hasSavedProgress: boolean;
  timeScale: 1 | 3;
  activeCustomersCount: number;
  isTouchMode: boolean;
  webglError?: string | null;
}

export interface SavedStoreState {
  version: 1;
  balance: number;
  day: number;
  minuteOfDay: number;
  isStoreClosing: boolean;
  storeRating: number;
  dayRevenue: number;
  dayExpenses: number;
  dayCustomersServed: number;
  dayItemsSold: number;
  prices: Record<ProductId, number>;
  shelfSlots: {
    shelfIndex: number;
    slotIndex: number;
    productId: ProductId | null;
    count: number;
  }[];
  crates: {
    productId: ProductId;
    count: number;
    x: number;
    y: number;
    z: number;
    rotY: number;
  }[];
  heldBox: HeldBoxState | null;
}

export function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

export function formatGameTime(minuteOfDay: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.floor(minuteOfDay)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
