import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { PRODUCTS } from "@/data/mock/operations";
import type { ID, Product } from "@/types/dashboard";

export type InventoryState = { products: Product[] };

const initialState: InventoryState = { products: PRODUCTS };

const inventorySlice = createSlice({
  name: "inventory",
  initialState,
  reducers: {
    /** Adds (positive) or removes (negative) units. Stock never drops below 0. */
    adjustStock(state, action: PayloadAction<{ id: ID; delta: number }>) {
      const product = state.products.find((item) => item.id === action.payload.id);
      if (product) product.stock = Math.max(0, product.stock + action.payload.delta);
    },
    /** Tops the product up to twice its reorder level. */
    restock(state, action: PayloadAction<ID>) {
      const product = state.products.find((item) => item.id === action.payload);
      if (product) product.stock = Math.max(product.stock, product.reorderLevel * 2);
    },
  },
  selectors: {
    selectProducts: (state) => state.products,
  },
});

export const { adjustStock, restock } = inventorySlice.actions;
export const { selectProducts } = inventorySlice.selectors;
export default inventorySlice;
