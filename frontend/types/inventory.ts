export type Ref = { id: string; name: string };

export type ItemKind = "stock" | "asset";
export type StockStatus = "ok" | "low" | "out";
export type MovementType = "opening" | "receipt" | "po_receipt" | "issue" | "adjustment" | "transfer_out" | "transfer_in";
export type PurchaseOrderStatus = "draft" | "sent" | "partially_received" | "received" | "cancelled";
export type AssetStatus = "available" | "assigned" | "in_repair" | "retired" | "lost";
export type AssetCondition = "new" | "good" | "fair" | "poor" | "damaged";
export type AssetEventType = "created" | "assigned" | "returned" | "moved" | "repair" | "repaired" | "retired" | "lost" | "note";

export type InventorySettings = {
  lowStockEmails: boolean;
  alertEmails: string[];
  expiryAlertDays: number;
  poPrefix: string;
  nextPoNumber: number;
  assetPrefix: string;
  nextAssetNumber: number;
  gstin: string | null;
  poTerms: string | null;
};

export type Location = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  isDefault: boolean;
  archived: boolean;
  itemCount?: number;
  stockValue?: number;
  assetCount?: number;
};
export type LocationInput = { name: string; code?: string | null; address?: string | null; isDefault?: boolean; archived?: boolean };

export type Supplier = {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  address: string | null;
  paymentTerms: string | null;
  notes: string | null;
  archived: boolean;
  itemCount?: number;
  orderCount?: number;
  orderedTotal?: number;
};
export type SupplierInput = Partial<Omit<Supplier, "id" | "itemCount" | "orderCount" | "orderedTotal">> & { name: string };

export type Batch = {
  id: string;
  batchNo: string;
  locationId: string;
  location?: string;
  expiryDate: string | null;
  daysToExpiry: number | null;
  quantity: number;
  unitCost: number;
};

export type Movement = {
  id: string;
  type: MovementType;
  item: { id: string; name: string; sku: string; unit: string };
  location: Ref;
  batchNo: string | null;
  expiryDate: string | null;
  quantity: number;
  unitCost: number | null;
  value: number | null;
  balanceAfter: number;
  reference: string | null;
  note: string | null;
  transferId: string | null;
  purchaseOrder: { id: string; number: string } | null;
  createdBy: Ref | null;
  createdAt: string;
};

export type Item = {
  id: string;
  kind: ItemKind;
  sku: string;
  name: string;
  category: string | null;
  unit: string;
  description: string | null;
  hsnCode: string | null;
  gstRate: number;
  costPrice: number;
  sellingPrice: number | null;
  avgCost: number;
  reorderLevel: number | null;
  reorderQty: number | null;
  trackBatches: boolean;
  preferredSupplier: Ref | null;
  archived: boolean;
  updatedAt: string;
  onHand: number;
  /** locationId → quantity (only locations holding stock). */
  byLocation: Record<string, number>;
  stockValue: number;
  status: StockStatus | null;
  onOrder: number;
  expiringBatches?: number;
  assets?: { total: number; available: number; assigned: number };
};

export type ItemDetail = Item & {
  batches: Batch[];
  movements: Movement[];
  openOrders: { purchaseOrderId: string; number: string; supplier: string; expectedDate: string | null; outstanding: number }[];
  units: { id: string; assetTag: string; serialNumber: string | null; status: AssetStatus; condition: AssetCondition; assignedTo: Ref | null; location: Ref | null }[];
};

export type ItemInput = {
  kind?: ItemKind;
  sku?: string;
  name?: string;
  category?: string | null;
  unit?: string;
  description?: string | null;
  hsnCode?: string | null;
  gstRate?: number;
  costPrice?: number;
  sellingPrice?: number | null;
  reorderLevel?: number | null;
  reorderQty?: number | null;
  trackBatches?: boolean;
  preferredSupplierId?: string | null;
  archived?: boolean;
  openingStock?: { locationId: string; quantity: number; unitCost?: number | null; batchNo?: string | null; expiryDate?: string | null } | null;
};

export type StockOpCommon = { itemId: string; reference?: string | null; note?: string | null };
export type ReceiveInput = StockOpCommon & { locationId: string; quantity: number; unitCost?: number | null; batchNo?: string | null; expiryDate?: string | null };
export type IssueInput = StockOpCommon & { locationId: string; quantity: number; batchId?: string | null };
export type AdjustInput = StockOpCommon & { locationId: string; countedQuantity: number; batchId?: string | null; batchNo?: string | null; expiryDate?: string | null };
export type TransferInput = StockOpCommon & { fromLocationId: string; toLocationId: string; quantity: number; batchId?: string | null };

export type MovementQuery = { itemId?: string; locationId?: string; type?: MovementType; from?: string; to?: string; page?: number; pageSize?: number };
export type MovementPage = { total: number; page: number; pageSize: number; movements: Movement[] };

export type ReorderRow = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  onHand: number;
  onOrder: number;
  reorderLevel: number | null;
  suggestedQty: number;
  costPrice: number;
  gstRate: number;
  status: StockStatus;
  preferredSupplier: Ref | null;
};

export type InventoryOverview = {
  stats: {
    items: number;
    stockItems: number;
    stockValue: number;
    lowStock: number;
    outOfStock: number;
    expiringBatches: number;
    openPurchaseOrders: number;
    assets: { available: number; assigned: number; inRepair: number };
  };
  valueByLocation: { id: string; name: string; value: number }[];
  reorder: ReorderRow[];
  expiring: (Batch & { item: { id: string; name: string; sku: string; unit: string } })[];
  recentMovements: Movement[];
  openPurchaseOrders: { id: string; number: string; supplier: string; status: PurchaseOrderStatus; expectedDate: string | null; total: number }[];
};

export type PurchaseOrderLine = {
  id: string;
  item: { id: string; name: string; sku: string; unit: string; hsnCode: string | null; kind: ItemKind; trackBatches: boolean };
  description: string | null;
  quantity: number;
  receivedQty: number;
  unitCost: number;
  gstRate: number;
  base: number;
  tax: number;
  total: number;
};

export type PurchaseOrder = {
  id: string;
  number: string;
  status: PurchaseOrderStatus;
  supplier: {
    id: string;
    name: string;
    email: string | null;
    contactName: string | null;
    gstin: string | null;
    address: string | null;
    phone: string | null;
    paymentTerms: string | null;
  };
  location: { id: string; name: string; address: string | null };
  orderDate: string;
  expectedDate: string | null;
  notes: string | null;
  subtotal: number;
  taxTotal: number;
  total: number;
  sentAt: string | null;
  createdBy: Ref | null;
  createdAt: string;
  lines: PurchaseOrderLine[];
  /** Percent of lines received. */
  received: number;
  overdue: boolean;
};

export type PurchaseOrderInput = {
  supplierId: string;
  locationId: string;
  orderDate: string;
  expectedDate?: string | null;
  notes?: string | null;
  lines: { id?: string; itemId: string; description?: string | null; quantity: number; unitCost?: number | null; gstRate?: number | null }[];
};

export type ReceiveLinesInput = {
  reference?: string | null;
  note?: string | null;
  lines: { lineId: string; quantity: number; batchNo?: string | null; expiryDate?: string | null; serialNumbers?: string[] }[];
};

export type Asset = {
  id: string;
  assetTag: string;
  serialNumber: string | null;
  status: AssetStatus;
  condition: AssetCondition;
  item: { id: string; name: string; sku: string; category: string | null };
  location: Ref | null;
  assignedTo: (Ref & { email: string }) | null;
  assignedAt: string | null;
  dueBackAt: string | null;
  overdue: boolean;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyUntil: string | null;
  warrantyExpired: boolean;
  purchaseOrder: { id: string; number: string } | null;
  notes: string | null;
  updatedAt: string;
};

export type AssetDetail = Asset & {
  events: { id: string; type: AssetEventType; user: Ref | null; by: Ref | null; condition: AssetCondition | null; note: string | null; createdAt: string }[];
};

export type AssetCreateInput = {
  itemId: string;
  count?: number;
  serialNumbers?: string[];
  assetTag?: string | null;
  condition?: AssetCondition;
  locationId?: string | null;
  purchaseDate?: string | null;
  purchaseCost?: number | null;
  warrantyUntil?: string | null;
  notes?: string | null;
};
export type AssetUpdateInput = Partial<{
  assetTag: string;
  serialNumber: string | null;
  condition: AssetCondition;
  locationId: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  warrantyUntil: string | null;
  notes: string | null;
}>;

export type InventoryMember = { id: string; name: string; email: string; designation: string | null; department: string | null };

export type ImportRow = {
  sku: string;
  name: string;
  kind?: ItemKind;
  category?: string | null;
  unit?: string;
  hsnCode?: string | null;
  gstRate?: number;
  costPrice?: number;
  sellingPrice?: number | null;
  reorderLevel?: number | null;
  reorderQty?: number | null;
  trackBatches?: boolean;
  preferredSupplier?: string | null;
  description?: string | null;
  openingStock?: number | null;
  batchNo?: string | null;
  expiryDate?: string | null;
};
export type ImportResult = {
  saved: boolean;
  summary: { create: number; update: number; errors: number };
  rows: { line: number; sku: string; name: string; action: "create" | "update"; errors: string[] }[];
};
