// Read-only. Measure direct, visible content in the coordinate system of each parent.
// Returns { summary, findings }. Report the counts in summary as they are.
function auditContentFit(root) {
  const findings = [];
  const EPSILON = 0.01; // 浮動小数の演算誤差とみなす越境量（px）
  function visit(parent, instanceId) {
    if (!('children' in parent) || parent.visible === false) return;
    const auto = 'layoutMode' in parent && parent.layoutMode !== 'NONE';
    const isFrame = ['FRAME', 'COMPONENT', 'INSTANCE', 'COMPONENT_SET'].includes(parent.type);
    const owner = parent.type === 'INSTANCE' ? parent.id : instanceId;
    for (const child of parent.children) {
      if (child.visible === false) continue;
      const isText = child.type === 'TEXT';
      if (isFrame && (isText || !auto || child.layoutPositioning !== 'ABSOLUTE')) {
        const [[a, b, x], [c, d, y]] = child.relativeTransform;
        const dx = a * child.width, dy = b * child.height;
        const ex = c * child.width, ey = d * child.height;
        const left = x + Math.min(0, dx) + Math.min(0, dy);
        const right = x + Math.max(0, dx) + Math.max(0, dy);
        const top = y + Math.min(0, ex) + Math.min(0, ey);
        const bottom = y + Math.max(0, ex) + Math.max(0, ey);
        if (left < 0 || top < 0 || right > parent.width || bottom > parent.height) {
          const overflow = {
            left: Math.max(0, -left), right: Math.max(0, right - parent.width),
            top: Math.max(0, -top), bottom: Math.max(0, bottom - parent.height)
          };
          const maxOverflow = Math.max(overflow.left, overflow.right, overflow.top, overflow.bottom);
          findings.push({
            parentId: parent.id, parentName: parent.name, childId: child.id, childName: child.name,
            childType: child.type, childWidth: child.width, childHeight: child.height,
            width: parent.width, height: parent.height, left, right, top, bottom,
            overflow, maxOverflow, negligible: maxOverflow < EPSILON, instanceId: owner,
            horizontal: parent.layoutSizingHorizontal, vertical: parent.layoutSizingVertical,
            clipsContent: parent.clipsContent
          });
        }
      }
      visit(child, owner);
    }
  }
  visit(root, null);
  const real = findings.filter(finding => !finding.negligible);
  const summary = {
    candidates: findings.length,
    negligible: findings.length - real.length,
    toReview: real.length,
    toReviewText: real.filter(finding => finding.childType === 'TEXT').length,
    toReviewInInstance: real.filter(finding => finding.instanceId).length,
    toReviewOutsideInstance: real.filter(finding => !finding.instanceId).length
  };
  return { summary, findings };
}
