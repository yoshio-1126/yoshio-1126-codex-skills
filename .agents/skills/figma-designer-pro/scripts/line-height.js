// 読み込み済みの対象を走査し、整数％以外の行高を文字範囲ごとに返す。
// 件数は summary の値をそのまま報告する。
function auditLineHeights(root) {
  const counts = { integerPercent: 0, pixels: 0, auto: 0, fractionalPercent: 0 };
  const findings = [];
  let textLayers = 0;

  function inspect(node, start, end, height) {
    let kind;
    if (height.unit === 'PERCENT') {
      // Figmaが整数％を内部の単精度の比率から復元すると微差が出る。
      const nearest = Math.round(height.value);
      const precision = Math.abs(nearest) * Math.pow(2, -24);
      kind = Math.abs(height.value - nearest) <= precision ? 'integerPercent' : 'fractionalPercent';
    } else {
      kind = height.unit === 'PIXELS' ? 'pixels' : 'auto';
    }
    counts[kind]++;
    if (kind !== 'integerPercent') {
      findings.push({ id: node.id, name: node.name, start, end, lineHeight: height });
    }
  }

  function visit(node) {
    if (node.type === 'TEXT') {
      textLayers++;
      if (!node.characters.length) {
        inspect(node, 0, 0, node.lineHeight);
        return;
      }
      for (const range of node.getStyledTextSegments(['lineHeight'])) {
        inspect(node, range.start, range.end, range.lineHeight);
      }
    } else if ('children' in node) {
      for (const child of node.children) visit(child);
    }
  }

  const previous = figma.skipInvisibleInstanceChildren;
  try {
    figma.skipInvisibleInstanceChildren = false;
    visit(root);
    const summary = { textLayers, needsFix: findings.length, pixels: counts.pixels, auto: counts.auto,
      fractionalPercent: counts.fractionalPercent, integerPercent: counts.integerPercent };
    return { summary, textLayers, counts, findings };
  } finally {
    figma.skipInvisibleInstanceChildren = previous;
  }
}
