import { createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";

import { CLIENTS, LEADS } from "@/data/mock/crm";
import type { Client, ID, Lead, LeadStage } from "@/types/dashboard";

export type CrmState = {
  clients: Client[];
  leads: Lead[];
};

// Seeded from mock data. Swap for RTK Query / thunks once an API exists.
const initialState: CrmState = {
  clients: CLIENTS,
  leads: LEADS,
};

export type NewClientInput = Omit<Client, "id" | "createdAt" | "lifetimeValue">;

const crmSlice = createSlice({
  name: "crm",
  initialState,
  reducers: {
    addClient: {
      reducer(state, action: PayloadAction<Client>) {
        state.clients.unshift(action.payload);
      },
      prepare(input: NewClientInput) {
        return {
          payload: {
            ...input,
            id: nanoid(),
            lifetimeValue: 0,
            createdAt: new Date().toISOString().slice(0, 10),
          },
        };
      },
    },
    removeClient(state, action: PayloadAction<ID>) {
      state.clients = state.clients.filter((client) => client.id !== action.payload);
    },
    moveLead(state, action: PayloadAction<{ id: ID; stage: LeadStage }>) {
      const lead = state.leads.find((item) => item.id === action.payload.id);
      if (!lead) return;
      lead.stage = action.payload.stage;
      if (lead.stage === "won") lead.probability = 100;
      if (lead.stage === "lost") lead.probability = 0;
    },
  },
  selectors: {
    selectClients: (state) => state.clients,
    selectLeads: (state) => state.leads,
  },
});

export const { addClient, removeClient, moveLead } = crmSlice.actions;
export const { selectClients, selectLeads } = crmSlice.selectors;
export default crmSlice;
