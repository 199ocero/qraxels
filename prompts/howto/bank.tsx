// "How to Build a Bank": a mattress full of cash becomes a real bank, one problem at a time.
export default function world(w) {
  const { at, start, end } = w;
  w.ground({ cut: 2.2, soil: 3.6 });

  // ---- the house, open at the front like a doll's house ----
  w.box([8.4, 0.06, 6.2], [0, 0, -0.95], w.holey(w.mat("wood")));
  const house = w.group([0, 0, 0]);
  w.box([8.6, 3.3, 0.2], [0, 0, -4.1], "plaster", house);
  w.box([0.2, 3.3, 6.2], [-4.2, 0, -1.0], "plaster", house);
  w.box([0.2, 3.3, 1.8], [4.2, 0, -3.2], "plaster", house);
  w.box([0.2, 1.0, 3.4], [4.2, 2.3, -0.6], "plaster", house); // above the front door
  w.prop("window", [-2.4, 1.55, -4.0], { parent: house });
  w.lamp([-2.0, 2.45, -3.6], { color: "blue", power: 0.7, r: 0.01, parent: house }); // the moonlight it lets in
  const wallLamps = [w.prop("wall_lamp", [-0.7, 2.35, -4.0]), w.prop("wall_lamp", [3.2, 2.35, -4.0])];
  w.prop("alarm", [1.35, 2.75, -4.0], { on: at(4, "carry"), off: end(4) });
  w.prop("street_lamp", [9.6, 0, -2.4]);
  w.box([8.2, 0.14, 0.04], [0, 0.06, -3.98], "darkwood", house); // the skirting board

  // ---- 1: the mattress ----
  const bed = w.prop("bed", [-2.3, 0.06, -1.9]);
  const mattress = bed.part.mattress; // hinged at the headboard
  const stash = w.cash(40, [-2.15, 0.49, -1.9], { cols: 4, rows: 5 });
  const you = w.person({ at: [-0.2, 0.06, -1.1], face: "left", mood: "happy" });
  w.act(you, 0, at(1, "mattress"), "push");
  w.turn(mattress, 0, 0, [0, 0, 34]); // frame one: already lifted, the money in plain sight
  w.turn(mattress, at(1, "under"), at(1, "mattress"), [0, 0, -28]);
  w.sound("cash_slap", at(1, "stuff"), 0.6);
  w.sound("bag_rustle", at(1, "mattress"), 0.6);
  for (let i = 0; i < 4; i++) { // the last bundles go in
    const b = w.bundle([-0.75, 1.0, -1.0 - i * 0.18]);
    const f = 3 + i * 11;
    w.move(b, f, f + 10, [-1.5, 0.85, -1.7], { arc: 0.12 });
    w.hide(b, f + 11);
    w.sound("cash_slap", f + 9, 0.35);
  }
  const bedSign = w.group([-2.3, 1.15, -0.9]);
  w.box([1.3, 0.5, 0.03], [0, 0, 0], "white", bedSign);
  w.text("BANK", 0.42, [0, 0.25, 0.04], "#161616", bedSign);
  w.pop(bedSign, at(1, "bank"), { sound: "sticker", vol: 0.6 });
  w.hide(bedSign, at(2, "looks"));
  w.bed("room", 0, start(8), 0.25);
  w.cam(0, [mattress, stash], { yaw: 24, pitch: 20, fill: 1.25 });
  w.cam(at(1, "call"), [bed, you], { yaw: 10, pitch: 20, fill: 1.0 });

  // ---- 2: the burglar ----
  const thief = w.person({ at: [7.5, 0.06, -0.2], color: "#3a3a3a", mood: "smug" });
  w.walk(you, at(2, "But"), at(2, "place"), [-3.5, 0.06, -0.4], { run: true });
  w.act(you, at(2, "place") + 3, at(3, "steel"), "shock");
  w.mood(you, at(2, "FIRST"), "shock");
  w.walk(thief, at(2, "But") - 4, at(2, "burglar"), [-0.5, 0.06, -1.2], { run: true });
  w.act(thief, at(2, "burglar"), end(2), "push");
  w.turn(mattress, at(2, "burglar") + 4, at(2, "looks"), [0, 0, 52]);
  w.sound("cloth_flap", at(2, "looks") - 4, 0.7);
  w.glow(stash, at(2, "looks"), at(2, "looks") + 22);
  w.cam(at(2, "But"), [bed, [0.2, 1, -1]], { yaw: 16, pitch: 20, fill: 1.0, dur: 20 });
  w.walk(thief, end(2) + 2, end(2) + 34, [8, 0.06, -0.2], { run: true });
  w.mood(thief, end(2), "nervous");
  w.hide(thief, end(2) + 34);

  // ---- 3: the safe ----
  const SX = 1.35, SZ = -1.5;
  const core = w.group([0, 0, 0]); // the safe and its floor: one day it all sinks together
  const safe = w.prop("safe", [SX, 0.06, SZ], { parent: core, w: 1.3, h: 1.35, d: 1.1 });
  const { door: safeDoor, dial, handle } = safe.part;
  const inside = w.cash(27, [0, 0.185, -0.08], { cols: 3, rows: 3, parent: safe });
  w.drop(safe, at(3, "lock"), { sound: "safe_slam", vol: 0.8, heavy: 1.6 });
  w.turn(safeDoor, 0, 0, [0, 115, 0]);
  w.hide(stash, at(3, "cash") + 10);
  w.grow(inside, at(3, "cash") + 6, at(3, "steel") + 6, { sound: null });
  for (let i = 0; i < 9; i++) { // the cash flies over into the safe
    const b = w.bundle([-1.9, 0.9, -1.7]);
    const f = at(3, "cash") - 4 + i * 2;
    w.show(b, f);
    w.move(b, f, f + 11, [SX, 0.6, SZ + 0.1], { arc: 1.1, spin: 1 });
    w.hide(b, f + 11);
  }
  w.sound("cash_pour", at(3, "cash"), 0.6);
  w.turn(mattress, at(3, "cash") + 6, at(3, "steel") + 4, [0, 0, -58]);
  w.turn(safeDoor, at(3, "steel") + 2, at(3, "safe"), [0, -115, 0]);
  w.turn(dial, at(3, "safe"), at(3, "safe") + 18, [0, 0, 300]);
  w.turn(handle, at(3, "safe") + 6, at(3, "safe") + 20, [0, 0, -144]);
  w.sound("safe_slam", at(3, "safe"), 0.6);
  w.cam(start(3), safe, { yaw: -22, pitch: 20, fill: 0.78, dur: 18 });

  // ---- 4: they take the whole safe ----
  const twoA = w.person({ at: [7.2, 0.06, -0.9], color: "#3a3a3a", mood: "smug" });
  const twoB = w.person({ at: [8.2, 0.06, -0.9], color: "#3a3a3a", mood: "smug" });
  w.walk(twoA, at(4, "But") - 10, at(4, "men") - 5, [SX + 0.2, 0.06, 0.2], { run: true }); // round the front of the safe, not through it
  w.walk(twoA, at(4, "men") - 5, at(4, "carry") - 1, [SX - 1.15, 0.06, SZ + 0.5], { run: true });
  w.walk(twoB, at(4, "But") - 4, at(4, "carry") - 6, [SX + 1.15, 0.06, SZ + 0.5], { run: true });
  w.face(twoA, at(4, "carry") - 1, "right");
  const lift = at(4, "WHOLE");
  w.act(twoA, at(4, "carry"), lift + 8, "carry");
  w.act(twoB, at(4, "carry"), lift + 8, "carry");
  w.move(safe, at(4, "carry"), lift, [SX, 0.62, SZ]);
  const out = at(4, "door") + 14;
  w.walk(twoA, lift + 8, out, [7.0, 0.06, SZ + 0.5], { carry: true });
  w.walk(twoB, lift + 8, out, [9.3, 0.06, SZ + 0.5], { carry: true });
  w.move(safe, lift + 8, out, [8.15, 0.62, SZ], { ease: false });
  w.sound("metal_hit", at(4, "carry"), 0.5);
  w.cam(at(4, "But"), [safe, twoA, twoB], { yaw: 10, pitch: 16, fill: 0.95, dur: 24, follow: true });
  w.hide(twoA, end(4) + 2);
  w.hide(twoB, end(4) + 2);

  // ---- 5: bolted to concrete ----
  const slab = w.box([3, 0.3, 2.4], [SX, 0.06, SZ], "concrete", core);
  w.move(safe, end(4) + 1, end(4) + 1, [SX, 30, SZ]); // out of sight until it lands on the slab
  w.move(safe, at(5, "concrete") - 11, at(5, "concrete") - 11, [SX, 0.36, SZ]);
  w.drop(slab, at(5, "bolt") - 2, { sound: "brick_thud", vol: 0.7, heavy: 1.4 });
  w.drop(safe, at(5, "concrete"), { from: 3.4, sound: "safe_slam", vol: 0.7, heavy: 1.4 });
  [[-0.85, 0.8], [0.85, 0.8], [-0.85, -0.6], [0.85, -0.6]].forEach(([x, z], i) => {
    const bolt = w.group([SX + x, 0.36, SZ + z], core);
    w.cyl(0.13, 0.08, [0, 0, 0], "white", bolt);
    w.cyl(0.075, 0.2, [0, 0.06, 0], "steel", bolt);
    const f = at(5, "concrete") + 7 + i * 5;
    w.drop(bolt, f, { from: 1, sound: "metal_hit", vol: 0.45, heavy: 0.3, dust: false });
    w.turn(bolt, f - 8, f + 8, [0, 500, 0]);
  });
  w.cam(start(5) + 1, [slab, [SX, 1, SZ]], { yaw: 26, pitch: 26, fill: 0.95, cut: true });
  w.glow(slab, at(5, "floor"), at(5, "floor") + 18);

  // ---- 6: the drill ----
  const HOLE = [SX - 0.67, 0.95, SZ + 0.1];
  const driller = w.person({ at: [-2.6, 0.06, SZ + 0.25], face: "right", color: "#3a3a3a", mood: "smug" });
  w.show(driller, at(6, "they") - 8);
  w.walk(driller, at(6, "they") - 8, at(6, "with"), [SX - 1.75, 0.06, SZ + 0.25], { run: true });
  w.face(driller, at(6, "with"), "right");
  w.act(driller, at(6, "with"), end(6), "drill");
  const drill = w.prop("drill", [0, 0, 0], { scale: 1.25 });
  w.turn(drill.part.bit, at(6, "with"), end(6), [6000, 0, 0], { ease: false });
  w.show(drill, at(6, "they") - 8);
  w.ride(drill, driller, at(6, "they") - 8, end(6) + 8, [0.55, 0.86, 0]);
  w.lamp([1.35, 2.75, -3.85], { color: "red", power: 1.7, r: 0.05, on: at(6, "drill"), off: start(7) + 10, blink: true }); // the alarm again
  w.sparks(HOLE, at(6, "drill"), at(6, "SIDE"), [-1, 0.7, 0.8]);
  w.sound("drill_grind", at(6, "drill"), 0.6);
  w.shake(safe, at(6, "drill"), at(6, "SIDE"), 0.012);
  const bite = w.group([SX - 0.665, 1.02, SZ + 0.05], core); // the hole, with the money showing
  const disc = w.cyl(0.34, 0.03, [0, 0, 0], "black", bite);
  disc.rotation.z = Math.PI / 2;
  for (const [y, z] of [[-0.14, -0.1], [-0.14, 0.1], [0, 0], [0.12, 0.05]]) w.bundle([-0.02, y - 0.05, z], bite).rotation.y = Math.PI / 2;
  w.pop(bite, at(6, "SIDE"), { sound: "metal_crack", vol: 0.8 });
  w.debris(HOLE, at(6, "SIDE"), { n: 14, size: 0.1, mat: "steel", power: 0.7 });
  w.cam(at(6, "But"), [[SX - 0.9, 0.95, SZ]], { yaw: -42, pitch: 16, fill: 0.75, size: 1.9, dur: 28 });
  w.hide(driller, start(7) + 12);
  w.hide(drill, start(7) + 8);

  // ---- 7: the vault ----
  const VW = 3.6, VH = 2.75, VZ = -1.4, VD = 3;
  const vault = w.group([SX, 0.06, VZ]);
  const walls = [
    w.box([VW, VH, 0.3], [0, 0, -VD / 2], "concrete", vault),
    w.box([0.3, VH, VD], [-VW / 2, 0, 0], "concrete", vault),
    w.box([0.3, VH, VD], [VW / 2, 0, 0], "concrete", vault),
  ];
  walls.forEach((x, i) => w.grow(x, at(7, "pour") + i * 7, at(7, "concrete") + 8 + i * 5, { sound: i ? null : "grit_patter", vol: 0.6 }));
  const front = w.box([VW + 0.3, VH, 0.3], [0, 0, VD / 2], "concrete", vault);
  w.grow(front, at(7, "concrete"), at(7, "around"), { sound: "brick_thud", vol: 0.6 });
  const roof = w.box([VW + 0.3, 0.25, VD + 0.3], [0, VH, 0], "concrete", vault);
  w.drop(roof, at(7, "it"), { from: 2.5, sound: "brick_thud", vol: 0.7 });
  const door = w.prop("vault_door", [0, 0.06, VD / 2 + 0.29], { parent: vault, r: 0.95 });
  const { leaf, wheel } = door.part; // the leaf swings on its right edge
  w.drop(door, at(7, "round"), { from: 4, sound: "vault_door", vol: 0.9, heavy: 2 });
  w.turn(leaf, 0, 0, [0, 62, 0]);
  w.turn(leaf, at(7, "round") + 8, at(7, "door") + 4, [0, -62, 0]);
  w.turn(wheel, at(7, "door") + 4, at(7, "than"), [0, 0, -400]);
  const truck = w.prop("truck", [7.2, 0, -0.9], { words: "10 TONS" });
  w.drop(truck, at(7, "truck"), { from: 6, sound: "metal_hit", vol: 0.7, heavy: 2 });
  w.move(truck, start(8) - 4, start(8) + 26, [26, 0, -0.9]);
  for (let i = 0; i < 6; i++) w.turn(truck.part[`wheel${i}`], start(8) - 4, start(8) + 26, [0, 0, -2300]);
  w.cam(at(7, "pour"), [slab, [SX, 2.2, VZ]], { yaw: -20, pitch: 24, fill: 0.85, dur: 30 });
  w.cam(at(7, "hang"), front, { yaw: -14, pitch: 14, fill: 1.0, dur: 24 });
  w.cam(at(7, "HEAVIER"), [front, [9, 1.5, 0]], { yaw: 4, pitch: 14, fill: 1.0, dur: 20 });
  w.glow(leaf, at(7, "front"), at(7, "solid") + 10);
  w.sound("metal_hit", at(7, "solid"), 0.6);
  w.cam(at(7, "Now"), leaf, { yaw: -10, pitch: 10, fill: 0.85, dur: 22 });

  // ---- 8: the tunnel ----
  const tip = w.tunnel([[-8, 0.4], [-6.4, -2.6], [SX - 0.5, -2.8], [SX, -0.1]], 0.95, at(8, "But"), at(8, "floor"));
  const mole = w.person({ at: [-8, -1, 1.7], face: "right", color: "#3a3a3a", hat: "hardhat", mood: "smug" });
  w.show(mole, at(8, "But") + 6);
  w.lamp([0.36, 1.5, 0.1], { power: 1.5, r: 0.06, parent: mole }); // the lamp on his helmet
  w.prop("lantern", [-0.35, 0.02, 0.6], { parent: mole, power: 1.3 }); // in front of him, or his dark clothes vanish underground
  for (let f = at(8, "But") + 6; f < at(8, "through"); f += 4) { const [x, y] = tip(f + 4); w.move(mole, f, f + 4, [Math.max(-7.6, x - 0.75), y - 0.78, 1.7], { ease: false }); }
  w.act(mole, at(8, "But"), at(8, "floor") + 12, "work");
  const pick = w.prop("pickaxe", [0, 0, 0], { turn: 90 });
  w.show(pick, at(8, "But") + 6);
  w.ride(pick, mole, at(8, "But") + 6, Infinity, [0.48, 0.55, 0.12]);
  for (const word of ["thieves", "dig", "TUNNEL", "come"]) { const [x, y] = tip(at(8, word)); w.debris([x, y, 2.0], at(8, word), { n: 8, size: 0.14, mat: "dirt", power: 0.6 }); w.sound("pebble_scoop", at(8, word), 0.6); }
  w.bed("mine_tunnel", start(8), end(9), 0.3);
  w.fade(front, at(8, "up") - 6, at(8, "floor"), 0.12);
  w.fade(door, at(8, "up") - 6, at(8, "floor"), 0.12);
  w.debris([SX, 0.2, 0.2], at(8, "floor"), { n: 26, size: 0.24, mat: "concrete", power: 1.1 });
  w.dust([SX, 0.1, 0.6], at(8, "floor"), 2);
  w.sound("rock_crack", at(8, "floor"), 0.9);
  for (let i = 0; i < 8; i++) { // the money falls down the hole
    const b = w.bundle([SX - 0.4 + (i % 4) * 0.27, 0.8, 1.2 + (i % 2) * 0.3]);
    const f = at(8, "floor") + 3 + i * 2;
    w.show(b, f);
    w.move(b, f, f + 14, [SX - 0.9 + (i % 4) * 0.35, -3.6, 1.6], { spin: 1 });
    w.hide(b, start(9) + 4);
  }
  w.cam(at(8, "But"), [[-5.6, -1.2, 2]], { yaw: 12, pitch: 6, fill: 0.95, size: 4.4, dur: 20 });
  w.cam(at(8, "TUNNEL") - 6, [[-1.4, -1.2, 1], [SX, 1.6, 0]], { yaw: -6, pitch: 3, fill: 0.95, size: 3.4, dur: 34 });

  // ---- 9: down into the rock ----
  const DEEP = -8.4;
  const [P0, P1] = [SX - 3.7, SX + 3.7];
  w.hide(mole, start(9) + 8);
  w.fade(front, start(9), start(9) + 10, 1);
  w.fade(door, start(9), start(9) + 10, 1);
  w.pit(P0, P1, DEEP, 5.2, at(9, "you"), at(9, "into"));
  w.move(vault, at(9, "sink"), at(9, "rock"), [SX, DEEP, VZ]);
  w.move(core, at(9, "sink"), at(9, "rock"), [0, DEEP - 0.06, 0]);
  w.sound("core_slide", at(9, "sink"), 0.7);
  w.sound("brick_thud", at(9, "rock"), 0.9);
  w.dust([SX, DEEP, 0.6], at(9, "rock"), 3);
  for (const x of [P0 + 0.5, P1 - 0.5]) { // lamps come on down in the rock
    w.cyl(0.05, 2.3, [x, DEEP, 0.3], "iron");
    w.lamp([x, DEEP + 2.4, 0.3], { power: 1.5, r: 0.12, on: at(9, "rock") });
  }
  w.cam(at(9, "sink") - 6, vault, { yaw: 14, pitch: 10, fill: 0.72, dur: 22, follow: true });
  const lid = w.box([7.6, 0.14, 5.3], [SX, -0.08, -0.45], "concrete"); // the house floor closes over the shaft
  w.grow(lid, at(9, "rock"), at(9, "rock") + 14, { axis: "x", sound: "brick_thunk", vol: 0.5 });

  // ---- 10: one key ----
  const KY = DEEP + 1.9;
  const key = w.prop("key", [SX, KY - 0.6, 1.5], { scale: 1.35 });
  w.pop(key, at(10, "only"), { sound: "gold_glint", vol: 0.6 });
  w.turn(key, at(10, "only"), at(10, "LOSE"), [0, 360, 0], { ease: false });
  w.glow(key, at(10, "one"), at(10, "LOSE"));
  w.turn(key, at(10, "LOSE"), at(10, "it") + 4, [0, 0, 150]);
  w.tunnel([[SX + 2.75, DEEP + 0.1], [SX + 2.75, DEEP - 3.4]], 0.42, start(10), start(10) + 1); // the crack it falls down
  w.move(key, at(10, "LOSE"), at(10, "it"), [SX + 2.75, DEEP + 0.6, 1.9], { arc: 0.9 });
  w.move(key, at(10, "it"), at(10, "it") + 12, [SX + 2.75, DEEP - 3, 1.9]);
  w.sound("coin_drop", at(10, "it"), 0.7);
  w.cam(at(10, "But"), [key, [SX, KY, 1.2]], { yaw: -8, pitch: 6, fill: 0.72, size: 2, dur: 22 });
  w.cam(at(10, "LOSE"), [[SX + 2.2, DEEP + 0.1, 1.9]], { yaw: -12, pitch: 16, fill: 0.95, size: 2.6, dur: 14 });

  // ---- 11: two locks, two keys ----
  const lockAt = (x, f) => {
    const l = w.prop("padlock", [x - 1.09, -0.75, 0.42], { parent: leaf, scale: 1.5 }); // on the door, so it swings with it
    w.drop(l, f, { from: 2, sound: "lock", vol: 0.9, heavy: 0.8, dust: false });
    w.glow(l, f, f + 24);
    return l;
  };
  lockAt(-0.62, at(11, "TWO"));
  lockAt(0.62, at(11, "locks"));
  const owner = w.person({ at: [SX - 1.95, DEEP, 1.2], face: "right", mood: "happy" });
  const friend = w.person({ at: [SX + 1.95, DEEP, 1.2], face: "left", color: "#b9b9b9", mood: "smug", outfit: "suit" });
  w.drop(owner, at(11, "and"), { from: 3, sound: "step", heavy: 0.2 });
  w.drop(friend, at(11, "second"), { from: 3, sound: "step", heavy: 0.2 });
  const [k1, k2] = [0, 1].map(() => w.prop("key", [0, 0, 0], { scale: 0.6 }));
  w.show(k1, at(11, "give"));
  w.hold(owner, k1, at(11, "give"));
  w.show(k2, at(11, "key"));
  w.hold(friend, k2, at(11, "key"));
  w.glow(k2, at(11, "key"), at(11, "trust") + 10);
  w.sound("gem_clink", at(11, "key"), 0.6);
  w.cam(start(11), front, { yaw: 6, pitch: 8, fill: 1.1, dur: 16 });
  w.cam(at(11, "give"), [owner, friend, front], { yaw: -5, pitch: 8, fill: 1.05, dur: 24 });

  // ---- 12: the neighbours ----
  w.hide(bed, start(12) + 4);
  w.hide(stash, start(12) + 4);
  w.hide(mattress, start(12) + 4);
  w.hide(you, start(12) + 4);
  const line = ["straw", undefined, "tophat", undefined, "captain"].map((hat, i) => {
    const p = w.person({ at: [15 + i * 1.25, 0, 0.1], color: ["#dcdcdc", "#9c9c9c", "#c4c4c4", "#ececec", "#a8a8a8"][i], hat, mood: "happy" });
    w.walk(p, start(12) - 10, at(12, "THEIR") + i * 3, [5.5 + i * 1.25, 0, 0.1]);
    const m = w.cash(4, [0, 0, 0], { cols: 1, rows: 1 });
    w.hold(p, m, 0, at(13, "charge") + i * 4);
    w.glow(m, at(12, "THEIR"), at(12, "money") + 12);
    return { p, m };
  });
  w.sound("crowd", start(12), 0.5);
  w.bed("street_day", start(12), end(14), 0.25);
  w.cam(at(12, "But"), [[6.6, 1, 0], [9.6, 1, 0]], { yaw: -34, pitch: 20, fill: 1.15, size: 1.9, dur: 24 });

  // ---- 13: counter, guard, boxes, rent ----
  const counter = w.prop("counter", [0.9, 0.06, -0.4], { w: 4.2 });
  w.box([2.1, 0.5, 0.03], [0, 0.32, 0.34], "black", counter);
  w.neon("PAY HERE", 0.38, [0, 0.57, 0.38], "gold", counter);
  for (const x of [-1.3, 1.75]) w.prop("table_lamp", [x, 1.117, 0.05], { parent: counter }); // clear of the guard
  w.drop(counter, at(13, "counter"), { sound: "brick_thud", vol: 0.8, heavy: 1.4 });
  const teller = w.person({ at: [0.9, 0.45, -1.3], face: "camera", mood: "happy" });
  w.drop(teller, at(13, "counter") + 8, { from: 3, sound: null, heavy: 0 });
  const guard = w.person({ at: [5.6, 0.06, 0.3], color: "#2c4f9e", hat: "police", mood: "smug" });
  w.show(guard, at(13, "you"));
  w.walk(guard, at(13, "you"), at(13, "guard") + 6, [-1.0, 0.06, 0.95], { run: true });
  w.face(guard, at(13, "guard") + 6, "camera");
  wallLamps.forEach((x) => w.hide(x, at(13, "wall") - 12));
  for (let row = 0; row < 5; row++) {
    const strip = w.prop("deposit_boxes", [0, 0.2 + row * 0.58, -3.6], { n: 10, r: 1, from: 141 - row * 10, scale: 1.88 });
    w.drop(strip, at(13, "wall") + row * 8, { from: 4, sound: "metal_hit", vol: 0.4, heavy: 0.5, dust: false });
  }
  const pay = at(13, "charge");
  line.forEach(({ m }, i) => {
    w.move(m, pay + i * 4, pay + i * 4 + 14, [-0.2 + i * 0.5, 1.18, -0.4], { arc: 1.4 });
    w.sound("cash_slap", pay + i * 4 + 14, 0.5);
  });
  const take = w.cash(36, [0.9, 1.18, -0.4], { cols: 6, rows: 3 });
  w.grow(take, at(13, "them"), at(13, "RENT") + 8, { sound: "register", vol: 0.7 });
  w.glow(take, at(13, "RENT"), at(13, "RENT") + 26);
  w.cam(at(13, "add"), [counter, [-1.2, 1, 0.9], [0.5, 2.4, -2]], { yaw: -8, pitch: 23, fill: 1.25, dur: 24 });
  w.cam(at(13, "charge"), [take, counter], { yaw: 12, pitch: 25, fill: 1.25, dur: 22 });

  // ---- 14: a real bank ----
  const bank = w.group([0, 0, 1.6]);
  [-4, -1.35, 1.35, 4].forEach((x, i) => {
    const c = w.prop("column", [x, 0, 0], { parent: bank, h: 3.35 });
    w.drop(c, at(14, "Congratulations") + i * 6, { from: 7, sound: "brick_thud", vol: 0.5, heavy: 0.7 });
  });
  const beam = w.prop("pediment", [0, 3.35, -0.4], { parent: bank, w: 9.6, words: "BANK" });
  for (const x of [-2.7, 0, 2.7]) w.lamp([x, -0.08, 0.2], { power: 1.1, r: 0.06, parent: beam }); // light falls between the columns
  w.drop(beam, at(14, "just") + 2, { from: 5, sound: "brick_thud", vol: 0.8, heavy: 1.8 });
  w.turn(leaf, at(14, "lumpy"), at(14, "into"), [0, 105, 0]); // down below the vault opens on the money
  w.sound("vault_door", at(14, "lumpy"), 0.8);
  const hoard = w.cash(150, [SX, DEEP + 0.3, -0.35], { cols: 6, rows: 3 });
  w.show(hoard, at(13, "you"));
  w.hide(front, at(14, "into"));
  w.glow(beam, at(14, "REAL"), w.total - 4);
  w.sound("gold_glint", at(14, "REAL"), 0.7);
  w.cam(at(14, "Congratulations"), [bank], { yaw: -10, pitch: 14, fill: 1.0, dur: 26 });
  w.cam(at(14, "lumpy"), [bank, [SX, DEEP + 1, 0]], { yaw: 8, pitch: 9, fill: 1.12, size: 3, dur: 34 });
}
