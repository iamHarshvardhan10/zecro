import { combineSlices, configureStore } from "@reduxjs/toolkit";

import authSlice from "./slices/authSlice";
import financeSlice from "./slices/financeSlice";
import tasksSlice from "./slices/tasksSlice";
import uiSlice from "./slices/uiSlice";

const rootReducer = combineSlices(
  uiSlice,
  authSlice,
  tasksSlice,
  financeSlice,
);

/**
 * Creates a fresh store per request/client.
 * In the App Router a module-level singleton would be shared between requests
 * on the server, so we always go through this factory.
 */
export function makeStore() {
  return configureStore({ reducer: rootReducer });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore["dispatch"];
