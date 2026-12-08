// Figma Plugin API. All paths are child indices relative to one revised root.
async function runEditProbe(root, spec) {
  const at = (node, path) => path.reduce((n, i) => {
    if (!Number.isInteger(i) || i < 0 || !n.children?.[i]) throw Error("Invalid path " + path);
    return n.children[i];
  }, node);
  const position = (node, axis) => node.absoluteTransform[axis === "x" ? 0 : 1][2];
  const close = (a, b) => Math.abs(a - b) <= 0.01;
  const copy = root.clone();
  try {
    // A test instance must be independent of the design's layout flow.
    figma.currentPage.appendChild(copy);
    if (!close(copy.width, root.width) || !close(copy.height, root.height))
      throw Error("Clone dimensions differ from baseline");
    if (spec.kind === "text") {
      const text = at(copy, spec.text), watch = at(copy, spec.watch);
      if (text.type !== "TEXT" || !text.characters.length || text === watch) throw Error("Invalid text probe");
      if (!["y", "height"].includes(spec.measure)) throw Error("Unknown height measure");
      const read = () => spec.measure === "height" ? watch.height : position(watch, "y") - position(copy, "y");
      const h = text.height, before = read();
      for (const font of text.getRangeAllFontNames(0, text.characters.length)) await figma.loadFontAsync(font);
      text.insertCharacters(text.characters.length, "\n追従確認".repeat(12), "BEFORE");
      const after = read();
      return {pass: text.height > h + 0.01 && after > before + 0.01, values: [h, text.height, before, after]};
    }
    if (spec.kind === "width") {
      const outer = at(copy, spec.outer), body = at(copy, spec.body);
      if (outer === body || !spec.outer.every((v,i) => spec.body[i] === v)) throw Error("Body must be a descendant");
      const before = [outer.width, body.width];
      if (!Number.isFinite(spec.delta) || spec.delta === 0 || outer.width + spec.delta <= 0 ||
          !Number.isFinite(spec.bodyDelta) || spec.bodyDelta === 0) throw Error("Invalid width delta");
      outer.resize(outer.width + spec.delta, outer.height);
      const after = [outer.width, body.width];
      return {pass: close(after[0] - before[0], spec.delta) && close(after[1] - before[1], spec.bodyDelta), values: [...before, ...after]};
    }
    if (spec.kind === "order") {
      const parent = at(copy, spec.parent), a = parent.children?.[spec.first], b = parent.children?.[spec.second];
      if (!a || !b || !Number.isInteger(spec.first) || spec.second !== spec.first + 1 ||
          !["x","y"].includes(spec.axis)) throw Error("Invalid adjacent pair or axis");
      const read = () => position(b, spec.axis) - position(a, spec.axis);
      const before = read();
      parent.insertChild(spec.first, b);
      const after = read();
      return {pass: parent.children[spec.first] === b && parent.children[spec.second] === a &&
        Math.abs(before) > 0.01 && Math.abs(after) > 0.01 && Math.sign(before) !== Math.sign(after), values: [before, after]};
    }
    throw Error("Unknown probe kind " + spec.kind);
  } finally {
    copy.remove();
  }
}
