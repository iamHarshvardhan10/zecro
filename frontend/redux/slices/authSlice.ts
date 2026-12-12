import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import type { Organization, Session } from "@/types/auth";

type AuthState = {
  session: Session | null;
};

const initialState: AuthState = { session: null };

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    sessionLoaded(state, action: PayloadAction<Session>) {
      state.session = action.payload;
    },
    organizationUpdated(state, action: PayloadAction<Organization>) {
      if (state.session) state.session.organization = action.payload;
    },
    signedOut(state) {
      state.session = null;
    },
  },
  selectors: {
    selectSession: (state) => state.session,
    selectCurrentUser: (state) => state.session?.user ?? null,
    selectOrganization: (state) => state.session?.organization ?? null,
    selectPermissions: (state) => state.session?.permissions ?? [],
  },
});

export const { sessionLoaded, organizationUpdated, signedOut } = authSlice.actions;
export const { selectSession, selectCurrentUser, selectOrganization, selectPermissions } = authSlice.selectors;
export default authSlice;
