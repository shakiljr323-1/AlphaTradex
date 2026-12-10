export {};

declare global {
  interface Window {
    showAlphatrdxError?: (code?: number | string, customMessage?: string) => void;
    hideAlphatrdxSplash?: () => void;
    showAlphatrdxLoader?: (customStatus?: string) => void;
  }
}
