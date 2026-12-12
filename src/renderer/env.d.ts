import type { MindSignalBridge } from "../shared/contracts";

declare global {
  interface Window {
    mindSignal?: MindSignalBridge;
  }
}

export {};
