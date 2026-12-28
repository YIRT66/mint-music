export function compareVersions(a, b) {
  const parts = (v) => {
    if (
      typeof v !== "string" ||
      !/^v?(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(v)
    )
      throw Error("无效版本号");
    return v.replace(/^v/, "").split(".").map(Number);
  };
  const left = parts(a),
    right = parts(b);
  for (let i = 0; i < 3; i++)
    if (left[i] !== right[i]) return Math.sign(left[i] - right[i]);
  return 0;
}
export function releaseInfo(raw, current) {
  if (!raw || raw.draft !== false || raw.prerelease !== false)
    throw Error("没有正式发行版");
  const comparison = compareVersions(raw.tag_name, current);
  return {
    version: raw.tag_name.replace(/^v/, ""),
    newer: comparison > 0,
    comparison,
    date: /^\d{4}-\d\d-\d\dT/.test(raw.published_at)
      ? raw.published_at.slice(0, 10)
      : "",
    notes: typeof raw.body === "string" ? raw.body.trim().slice(0, 16000) : "",
  };
}
export function shouldPrompt(release, decision, now = Date.now()) {
  if (!release?.newer) return false;
  return (
    decision?.version !== release.version ||
    (!decision.skip && !(decision.until > now))
  );
}
