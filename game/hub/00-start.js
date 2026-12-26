// Hub section 00: shared maths, colours and helpers. A plain script hub.html loads in order; its names go on the shared hub object.
(function () {
'use strict';
const { PI, sin, cos, abs, min, max, sqrt, hypot, floor, ceil, round, exp, atan2 } = Math;
const { Vector3: V3, Matrix4: M4, Quaternion: Q4, Color, Euler } = THREE;
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const $ = (id) => document.getElementById(id);
Object.assign(hub, { floor, hypot, min, max, ceil, mix, PI, cos, sin, V3, Q4, Euler, M4, atan2, Color, sqrt, $, abs, round, clamp, exp });
})();
