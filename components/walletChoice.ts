// When the browser has both kinds of wallet, connect() asks which one. WalletPicker (in the layout) shows the question.
export type WalletKind = "eth" | "pot";

let answer: ((k: WalletKind | null) => void) | null = null;
let show: ((open: boolean) => void) | null = null;

export function askWalletKind(): Promise<WalletKind | null> {
  answer?.(null);
  if (!show) return Promise.resolve("eth");
  show(true);
  return new Promise((resolve) => { answer = resolve; });
}

export function chooseWalletKind(k: WalletKind | null) {
  show?.(false);
  answer?.(k);
  answer = null;
}

// No wallet in this browser: WalletPicker shows what to do next.
let help: ((open: boolean) => void) | null = null;
export const showNoWalletHelp = () => help?.(true);
export function onNoWallet(fn: (open: boolean) => void) {
  help = fn;
  return () => { if (help === fn) help = null; };
}

export function onWalletQuestion(fn: (open: boolean) => void) {
  show = fn;
  return () => { if (show === fn) show = null; };
}
