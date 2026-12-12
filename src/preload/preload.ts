/**
 * Narrow preload bridge.
 *
 * It registers the SmartSpectra preload (which exposes the SDK's private
 * MessagePort channel) and additionally exposes a tiny, explicitly typed API
 * for app configuration, quitting and opening vetted external links.
 *
 * Nothing else from Node, Electron or the filesystem is reachable from the
 * renderer.
 */
import { contextBridge, ipcRenderer } from "electron";
import { AppConfig, IPC, MindSignalBridge } from "../shared/contracts";

// The SDK's own preload must be loaded for renderer <-> main sensing to work.
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require("@smartspectra/node-sdk/preload");
} catch (error) {
  console.warn(
    "[mindsignal] SmartSpectra preload unavailable:",
    error instanceof Error ? error.message : error,
  );
}

const bridge: MindSignalBridge = {
  getConfig: () => ipcRenderer.invoke(IPC.getConfig) as Promise<AppConfig>,
  quit: () => ipcRenderer.invoke(IPC.quit) as Promise<void>,
  openExternal: (url: string) =>
    ipcRenderer.invoke(IPC.openExternal, url) as Promise<void>,
};

contextBridge.exposeInMainWorld("mindSignal", bridge);
