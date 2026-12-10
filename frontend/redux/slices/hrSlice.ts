import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { EMPLOYEES, LEAVE_REQUESTS } from "@/data/mock/operations";
import type { Employee, ID, LeaveRequest, LeaveStatus } from "@/types/dashboard";

export type HrState = {
  employees: Employee[];
  leaveRequests: LeaveRequest[];
};

const initialState: HrState = {
  employees: EMPLOYEES,
  leaveRequests: LEAVE_REQUESTS,
};

const hrSlice = createSlice({
  name: "hr",
  initialState,
  reducers: {
    reviewLeave(state, action: PayloadAction<{ id: ID; status: LeaveStatus }>) {
      const request = state.leaveRequests.find((item) => item.id === action.payload.id);
      if (request) request.status = action.payload.status;
    },
  },
  selectors: {
    selectEmployees: (state) => state.employees,
    selectLeaveRequests: (state) => state.leaveRequests,
  },
});

export const { reviewLeave } = hrSlice.actions;
export const { selectEmployees, selectLeaveRequests } = hrSlice.selectors;
export default hrSlice;
