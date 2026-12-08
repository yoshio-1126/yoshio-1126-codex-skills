// Read-only. Find absolute-positioned layers and layers that do not show in the design.
// Returns { summary, rows }. Report the counts in summary as they are.
function auditAbsoluteAndHidden(root) {
  const rows = [];
  const shows = paint => paint.visible !== false && (paint.opacity === undefined || paint.opacity > 0);
  function painted(node) {
    const fills = 'fills' in node && Array.isArray(node.fills) ? node.fills.filter(shows) : [];
    const strokes = 'strokes' in node && Array.isArray(node.strokes) ? node.strokes.filter(shows) : [];
    const weight = typeof node.strokeWeight === 'number' ? node.strokeWeight : 1;
    const effects = 'effects' in node ? node.effects.filter(effect => effect.visible !== false) : [];
    return fills.length > 0 || (strokes.length > 0 && weight > 0) || effects.length > 0;
  }
  function outside(box, clip) {
    return box.x >= clip.x + clip.width || box.x + box.width <= clip.x ||
      box.y >= clip.y + clip.height || box.y + box.height <= clip.y;
  }
  function push(kind, node, parent, instanceId, extra) {
    const references = node.componentPropertyReferences || {};
    rows.push(Object.assign({
      kind, id: node.id, name: node.name, type: node.type,
      parentId: parent ? parent.id : null, parentName: parent ? parent.name : null,
      instanceId, isMask: node.isMask === true,
      hasReactions: Array.isArray(node.reactions) && node.reactions.length > 0,
      boundToProperty: Boolean(references.visible),
      parentLayout: parent && 'layoutMode' in parent ? parent.layoutMode : 'NONE'
    }, extra || {}));
  }
  function visit(node, parent, instanceId, clips) {
    const owner = node.type === 'INSTANCE' ? node.id : instanceId;
    if (node !== root) {
      if (node.layoutPositioning === 'ABSOLUTE') push('absolute', node, parent, instanceId);
      if (node.visible === false) { push('hidden', node, parent, instanceId); return; }
      if (node.opacity === 0) { push('transparent', node, parent, instanceId); return; }
      const box = node.absoluteBoundingBox;
      if (box && clips.some(clip => outside(box, clip))) { push('clippedOut', node, parent, instanceId); return; }
      const hasChildren = 'children' in node && node.children.length > 0;
      if (node.type === 'TEXT') {
        if (node.characters.trim() === '') push('emptyText', node, parent, instanceId);
      } else if (!hasChildren && !painted(node)) {
        push('children' in node ? 'emptyContainer' : 'unpainted', node, parent, instanceId,
          { width: node.width, height: node.height });
      }
    }
    if (!('children' in node)) return;
    const next = node.clipsContent === true && node.absoluteBoundingBox
      ? clips.concat([node.absoluteBoundingBox]) : clips;
    for (const child of node.children) visit(child, node, owner, next);
  }
  visit(root, null, null, []);
  const count = (kind, test) => rows.filter(row => row.kind === kind && (!test || test(row))).length;
  const unseen = rows.filter(row => row.kind !== 'absolute');
  const summary = {
    absolute: count('absolute'),
    absoluteInInstance: count('absolute', row => row.instanceId),
    absoluteOutsideInstance: count('absolute', row => !row.instanceId),
    hidden: count('hidden'),
    transparent: count('transparent'),
    clippedOut: count('clippedOut'),
    unpainted: count('unpainted'),
    emptyContainer: count('emptyContainer'),
    emptyText: count('emptyText'),
    unseen: unseen.length,
    unseenInInstance: unseen.filter(row => row.instanceId).length,
    unseenOutsideInstance: unseen.filter(row => !row.instanceId).length,
    unseenWithRole: unseen.filter(row => row.isMask || row.hasReactions || row.boundToProperty).length
  };
  return { summary, rows };
}
