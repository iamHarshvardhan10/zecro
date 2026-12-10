import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { ProductTabId } from "@/types";

export type UiState = {
  isMobileNavOpen: boolean;
  activeProductTab: ProductTabId;
};

const initialState: UiState = {
  isMobileNavOpen: false,
  activeProductTab: "crm",
};

const uiSlice = createSlice({
  name: "ui",
  initialState,
  reducers: {
    setMobileNavOpen(state, action: PayloadAction<boolean>) {
      state.isMobileNavOpen = action.payload;
    },
    setActiveProductTab(state, action: PayloadAction<ProductTabId>) {
      state.activeProductTab = action.payload;
    },
  },
  selectors: {
    selectIsMobileNavOpen: (state) => state.isMobileNavOpen,
    selectActiveProductTab: (state) => state.activeProductTab,
  },
});

export const { setMobileNavOpen, setActiveProductTab } = uiSlice.actions;
export const { selectIsMobileNavOpen, selectActiveProductTab } =
  uiSlice.selectors;
export default uiSlice;
