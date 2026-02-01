"use client";

import {
  createContext,
  useContext,
  useReducer,
  type Dispatch,
  type ReactNode,
} from "react";
import type {
  GraphData,
  SimulateResponse,
  GraphNode,
  AnomalyEvent,
  DepartmentBudget,
  BenchmarkRanking,
  TraceEvent,
  ActiveLayer,
  DemoStatus,
} from "@/types";

// ─── State Shape ─────────────────────────────────────────────────────────────

export interface ObservatoryState {
  graphData: GraphData | null;
  simResult: SimulateResponse | null;
  recommendations: string[];
  selectedNode: GraphNode | null;
  loading: boolean;
  recLoading: boolean;
  activeLayer: ActiveLayer;
  anomalies: AnomalyEvent[];
  budgets: DepartmentBudget[];
  benchmarks: BenchmarkRanking[];
  liveTraces: TraceEvent[];
  wsConnected: boolean;
  demoStatus: DemoStatus | null;
}

export const initialState: ObservatoryState = {
  graphData: null,
  simResult: null,
  recommendations: [],
  selectedNode: null,
  loading: false,
  recLoading: false,
  activeLayer: "overview",
  anomalies: [],
  budgets: [],
  benchmarks: [],
  liveTraces: [],
  wsConnected: false,
  demoStatus: null,
};

// ─── Actions ─────────────────────────────────────────────────────────────────

export type Action =
  | { type: "SET_GRAPH"; payload: GraphData }
  | { type: "SET_SIM_RESULT"; payload: SimulateResponse }
  | { type: "SET_RECOMMENDATIONS"; payload: string[] }
  | { type: "SET_SELECTED_NODE"; payload: GraphNode | null }
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "SET_REC_LOADING"; payload: boolean }
  | { type: "SET_ACTIVE_LAYER"; payload: ActiveLayer }
  | { type: "ADD_ANOMALY"; payload: AnomalyEvent }
  | { type: "SET_ANOMALIES"; payload: AnomalyEvent[] }
  | { type: "SET_BUDGETS"; payload: DepartmentBudget[] }
  | { type: "SET_BENCHMARKS"; payload: BenchmarkRanking[] }
  | { type: "ADD_TRACE"; payload: TraceEvent }
  | { type: "CLEAR_TRACES" }
  | { type: "SET_WS_CONNECTED"; payload: boolean }
  | { type: "SET_DEMO_STATUS"; payload: DemoStatus | null }
  | { type: "RESET" };

// ─── Reducer ─────────────────────────────────────────────────────────────────

export function observatoryReducer(
  state: ObservatoryState,
  action: Action
): ObservatoryState {
  switch (action.type) {
    case "SET_GRAPH":
      return { ...state, graphData: action.payload };
    case "SET_SIM_RESULT":
      return { ...state, simResult: action.payload };
    case "SET_RECOMMENDATIONS":
      return { ...state, recommendations: action.payload };
    case "SET_SELECTED_NODE":
      return { ...state, selectedNode: action.payload };
    case "SET_LOADING":
      return { ...state, loading: action.payload };
    case "SET_REC_LOADING":
      return { ...state, recLoading: action.payload };
    case "SET_ACTIVE_LAYER":
      return { ...state, activeLayer: action.payload };
    case "ADD_ANOMALY":
      return {
        ...state,
        anomalies: [action.payload, ...state.anomalies].slice(0, 100),
      };
    case "SET_ANOMALIES":
      return { ...state, anomalies: action.payload };
    case "SET_BUDGETS":
      return { ...state, budgets: action.payload };
    case "SET_BENCHMARKS":
      return { ...state, benchmarks: action.payload };
    case "ADD_TRACE":
      return {
        ...state,
        liveTraces: [action.payload, ...state.liveTraces].slice(0, 200),
      };
    case "CLEAR_TRACES":
      return { ...state, liveTraces: [] };
    case "SET_WS_CONNECTED":
      return { ...state, wsConnected: action.payload };
    case "RESET":
      return initialState;
    default:
      return state;
  }
}

// ─── Context ─────────────────────────────────────────────────────────────────

const StoreContext = createContext<{
  state: ObservatoryState;
  dispatch: Dispatch<Action>;
}>({
  state: initialState,
  dispatch: () => undefined,
});

export function useStore() {
  return useContext(StoreContext);
}

export { StoreContext };
