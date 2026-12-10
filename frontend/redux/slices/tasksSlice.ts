import { createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";

import { TASKS } from "@/data/mock/work";
import type { ID, Task, TaskStatus } from "@/types/dashboard";

export type TasksState = { items: Task[] };

const initialState: TasksState = { items: TASKS };

export type NewTaskInput = Omit<Task, "id">;

const tasksSlice = createSlice({
  name: "tasks",
  initialState,
  reducers: {
    addTask: {
      reducer(state, action: PayloadAction<Task>) {
        state.items.push(action.payload);
      },
      prepare(input: NewTaskInput) {
        return { payload: { ...input, id: nanoid() } };
      },
    },
    moveTask(state, action: PayloadAction<{ id: ID; status: TaskStatus }>) {
      const task = state.items.find((item) => item.id === action.payload.id);
      if (task) task.status = action.payload.status;
    },
    deleteTask(state, action: PayloadAction<ID>) {
      state.items = state.items.filter((task) => task.id !== action.payload);
    },
  },
  selectors: {
    selectTasks: (state) => state.items,
  },
});

export const { addTask, moveTask, deleteTask } = tasksSlice.actions;
export const { selectTasks } = tasksSlice.selectors;
export default tasksSlice;
