"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { getWS } from "@/lib/websocket";
import type { WSEventType } from "@/types";

/**
 * Hook to subscribe to a specific WebSocket event type.
 * Returns the latest event data.
 */
export function useWSEvent<T = Record<string, unknown>>(
  eventType: WSEventType
): T | null {
  const [data, setData] = useState<T | null>(null);

  useEffect(() => {
    const ws = getWS();
    ws.connect();
    const unsub = ws.on(eventType, (d) => setData(d as T));
    return unsub;
  }, [eventType]);

  return data;
}

/**
 * Hook to accumulate WebSocket events into a stream (array).
 * Useful for trace feeds, anomaly logs, etc.
 */
export function useWSEventStream<T = Record<string, unknown>>(
  eventType: WSEventType,
  maxItems: number = 100
): T[] {
  const [items, setItems] = useState<T[]>([]);

  useEffect(() => {
    const ws = getWS();
    ws.connect();
    const unsub = ws.on(eventType, (d) => {
      setItems((prev) => {
        const next = [d as T, ...prev];
        return next.slice(0, maxItems);
      });
    });
    return unsub;
  }, [eventType, maxItems]);

  return items;
}

/**
 * Hook to track WebSocket connection state.
 */
export function useWSConnection(): {
  connected: boolean;
  connect: () => void;
  disconnect: () => void;
} {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const ws = getWS();
    ws.connect();
    setConnected(ws.connected);
    const unsub = ws.on("_connection", (d) => {
      setConnected((d as { connected: boolean }).connected);
    });
    return unsub;
  }, []);

  const connect = useCallback(() => getWS().connect(), []);
  const disconnect = useCallback(() => getWS().disconnect(), []);

  return { connected, connect, disconnect };
}
