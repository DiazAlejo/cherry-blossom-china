'use strict';
/* ================= the two sides ================= */
// The one place for a side's colours; ui.css and menu.css read them as --fox, --heron and their -lit forms.
// plastic: the soldier's colour in FIG.teams, baked from character.html, whose hex `c` repeats.
// lit: the same colour lightened, for marks and text on the dark panels, where the Herons' blue alone has a contrast of 2.
// lift: how much brighter than the plastic a dart's foam is, in linear light. At 1 the low sun and the tone curve sink it into
// the grass; blue is the darker plastic and needs more to be seen in shade.
const MATCH_TEAMS=[{name:'Lantern Foxes',css:'fox',plastic:'yellow',c:'#d39a12',lit:'#eab53a',lift:2.5,dir:1},{name:'Stone Herons',css:'heron',plastic:'blue',c:'#1f4f96',lit:'#8db5f2',lift:6,dir:-1}];
globalThis.TEAM=MATCH_TEAMS;
for(const t of MATCH_TEAMS){document.documentElement.style.setProperty('--'+t.css,t.c);document.documentElement.style.setProperty(`--${t.css}-lit`,t.lit)}
