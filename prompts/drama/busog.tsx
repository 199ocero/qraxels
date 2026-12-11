// "I'm Already Full, Son": a mother who always gave the only chicken leg away.
export default function world(w) {
  // ---- the people, the same in every scene ----
  const NANAY = { age: "adult", hair: "bun", top: "duster", color: "#b9656a", skin: "kayumanggi" };
  const LOLA = { ...NANAY, age: "old", hairColor: "#b3b0aa" }; // fifteen years later
  const BATA = { age: "kid", hair: "tuft", top: "shirt", color: "#5f86a8", bottom: "#4a3f38", skin: "kayumanggi" };
  const ESTUDYANTE = { ...BATA, top: "uniform", bottom: "#2f4f8f", bag: "#b8433a" };
  const ANAK = { age: "adult", hair: "short", top: "polo", color: "#5f86a8", bottom: "#3a3a44", skin: "kayumanggi" };
  const at = w.at;

  // ---- 1–3: the kitchen he remembers ----
  const k1 = w.place("kusina");
  w.time(0, "alaala");
  w.bed("room", 0, w.end(3), 0.14);
  const nanay = w.actor({ ...NANAY, parent: k1, at: [-0.42, 0, -0.55], base: "sit", face: "right", mood: "smile", pose: "eat" });
  const bata = w.actor({ ...BATA, parent: k1, at: [0.42, 0, -0.55], base: "sit", face: "left", mood: "laugh", pose: "point" });
  for (const x of [-0.42, 0.42]) w.prop("bangko", [x, 0, -0.6], { parent: k1 });
  const hers = w.prop("plato", [-0.36, 0.58, 0.02], { parent: k1 });
  for (const [x, z] of [[-0.39, 0], [-0.32, 0.04], [-0.37, 0.06]]) w.prop("tutong", [x, 0.6, z], { parent: k1 });
  w.prop("plato", [0.36, 0.58, 0.02], { parent: k1, n: 1 });
  w.prop("kaldero", [0.02, 0.58, -0.17], { parent: k1 });
  w.prop("baso", [0.58, 0.58, 0.14], { parent: k1 });
  // the only chicken leg: on its own plate between them, then on his
  const gitna = w.prop("plato", [0, 0.58, 0.18], { parent: k1, color: "#9db4ad" });
  const hita = w.prop("manok", [-0.03, 0.6, 0.18], { parent: k1 });
  for (const o of [gitna, hita]) w.show(o, w.start(2));

  w.cam(0, [nanay, bata], { yaw: 4, pitch: 7, fill: 0.86, cut: true });
  w.sound("giggle", 12, 0.22);
  w.mood(bata, at(1, "burnt"), "happy");
  w.cam(at(1, "burnt") - 8, hers, { cut: true, yaw: -6, pitch: 52, fill: 0.5 });
  w.cam(at(1, "I", 2), w.head(nanay), { cut: true, yaw: -4, pitch: 3, fill: 0.56 });
  w.act(nanay, at(1, "I", 2) - 2, w.start(2), "stand");
  w.face(nanay, at(1, "I", 2) + 20, 0.5);
  w.mood(nanay, at(1, "why"), "neutral");
  w.mood(nanay, at(1, "late."), "sad");

  w.mood(nanay, w.start(2), "smile");
  w.mood(bata, w.start(2), "happy");
  w.act(bata, w.start(2), at(2, "She"), "stand");
  w.cam(w.start(2), [nanay, bata], { cut: true, yaw: -5, pitch: 9, fill: 0.86 });
  w.cam(at(2, "one") - 6, [gitna, hers], { cut: true, yaw: 0, pitch: 56, fill: 0.66 });
  w.cam(at(2, "She"), [nanay, bata], { cut: true, yaw: 0, pitch: 12, fill: 0.84 });
  w.act(nanay, at(2, "always"), at(2, "plate.") + 20, "give");
  w.move(hita, at(2, "put"), at(2, "plate."), [0.34, 0.62, 0.08], { arc: 0.16 });
  w.sound("cup_set", at(2, "plate."), 0.2);
  w.mood(bata, at(2, "plate."), "laugh");

  w.cam(w.start(3), w.head(bata), { cut: true, yaw: 5, pitch: 4, fill: 0.5 });
  w.mood(bata, w.start(3), "neutral");
  w.act(bata, w.start(3), w.end(3), "eat");
  w.talk(bata, at(3, "Ma,"), at(3, "chicken?") + 8);
  w.act(nanay, at(3, "She") - 4, w.end(3), "stand"); // she stops eating to say it
  w.cam(at(3, "She") - 6, w.head(nanay), { cut: true, yaw: -5, pitch: 3, fill: 0.52 });
  w.mood(nanay, at(3, "like"), "neutral");
  w.face(nanay, at(3, "like"), 0.3);
  w.mood(nanay, at(3, "smiled."), "smile");
  w.face(nanay, at(3, "smiled.") + 8, "right");
  w.mood(nanay, at(3, "I'm"), "happy");
  w.talk(nanay, at(3, "I'm"), at(3, "son.") + 10);

  // ---- 4–5: the school gate ----
  const s = w.place("eskwela");
  w.time(w.start(4), "umaga");
  w.bed("street_day", w.start(4), at(5, "That") - 8, 0.14);
  const ina = w.actor({ ...NANAY, parent: s, at: [-1.9, 0, 0.2], face: "right", mood: "happy" });
  const siya = w.actor({ ...ESTUDYANTE, parent: s, at: [0.35, 0, 0.2], face: "right", mood: "neutral" });
  const kaklase = w.actor({ ...ESTUDYANTE, hair: "side", skin: "light", bag: "#3f7fb5", parent: s, at: [1.15, 0, 0.1], face: "left", mood: "smile" });
  w.carry(ina, w.prop("baunan"), w.start(4));
  w.walk(ina, w.start(4) - 4, at(4, "lunch"), [-0.55, 0, 0.2]);
  w.cam(w.start(4), w.spot(s, 0.2, 0.85, 0.1), { cut: true, size: 2.3, yaw: 5, pitch: 5, fill: 0.9 });
  w.face(siya, at(4, "my"), "left");
  w.mood(siya, at(4, "school."), "shock");
  // the slippers, close: worn through at the heel
  const paa = w.group([0, 0, 0], w.place("eskwela"));
  const tsinelas = w.prop("tsinelas", [0, 0, 0], { parent: paa, color: "#7d93a6" });
  for (const x of [-0.065, 0.065]) w.cyl(0.02, 0.004, [x, 0.021, 0.07], "#4a3a2c", paa);
  for (const x of [-0.075, 0.055]) w.cyl(0.011, 0.004, [x, 0.021, 0.03], "#4a3a2c", paa);
  for (const x of [-0.065, 0.065]) w.cyl(0.022, 0.6, [x, 0.03, -0.02], "#241a16", paa);
  w.cam(at(4, "There") - 8, tsinelas, { cut: true, yaw: 14, pitch: 30, fill: 0.62 });
  w.cam(at(4, "Is") - 10, [siya, kaklase], { cut: true, yaw: 0, pitch: 4, fill: 0.8 });
  w.face(siya, at(4, "Is") - 10, "right");
  w.mood(siya, at(4, "Is"), "worried");
  w.act(kaklase, at(4, "Is"), at(4, "asked.") + 12, "point");
  w.talk(kaklase, at(4, "Is"), at(4, "maid?") + 8);
  w.cam(at(4, "I") - 14, w.head(siya), { cut: true, yaw: 3, pitch: 3, fill: 0.52 });
  w.face(siya, at(4, "I") - 4, 0.3);
  w.mood(siya, at(4, "I"), "shy");
  w.mood(siya, at(4, "nodded.") + 10, "sad");

  // she heard
  w.cam(w.start(5), w.head(ina), { cut: true, yaw: -4, pitch: 3, fill: 0.56 });
  w.mood(ina, w.start(5) - 2, "neutral");
  w.face(ina, w.start(5) - 2, 0.6);
  w.mood(ina, at(5, "everything,"), "sad");
  w.face(ina, at(5, "everything,") + 8, 0.2);

  // ---- 5: the same table that night ----
  const k2 = w.place("kusina", { lit: true });
  const gabi = at(5, "That") - 8;
  w.time(gabi, "loob_gabi");
  w.bed("rice_night", gabi, w.end(5), 0.1);
  const nanay2 = w.actor({ ...NANAY, parent: k2, at: [-0.42, 0, -0.55], base: "sit", face: "right", mood: "sad" });
  const bata2 = w.actor({ ...BATA, parent: k2, at: [0.42, 0, -0.55], base: "sit", face: "camera", mood: "shy", pose: "down" });
  for (const x of [-0.42, 0.42]) w.prop("bangko", [x, 0, -0.6], { parent: k2 });
  w.prop("plato", [-0.36, 0.58, 0.02], { parent: k2 });
  w.prop("tutong", [-0.36, 0.6, 0.02], { parent: k2 });
  w.prop("plato", [0.36, 0.58, 0.02], { parent: k2, n: 1 });
  w.prop("kaldero", [0.02, 0.58, -0.17], { parent: k2 });
  const hita2 = w.prop("manok", [-0.1, 0.72, 0.05], { parent: k2 });
  w.show(hita2, at(5, "there"));
  w.cam(gabi, [nanay2, bata2], { cut: true, yaw: 0, pitch: 12, fill: 0.84 });
  w.act(nanay2, at(5, "there") - 4, w.end(5), "give");
  w.move(hita2, at(5, "there"), at(5, "leg"), [0.34, 0.62, 0.08], { arc: 0.08 });
  w.sound("cup_set", at(5, "leg"), 0.2);
  w.face(bata2, at(5, "leg"), "left");
  w.mood(bata2, at(5, "leg"), "worried");
  w.mood(nanay2, at(5, "leg"), "smile");

  // ---- 6: Manila, and the phone at home ----
  const op = w.place("opisina");
  w.time(w.start(6), "gabi");
  w.bed("room", w.start(6), at(6, "I'm") - 12, 0.14);
  const anak = w.actor({ ...ANAK, parent: op, at: [0.1, 0, -0.55], base: "sit", face: "left", mood: "tired", pose: "work" });
  w.prop("upuan", [0.1, 0, -0.6], { parent: op, color: "#3f464f" });
  w.cam(w.start(6), w.spot(op, 0, 0.95, -0.3), { cut: true, size: 1.45, yaw: -6, pitch: 6, fill: 0.9 });
  w.sound("phone_buzz", at(6, "Every"), 0.3);
  w.act(anak, at(6, "called,"), w.end(6), "phone");
  w.face(anak, at(6, "called,"), "right");
  w.mood(anak, at(6, "I", 2), "worried");
  w.cam(at(6, "I", 2) - 6, w.head(anak), { cut: true, yaw: 4, pitch: 3, fill: 0.48 });
  w.face(anak, at(6, "hurry."), "left");
  w.mood(anak, at(6, "Did") - 6, "neutral");
  w.talk(anak, at(6, "Did"), at(6, "Ma?") + 8);
  const k3 = w.place("kusina", { lit: true });
  const sagot = at(6, "I'm") - 12;
  w.time(sagot, "loob_gabi");
  const lola = w.actor({ ...LOLA, parent: k3, at: [-0.42, 0, -0.55], base: "sit", face: "right", mood: "tired", pose: "phone" });
  w.prop("bangko", [-0.42, 0, -0.6], { parent: k3 });
  w.prop("bangko", [0.42, 0, -0.6], { parent: k3 });
  w.prop("plato", [-0.36, 0.58, 0.02], { parent: k3 });
  w.prop("baso", [-0.1, 0.58, 0.1], { parent: k3 });
  w.cam(sagot, w.spot(k3, -0.15, 0.95, -0.3), { cut: true, size: 1.45, yaw: 0, pitch: 10, fill: 0.9 });
  w.mood(lola, at(6, "I'm"), "smile");
  w.talk(lola, at(6, "I'm"), at(6, "son.") + 10);
  w.mood(lola, at(6, "son.") + 22, "sad");

  // ---- 7: the first pay ----
  const e = w.place("eskinita");
  w.time(w.start(7), "hapon");
  w.bed("street_day", w.start(7), w.end(7), 0.14);
  const uwi = w.actor({ ...ANAK, parent: e, at: [-0.15, 0, -5.4], face: "camera", mood: "happy" });
  const supot = w.prop("supot", [0, 0, 0], { color: "#e0c9a0" });
  w.carry(uwi, supot, w.start(7));
  w.walk(uwi, w.start(7), at(7, "It") - 4, [0, 0, 0.3]);
  w.cam(w.start(7), w.spot(e, 0, 1.25, -2.2), { cut: true, size: 2.5, yaw: 0, pitch: 4, fill: 0.9 });
  w.cam(at(7, "It") - 10, w.head(uwi), { cut: true, yaw: 3, pitch: 2, fill: 0.5 });
  w.mood(uwi, at(7, "It"), "smile");
  w.face(uwi, at(7, "her."), 0.5);

  // ---- 8: nobody home ----
  const k4 = w.place("kusina");
  w.time(w.start(8), "lungkot");
  w.bed("bedroom_clock", w.start(8), at(8, "She") - 8, 0.16);
  const dating = w.actor({ ...ANAK, parent: k4, at: [1.0, 0, 0.75], face: "left", mood: "smile" });
  w.carry(dating, w.prop("supot", [0, 0, 0], { color: "#e0c9a0" }), w.start(8));
  for (const x of [-0.42, 0.42]) w.prop("bangko", [x, 0, -0.6], { parent: k4 });
  w.prop("plato", [-0.36, 0.58, 0.02], { parent: k4 });
  w.cam(w.start(8), w.spot(k4, 0.3, 0.95, 0), { cut: true, size: 2.1, yaw: 0, pitch: 6, fill: 0.9 });
  w.mood(dating, at(8, "kitchen"), "worried");
  w.face(dating, at(8, "dark."), 0.2);
  const o = w.place("ospital");
  const ospital = at(8, "She") - 8;
  w.time(ospital, "puti");
  w.bed("room", ospital, w.end(10), 0.1);
  const maysakit = w.actor({ ...LOLA, top: "gown", parent: o, at: [-0.55, 0.5, -0.6], base: "bed", face: "right", mood: "asleep" });
  const bantay = w.actor({ ...ANAK, parent: o, at: [2.1, 0, 0.35], face: "left", mood: "shock" });
  const doktor = w.actor({ age: "adult", hair: "side", top: "coat", glasses: true, skin: "light", parent: o, at: [1.75, 0, -0.35], face: "left", mood: "sad" });
  w.hide(doktor, 0);
  w.walk(bantay, ospital, at(8, "hospital.") + 6, [1.0, 0, 0.35]);
  w.cam(ospital, w.spot(o, 0.2, 0.95, -0.2), { cut: true, size: 2.3, yaw: 0, pitch: 6, fill: 0.95 });
  w.mood(bantay, at(8, "hospital."), "worried");

  // ---- 9: what the doctor says ----
  const o2 = w.place("ospital");
  const tulog = w.actor({ ...LOLA, top: "gown", parent: o2, at: [-0.55, 0.5, -0.6], base: "bed", face: "right", mood: "asleep" });
  const doc = w.actor({ age: "adult", hair: "side", top: "coat", glasses: true, skin: "light", parent: o2, at: [1.35, 0, 0.5], face: "left", mood: "sad", pose: "hold" });
  const nakikinig = w.actor({ ...ANAK, parent: o2, at: [0.45, 0, 0.55], face: "right", mood: "worried" });
  w.cam(w.start(9), [nakikinig, doc], { cut: true, yaw: 4, pitch: 4, fill: 0.84 });
  w.talk(doc, at(9, "Her"), at(9, "time.") + 8);
  w.talk(doc, at(9, "She"), at(9, "meals"));
  w.mood(nakikinig, at(9, "sick"), "sad");
  w.hide(doc, at(9, "She") - 8); // out of the close-up
  w.cam(at(9, "She") - 8, w.head(nakikinig), { cut: true, yaw: 2, pitch: 3, fill: 0.54 });
  w.face(nakikinig, at(9, "skipping"), "left");
  w.mood(nakikinig, at(9, "meals"), "cry");
  w.cam(at(9, "meals"), w.head(tulog), { cut: true, yaw: -3, pitch: 4, fill: 0.5 });

  // ---- 10: the chicken, too late ----
  const o3 = w.place("ospital");
  w.time(w.start(10), "lungkot");
  const huli = w.actor({ ...LOLA, top: "gown", parent: o3, at: [-0.55, 0.5, -0.6], base: "bed", face: "right", mood: "sick" });
  const katabi = w.actor({ ...ANAK, parent: o3, at: [0.3, 0, 0.05], base: "sit", face: "left", mood: "smile" });
  w.prop("bangko", [0.3, 0, 0], { parent: o3 });
  const manok = w.prop("litson_manok", [0, 0, 0]);
  w.carry(katabi, manok, w.start(10), w.end(11), { x: 0.2 });
  w.cam(w.start(10), w.spot(o3, -0.1, 1.0, -0.2), { cut: true, size: 1.55, yaw: 0, pitch: 5, fill: 0.9 });
  w.mood(huli, at(10, "chicken"), "smile");
  w.act(huli, at(10, "took"), w.end(10), "give");
  w.mood(katabi, at(10, "hand."), "cry");
  w.cam(at(10, "I'm") - 10, w.head(huli), { cut: true, yaw: -3, pitch: 3, fill: 0.54 });
  w.talk(huli, at(10, "I'm"), at(10, "son.") + 10);
  w.mood(huli, at(10, "last"), "asleep");
  w.cam(at(10, "words.") - 4, w.head(katabi), { cut: true, yaw: 3, pitch: 3, fill: 0.56 });
  w.mood(katabi, at(10, "words.") + 12, "sob");

  // ---- 11–12: under the pot ----
  const k5 = w.place("kusina");
  w.bed("bedroom_clock", w.start(11), w.end(12), 0.12);
  const ulila = w.actor({ ...ANAK, color: "#3a3a3f", parent: k5, at: [0.42, 0, -0.55], base: "sit", face: "left", mood: "tired", pose: "stand" });
  for (const x of [-0.42, 0.42]) w.prop("bangko", [x, 0, -0.6], { parent: k5 });
  const libro = w.prop("notebook", [-0.02, 0.58, 0.05], { parent: k5, color: "#a8463c" });
  const kaldero = w.prop("kaldero", [-0.02, 0.61, 0.05], { parent: k5 });
  w.prop("kandila", [-0.46, 0.58, 0.1], { parent: k5 });
  w.prop("litrato", [-0.42, 0.58, -0.1], { parent: k5 });
  w.cam(w.start(11), w.spot(k5, 0, 0.95, -0.3), { cut: true, size: 1.75, yaw: 0, pitch: 8, fill: 0.9 });
  w.face(ulila, at(11, "funeral,"), 0.2);
  w.act(ulila, at(11, "found") - 6, at(11, "under") + 20, "work");
  w.cam(at(11, "old") - 8, libro, { cut: true, yaw: 6, pitch: 54, fill: 0.36 });
  w.move(kaldero, at(11, "old"), at(11, "notebook") + 12, [0.3, 0.61, -0.12], { arc: 0.12 });
  w.sound("cup_set", at(11, "notebook") + 12, 0.18);
  const sulat = w.letter(["Chicken is my", "favorite too.", "", "But I was happier", "watching my son", "get full."], {
    parent: k5, at: [0, 1.2, 1.0],
    from: [at(12, "Chicken"), at(12, "favorite"), at(12, "favorite"), at(12, "But"), at(12, "watching"), at(12, "get")],
    tears: [at(12, "full.") + 14, at(12, "full.") + 34],
  });
  w.show(sulat, w.start(12) - 2);
  w.sound("paper", w.start(12), 0.25);
  w.cam(w.start(12), sulat, { cut: true, yaw: 0, pitch: 0, fill: 0.9 });
  const iyak = at(12, "full.") + 54;
  w.hide(sulat, iyak);
  w.hide(ulila, w.start(12)); // not behind the page
  const iiyak = w.actor({ ...ANAK, color: "#3a3a3f", parent: k5, at: [0.42, 0, -0.55], base: "sit", face: "camera", mood: "sob" });
  w.show(iiyak, iyak);
  w.cam(iyak, w.head(iiyak), { cut: true, yaw: 0, pitch: 3, fill: 0.5 });
  w.act(iiyak, iyak + 45, w.end(12), "cover");

  // ---- 13: two plates ----
  const k6 = w.place("kusina");
  w.time(w.start(13), "loob");
  w.bed("room", w.start(13), w.total, 0.12);
  const ngayon = w.actor({ ...ANAK, color: "#7c8f6a", parent: k6, at: [0.42, 0, -0.55], base: "sit", face: "left", mood: "tired" });
  for (const x of [-0.42, 0.42]) w.prop("bangko", [x, 0, -0.6], { parent: k6 });
  const buo = w.prop("litson_manok", [0.02, 0.58, -0.12], { parent: k6 });
  const sa_kanya = w.prop("plato", [-0.36, 0.58, 0.06], { parent: k6, n: 1 });
  w.prop("plato", [0.36, 0.58, 0.06], { parent: k6 });
  const bigay = w.prop("manok", [0.02, 0.68, -0.02], { parent: k6 });
  w.show(bigay, at(13, "I") + 6);
  w.prop("litrato", [-0.42, 0.58, -0.26], { parent: k6 });
  w.cam(w.start(13), buo, { cut: true, yaw: -4, pitch: 56, fill: 0.5 });
  w.cam(at(13, "table"), w.spot(k6, 0, 0.95, -0.3), { cut: true, size: 1.5, yaw: 0, pitch: 12, fill: 0.9 });
  w.act(ngayon, at(13, "I"), at(13, "plates,") + 10, "give");
  w.move(bigay, at(13, "I") + 6, at(13, "two"), [-0.38, 0.62, 0.1], { arc: 0.1 });
  w.sound("cup_set", at(13, "two"), 0.2);
  w.mood(ngayon, at(13, "two"), "smile");
  w.cam(at(13, "one") + 4, sa_kanya, { cut: true, yaw: -8, pitch: 26, fill: 0.42 });
  w.cam(at(13, "But") - 4, w.head(ngayon), { cut: true, yaw: 2, pitch: 3, fill: 0.52 });
  w.face(ngayon, at(13, "But"), 0.2);
  w.mood(ngayon, at(13, "I", 2) + 4, "sad");
  w.mood(ngayon, at(13, "can't"), "cry");
  w.cam(at(13, "eat.") + 14, w.spot(k6, 0.05, 0.9, -0.2), { yaw: 0, pitch: 7, fill: 0.86, size: 1.6, dur: 90 });
}
