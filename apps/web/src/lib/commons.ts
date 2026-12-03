/** A Wikimedia Commons file: its thumbnail in one of Commons' standard widths, and its page. */
export function commonsFile(path: string) {
  const name = path.split("/").pop() ?? "";
  // SVG and TIFF files are thumbnailed as PNG.
  const png = /\.(svg|tiff?)$/i.test(name) ? ".png" : "";
  return {
    thumb: (width: 250 | 500) => encodeURI(`https://upload.wikimedia.org/wikipedia/commons/thumb${path}/${width}px-${name}${png}`),
    page: encodeURI(`https://commons.wikimedia.org/wiki/File:${name}`),
  };
}
