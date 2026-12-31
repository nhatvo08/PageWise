// PageWise already requires WOFF2 for its local UI fonts. Keep the same
// KaTeX families and weights without also emitting the WOFF and TTF copies.
module.exports = {
  postcssPlugin: "pagewise-katex-fonts",
  AtRule: {
    "font-face"(rule) {
      rule.walkDecls("src", (declaration) => {
        const [first, ...fallbacks] = declaration.value.split(",");
        if (!fallbacks.length || !/KaTeX_[^)]*\.woff2["']?\)/i.test(first)) return;
        if (fallbacks.every((src) => /KaTeX_[^)]*\.(woff|ttf)["']?\)/i.test(src))) {
          declaration.value = first;
        }
      });
    },
  },
};
