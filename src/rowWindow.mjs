// 固定行高列表只在快滚出缓冲区时更新，滚动途中不重复创建每一行。
export function visibleRange(count, row, offset, height, previous) {
  const first = Math.min(Math.max(0, count-1), Math.max(0, Math.floor(offset / row)));
  const last = Math.min(count, Math.max(first + 1, Math.ceil((offset + height) / row)));
  const padding = Math.min(32, Math.max(12, Math.ceil(height / row)));
  if (previous && previous.count === count && previous.row === row &&
      previous.start <= Math.max(0, first - 4) && previous.end >= Math.min(count, last + 4) &&
      previous.end - previous.start <= last - first + 3 * padding) return previous;
  return { count, row, start: Math.max(0, first - padding), end: Math.min(count, last + padding) };
}
