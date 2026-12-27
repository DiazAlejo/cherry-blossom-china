// Loads Rapier in the Worker. A Worker may not compile WebAssembly while it runs, so the deployed module is given to
// Rapier's own glue here, as its package's rapier_wasm3d.js would do with an instance a bundler made.
import * as Rapier from '@dimforge/rapier3d';
import * as glue from '@dimforge/rapier3d/rapier_wasm3d_bg.js';
import wasm from '@dimforge/rapier3d/rapier_wasm3d_bg.wasm';
import { useRapier } from '../shared/physics.ts';

const instance = new WebAssembly.Instance(wasm, { './rapier_wasm3d_bg.js': glue });
glue.__wbg_set_wasm(instance.exports);
(instance.exports.__wbindgen_start as (() => void) | undefined)?.();
useRapier(Rapier);
