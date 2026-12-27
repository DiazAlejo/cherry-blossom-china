// The two files of Rapier's package that server/rapier.ts loads itself: the package types neither as a Worker sees it.
declare module '@dimforge/rapier3d/rapier_wasm3d_bg.js' {
  export function __wbg_set_wasm(exports: WebAssembly.Exports): void;
}
declare module '@dimforge/rapier3d/rapier_wasm3d_bg.wasm' {
  const module: WebAssembly.Module;
  export default module;
}
