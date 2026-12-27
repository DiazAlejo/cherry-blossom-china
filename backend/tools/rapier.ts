// Loads Rapier for Node and for the test page, which cannot import the .wasm file the game and the Worker use.
// The -compat package carries the same file inside its script; test/physics.test.ts compares the two.
import * as Rapier from '@dimforge/rapier3d-compat';
import { useRapier } from '../shared/physics.ts';

await Rapier.init();
// Two packages' classes never have one type, though both are generated from the same source.
useRapier(Rapier as unknown as Parameters<typeof useRapier>[0]);
