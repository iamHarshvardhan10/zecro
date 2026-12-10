import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { NOTIFICATIONS } from "@/data/mock/operations";
import type { ID, Notification } from "@/types/dashboard";

export type NotificationsState = { items: Notification[] };

const initialState: NotificationsState = { items: NOTIFICATIONS };

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    markRead(state, action: PayloadAction<ID>) {
      const item = state.items.find((n) => n.id === action.payload);
      if (item) item.read = true;
    },
    markAllRead(state) {
      state.items.forEach((item) => {
        item.read = true;
      });
    },
  },
  selectors: {
    selectNotifications: (state) => state.items,
    selectUnreadCount: (state) => state.items.filter((item) => !item.read).length,
  },
});

export const { markRead, markAllRead } = notificationsSlice.actions;
export const { selectNotifications, selectUnreadCount } = notificationsSlice.selectors;
export default notificationsSlice;
