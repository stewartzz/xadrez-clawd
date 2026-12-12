# Redesenha o 2 e o 5 da Pixelify Sans (que parecem S) e gera src/assets/fonts/pixelify-digits-*.woff2.
# Uso, na raiz do projeto: pip install fonttools brotli skia-pathops && python3 scripts/fix-pixel-digits.py
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.removeOverlaps import removeOverlaps
from fontTools import subset
SRC = 'node_modules/@fontsource/pixelify-sans/files/pixelify-sans-latin-%s-normal.woff2'
OUT = 'src/assets/fonts/pixelify-digits-%s.woff2'
# grade 5x7 da própria fonte (bordas sobrepostas como no desenho original)
GRID = {
  '400': dict(c=[(60,161),(151,251),(241,343),(333,433),(423,525)], r=[(-12,88),(78,179),(169,270),(260,359),(350,450),(440,540),(530,631)]),
  '600': dict(c=[(61,179),(150,268),(238,358),(328,446),(417,536)], r=[(-11,113),(75,200),(163,288),(251,374),(337,461),(424,548),(511,636)]),
}
# de cima (linha 6) para baixo (linha 0)
GLYPHS = {
  'two':  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  'five': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
}
for w, g in GRID.items():
    f = TTFont(SRC % w)
    cmap = f.getBestCmap()
    for gname, rows in GLYPHS.items():
        pen = TTGlyphPen(None)
        for i, line in enumerate(rows):
            y0, y1 = g['r'][6 - i]
            for j, ch in enumerate(line):
                if ch != '#': continue
                x0, x1 = g['c'][j]
                pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
        name = cmap[ord('2' if gname == 'two' else '5')]
        f['glyf'][name] = pen.glyph()
    removeOverlaps(f, [cmap[ord('2')], cmap[ord('5')]])
    for n in (cmap[ord('2')], cmap[ord('5')]):
        f['glyf'][n].recalcBounds(f['glyf'])
        f['hmtx'][n] = (f['hmtx'][n][0], f['glyf'][n].xMin)
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = []; opts.name_IDs = ['*']
    s = subset.Subsetter(opts); s.populate(unicodes=[0x32, 0x35]); s.subset(f)
    f.flavor = 'woff2'; f.save(OUT % w)
    print(w, 'ok')
