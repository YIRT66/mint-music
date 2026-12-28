// 根据歌词段落建立可复现的候选列表。第三方模型的手编分镜和手动场景不参与重排。
const catalog = {
  coast: [
    /海|浪|潮|岛|岸|灯塔|港湾|ocean|waves?|shore|sea\b/iu,
    "wander sweep down",
    "wave arc float",
    "tide",
    "shower none",
    "xiao",
  ],
  snow: [
    /雪|冬|冷|霜|寒|冰|snow|winter|frost/iu,
    "down climb page",
    "float ink arc",
    "bloom",
    "none",
    "xiao",
  ],
  rail: [
    /车|窗外|车站|启程|沿途|归途|旅|出发|奔赴|列车|rail|train|station/iu,
    "left right stairs",
    "trail reel arc",
    "shutter",
    "leaks none",
    "smiley",
  ],
  eclipse: [
    /日落|落日|黄昏|黎明|黑夜|日食|月亮|sunset|dusk|eclipse/iu,
    "climb up loop",
    "orbit fan prism",
    "iris",
    "none meteor",
    "smiley",
  ],
  gallery: [
    /相片|照片|昨天|记忆|回忆|珍藏|旧时|记得|photo|remember|memory/iu,
    "right snake single",
    "reel fold float",
    "aperture",
    "leaks none",
    "xiao",
  ],
  tunnel: [
    /飞行|加速|穿过|尽头|穿越|隧道|飞驰|奔跑|speed|race|fly/iu,
    "up sweep right",
    "punch prism trail",
    "aperture",
    "none",
    "smiley",
  ],
  ripple: [
    /水|涟漪|波纹|呼吸|心跳|回声|雨|river|water|echo/iu,
    "sweep up wander",
    "wave float trail",
    "tide",
    "none",
    "xiao",
  ],
  prismfield: [
    /光芒|碎片|碎裂|彩虹|玻璃|霓虹|折射|光线|反射|neon|glass|prism/iu,
    "snake sweep loop",
    "prism split orbit",
    "tiles",
    "none",
    "smiley",
  ],
  kinetic: [
    /大声|呐喊|别怕|勇敢|爆发|自由|心脏|节奏|嘶吼|shout|break|free/iu,
    "wander stairs loop",
    "split punch trail",
    "shutter",
    "none",
    "tracking",
  ],
  clockwork: [
    /时间|时钟|指针|那年|时光|岁月|秒|过去|time|clock|years?/iu,
    "single down page",
    "fan fold orbit",
    "iris",
    "none",
    "light",
  ],
  noir: [
    /独自|失去|沉默|孤独|安静|告别|寂寞|黑暗|无言|alone|quiet|silence/iu,
    "page single",
    "ink fold float",
    "blind",
    "none",
    "light",
  ],
  silk: [
    /轻轻|喜欢|温柔|拥抱|微笑|掌心|温暖|心动|恋人|爱你|love|soft|smile/iu,
    "page stairs down",
    "float arc wave",
    "bloom",
    "none",
    "light",
  ],
  mesh: [
    /电流|机械|数字|节拍|脉冲|网络|屏幕|electr|signal|beat/iu,
    "snake up sweep",
    "prism trail reel",
    "tiles",
    "none",
    "light",
  ],
  lumen: [
    /星光|星空|宇宙|星河|星辰|银河|流星|夜空|星球|stars?|galaxy|sky/iu,
    "wander climb loop",
    "orbit arc float",
    "aperture",
    "meteor none",
    "smiley",
  ],
  festival: [
    /烟花|灯火|约定|城市|烟火|庆祝|夜晚|相爱|火花|firework|city|lights/iu,
    "stairs up wander",
    "arc wave reel",
    "tide",
    "lanterns none",
    "xiao",
  ],
  letterpress: [
    /山|风|春|花|树|故乡|信笺|明月|江|云|秋|风景|wind|spring|flowers?/iu,
    "down page climb",
    "ink fold fan",
    "bloom",
    "cranes none",
    "brush",
  ],
  cutout: [
    /疯狂|燃烧|摇滚|跳舞|舞台|热血|派对|rock|dance|wild|fire/iu,
    "snake single sweep",
    "split punch fold",
    "sweep",
    "none",
    "smiley",
  ],
};
const relatives = {
  lumen: "coast eclipse snow ripple prismfield",
  festival: "silk rail gallery prismfield",
  letterpress: "noir snow clockwork silk gallery",
  cutout: "kinetic mesh tunnel prismfield",
};
const art = {
  lumen: [
    ["galaxy", "orbitarium"],
    ["earth", "lake"],
    ["crab", "orbitarium"],
    ["stars", "film"],
  ],
  festival: [
    ["dawn", "film"],
    ["stars", "lake"],
  ],
  letterpress: [
    ["lilies", "garden"],
    ["blossom", "garden"],
    ["wave", "lake"],
  ],
  cutout: [
    ["wave", "facets"],
    ["crab", "film"],
  ],
};
const variants = {
  ink: ["trace", "wind", "marker"],
  fold: ["unroll", "peel", "foil"],
  orbit: ["gather", "scatter", "halo"],
  float: ["sail", "scatter", "plain"],
  wave: ["unroll", "sink", "foil"],
  reel: ["cascade", "sink", "echo"],
  punch: ["cascade", "fuse", "relief"],
  prism: ["splice", "shear", "echo"],
  trail: ["sail", "wind", "echo"],
  split: ["splice", "shear", "relief"],
  arc: ["sail", "wind", "foil"],
  fan: ["gather", "peel", "marker"],
};
const keys = Object.keys(catalog);
const hash = (seed, s) => {
  let v = seed;
  for (const ch of s) v = Math.imul(v ^ ch.codePointAt(0), 16777619);
  return v >>> 0;
};
const tokens = (s) => s.split(" ");
function sections(shots) {
  const groups = [];
  for (const shot of shots) {
    const group = groups.at(-1),
      first = group?.[0];
    const length = group?.length || 0;
    const gap = first && shot.time - first.time;
    if (
      !first ||
      !!shot.interlude !== !!first.interlude ||
      (shot.interlude
        ? gap >= 11
        : gap >= 19 ||
          length >= 8 ||
          (length >= 3 &&
            gap >= 7 &&
            (shot.part !== first.part ||
              shot.scene !== group.at(-1).scene ||
              shot.chorus !== group.at(-1).chorus)))
    ) {
      groups.push([shot]);
    } else group.push(shot);
  }
  const tail = groups.at(-1),
    prev = groups.at(-2);
  if (
    prev &&
    tail.length < 3 &&
    !tail[0].interlude &&
    !prev[0].interlude &&
    tail.at(-1).end - prev[0].time < 23
  ) {
    prev.push(...tail);
    groups.pop();
  }
  return groups;
}
export function editionKey(track) {
  return [track.provider || "local", track.id || track.title].join(":");
}
export function automaticCut(shots, track, edition = 0, cloud = false) {
  if (!Number.isSafeInteger(edition) || edition < 0) edition = 0;
  const history = [],
    result = [];
  const groups = sections(shots);
  const seed = hash(
    shots[0]?.seed || 71,
    [track.title, track.artist, track.id].join("/"),
  );
  const recent = (field, n = 2) => history.slice(-n).map((h) => h[field]);
  const uses = new Map();
  let lastMotion, lastEntry;
  for (const [i, group] of groups.entries()) {
    const first = group[0],
      cue = group[Math.floor((group.length - 1) / 2)];
    const verses = group.map((s) => s.words?.map((w) => w.text).join("") || "");
    const text = verses.join(" ");
    const rapid =
      group.filter((s) => s.editorial?.rapid).length >= group.length * 0.5;
    const chorus = group.filter((s) => s.chorus).length >= group.length * 0.5;
    const ambient = !!first.interlude;
    const salt = hash(seed, text + " " + i + " " + Math.floor(edition / 3));
    const rank = keys
      .map((scene) => {
        const match = catalog[scene][0];
        const evidence = verses.reduce(
          (n, line, k) =>
            n +
            (match.test(line)
              ? (1.35 - k * 0.12) * Math.min(1, group[k].span / 2.1)
              : 0),
          0,
        );
        const weight =
          (evidence > 0 ? 4 + 4 * evidence : 0) +
          (match.test(track.title || "") ? 2 : 0);
        const suggested = scene === cue.scene ? (cloud ? 4.8 : 1.25) : 0;
        const family = relatives[cue.scene]?.split(" ").includes(scene)
          ? 1.8
          : 0;
        const rhythm =
          rapid || chorus
            ? [
                "kinetic",
                "mesh",
                "tunnel",
                "prismfield",
                "cutout",
                "festival",
              ].includes(scene)
              ? 2.7
              : -0.6
            : [
                  "rail",
                  "snow",
                  "silk",
                  "coast",
                  "letterpress",
                  "noir",
                  "ripple",
                  "clockwork",
                ].includes(scene)
              ? 1
              : 0;
        const rest =
          ambient && ["kinetic", "cutout", "mesh", "noir"].includes(scene)
            ? -5
            : 0;
        const cooldown = recent("scene", 1).includes(scene)
          ? 28
          : recent("scene", 3).includes(scene)
            ? 11
            : 0;
        const variety = (hash(salt, scene) % 1000) / 510;
        return {
          scene,
          score:
            weight +
            suggested +
            family +
            rhythm +
            rest +
            variety -
            cooldown -
            (uses.get(scene) || 0) * 2.2,
        };
      })
      .sort((a, b) => b.score - a.score);
    const available = rank.filter(
      (item) => !recent("scene", 2).includes(item.scene),
    );
    const scene = available[edition % 3].scene;
    const count = uses.get(scene) || 0;
    uses.set(scene, count + 1);
    const [, paths, motions, transition, overlays, face] = catalog[scene];
    function pick(values, field) {
      const choices = tokens(values);
      const fresh = choices.filter((v) => !recent(field).includes(v));
      const list = fresh.length ? fresh : choices;
      return list[(salt + edition + count) % list.length];
    }
    const route = ambient ? "single" : pick(paths, "route");
    const foreground = pick(overlays, "foreground");
    const locations = {
      rail: ["metropolis", "tokyo"],
      coast: ["surf", "mist"],
      snow: ["glacier", "polar"],
      eclipse: ["valley", "flare"],
      lumen: ["starscape", "polar"],
      festival: ["tokyo", "metropolis"],
    };
    const photos = locations[scene];
    const real = photos && (!art[scene] || (count + edition + salt) % 3 !== 0);
    const paints = art[scene];
    const custom =
      paints &&
      !ambient &&
      (cue.background &&
      !["stage", "auto"].includes(cue.background) &&
      cue.scene === scene
        ? [cue.background, paints[0][1]]
        : paints[(salt + edition + count) % paints.length]);
    const [background, composition] = real
      ? [photos[(edition + salt + count) % photos.length], "plain"]
      : custom || ["stage", "plain"];
    const distance = rapid
      ? "near"
      : route === "page" || route === "single"
        ? "auto"
        : chorus && group.length >= 3
          ? "wide"
          : "auto";
    const lens = pick(
      ambient
        ? "pull orbit slide"
        : rapid
          ? "float slide"
          : chorus
            ? "travel orbit push"
            : "float crane pan slide push",
      "lens",
    );
    history.push({ scene, route, foreground, lens });
    const moves = tokens(motions);
    for (const [j, s] of group.entries()) {
      const dense = s.editorial?.rapid;
      const pool = dense ? ["trail", "split", "ink"] : moves;
      const wanted =
        cloud && s.scene === scene && j === 0 && variants[s.motion]
          ? s.motion
          : pool[(salt + edition + Math.floor(j / 3) + j) % pool.length];
      const fresh = pool.find(
        (m) => m !== lastMotion && variants[m][0] !== lastEntry,
      );
      const motion =
        lastMotion === wanted || lastEntry === variants[wanted][0]
          ? fresh || wanted
          : wanted;
      const [entry, exit, finish] = variants[motion];
      lastMotion = motion;
      lastEntry = entry;
      const quiet = route === "page" || scene === "noir" || face === "light";
      const font =
        scene === cue.scene && cue.font && cue.font !== "auto" && !rapid
          ? cue.font
          : face;
      result.push({
        ...s,
        scene,
        route,
        distance:
          !dense &&
          !rapid &&
          j === 1 &&
          s.span > 2.65 &&
          group[0].span > 2.65 &&
          (chorus ||
            /远方|飞行|天际|穿越|启程|星河|银河|地平线|海平线/.test(text))
            ? "far"
            : distance === "wide" && j !== 1
              ? "near"
              : distance,
        lens,
        background,
        composition,
        transition,
        foreground: real ? "none" : foreground,
        font: font === "xiao" && scene !== "letterpress" ? "light" : font,
        motion,
        entry,
        exit,
        finish: quiet || dense || scene === "kinetic" ? "auto" : finish,
        accent: cue.accent,
        power: Math.min(s.power, dense ? 0.88 : quiet ? 0.92 : 1.26),
        layout: route === "page" && s.layout === "columns" ? "auto" : s.layout,
      });
    }
  }
  return result;
}
