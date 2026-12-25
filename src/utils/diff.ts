export interface DiffLine {
  type: "equal" | "add" | "remove";
  text: string;
  oldNum?: number;
  newNum?: number;
}

/**
 * Simple, fast line-level diff using longest common subsequence DP
 * with a safeguard for very large files.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");

  // Guard against extreme sizes in browser memory
  if (a.length * b.length > 220000) {
    const out: DiffLine[] = [];
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        out.push({ type: "equal", text: a[i] ?? "", oldNum: i + 1, newNum: i + 1 });
      } else {
        if (i < a.length) out.push({ type: "remove", text: a[i], oldNum: i + 1 });
        if (i < b.length) out.push({ type: "add", text: b[i], newNum: i + 1 });
      }
    }
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "equal", text: a[i], oldNum: i + 1, newNum: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "remove", text: a[i], oldNum: i + 1 });
      i++;
    } else {
      result.push({ type: "add", text: b[j], newNum: j + 1 });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: "remove", text: a[i], oldNum: i + 1 });
    i++;
  }
  while (j < n) {
    result.push({ type: "add", text: b[j], newNum: j + 1 });
    j++;
  }

  return result;
}
