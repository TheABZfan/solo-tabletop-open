"""Drum patterns. Each kit lists hits with a light and a full pattern a bar; X x o are loud, middling and soft, "." is silence.
A pattern's length divides the bar evenly; "|" separates the bars of a longer pattern. 6/8 patterns have 6 or 12 steps."""

G = {
    'bodhran': {
        4: [('bodhran_lo', 'x.......o...x...', 'X..o..x.X..o..x.'), ('bodhran_hi', '..o...o...o...o.', '..xo..xo..xo.oxo'), ('bodhran_tap', '', 'o..oo..oo..oo.o.')],
        6: [('bodhran_lo', 'x..o..', 'X..x..'), ('bodhran_hi', '..o..o', '..x.ox'), ('bodhran_tap', '', '.o..o.')],
        3: [('bodhran_lo', 'x.....', 'X...o.'), ('bodhran_hi', '..o.o.', '..x.xo')]},
    'frame': {
        4: [('bodhran_lo', 'x...............|x.........o.....', 'X.....o.x.......|X.....o.x...o...'), ('bodhran_hi', '........o.......', '....o.....o.x...'), ('tamb', '', '........o.....o.')],
        3: [('bodhran_lo', 'x..', 'X..x..'), ('bodhran_hi', '..o', '..o.ox')],
        6: [('bodhran_lo', 'x.....', 'X..o..'), ('bodhran_hi', '...o..', '..ox.o')]},
    'darbuka': {
        4: [('dum', 'x.....x.x.......', 'X.....x.X.......'), ('tek', '....o.......o...', '..x.x..x..x.x.x.'), ('ka', '', 'o..o.oo.oo.o.o.o'), ('fcymb', '', '....o.......o...')],
        3: [('dum', 'x...x.', 'X...x.'), ('tek', '..o..o', '.xo.xo')],
        6: [('dum', 'x...x.', 'X...x.'), ('tek', '..o..o', '..xo.x'), ('ka', '', '.o.o.o')]},
    'saidi': {4: [('dum', 'x...o.x.........', 'X.....X.X.......'), ('tek', '..o.....o...o...', '..x.o.....x.X.xo'), ('ka', '', 'o.oo.oo.o.oo.oo.'), ('slap', '', '............x...')]},
    'stomp': {
        4: [('cajon_lo', 'x.......x.......', 'X.......X...x...'), ('bd_soft', 'o.......o.......', 'x.......x.......'), ('clap', '', '....x.......x...'), ('tamb', '', '..o.x.o...o.x.o.')],
        3: [('cajon_lo', 'x..', 'X..'), ('clap', '', '.xx')],
        6: [('cajon_lo', 'x..x..', 'X..X..'), ('clap', '', '...x..'), ('tamb', '', '..o..o')]},
    'cajon': {
        4: [('cajon_lo', 'x.....x.........', 'X.....x.x.......'), ('cajon_hi', '....o.......o...', '..o.X..o..o.X.oo')],
        3: [('cajon_lo', 'x..', 'X.....'), ('cajon_hi', '.oo', '..x.xo')],
        6: [('cajon_lo', 'x.....', 'X...o.'), ('cajon_hi', '...o..', '..oX.o')]},
    'spoons': {4: [('spoons', '..o...o...o...o.', 'x.oox.oox.oox.oo'), ('wood', '', '....x.......x...')], 6: [('spoons', '..o..o', 'x.ox.o')], 3: [('spoons', '.oo', 'x.oox.')]},
    'tamb': {4: [('tamb', '....o.......o...', '..o.x.o...o.x.o.')], 3: [('tamb', '.oo', '.xx')], 6: [('tamb', '...o..', '..ox.o')]},
    'brush': {
        4: [('rope_soft', '....o.......o...', '..o.x..o..o.x.oo'), ('bd_soft', 'o...............', 'x.......o.......'), ('hat', '', 'o...o.o.o...o.o.')],
        3: [('rope_soft', '.oo', '.xx'), ('bd_soft', 'o..', 'x..')],
        6: [('rope_soft', '...o..', '..ox.o'), ('bd_soft', 'o.....', 'x.....')]},
    'march': {
        4: [('rope', 'o...o...o...o.oo', 'X..xx...x..xx.xx|X..xx...x.xxxxxx'), ('bd', 'o.......o.......', 'X.......x.......'), ('cym_soft', '', '........o.......')],
        3: [('rope', 'o..o.o', 'X.xx.x'), ('bd', 'o..', 'X..')],
        6: [('rope', 'o..o.o', 'X..x.xX.xxxx'), ('bd', 'o..', 'X..x..')]},
    'war': {
        4: [('bigdrum', 'x...............', 'X.....x.x...x...'), ('taiko_gm@38', '', 'X..x..x.X..x..x.'), ('tom_lo', '........o.....o.', '..x..x....x..x.x'), ('tom_hi', '', '....x.......x.xx')],
        3: [('bigdrum', 'x..', 'X...x.'), ('taiko_gm@38', '', 'X..xx.'), ('tom_lo', '....o.', '..x..x')],
        6: [('bigdrum', 'x.....', 'X..x..'), ('taiko_gm@38', '', 'X.xx.x'), ('tom_lo', '...o..', '.xx.xx')]},
    'taiko': {
        4: [('taiko_gm@36', 'x.......x.......', 'X...X..xX...X...|X...X..xX.xxX.xx'), ('taiko_gm@46', '......o.......o.', '..xx..x...xx..x.'), ('bigdrum', '', 'X...............')],
        3: [('taiko_gm@36', 'x..', 'X...X.'), ('taiko_gm@46', '', '..x..x')],
        6: [('taiko_gm@36', 'x..x..', 'X..X..'), ('taiko_gm@46', '', '.xx.xx'), ('bigdrum', '', 'X.....')]},
    'gallop': {4: [('tom_lo', 'o.ooo.ooo.ooo.oo', 'X.xxX.xxX.xxX.xx'), ('bigdrum', 'x.......', 'X.......X.......'), ('rope', '', '....X.......X...')], 6: [('tom_lo', 'o..o..', 'X.xX.x'), ('bigdrum', 'x.....', 'X..X..')], 3: [('tom_lo', 'o.oo..', 'X.xxXx'), ('bigdrum', 'x..', 'X..')]},
    'toms': {
        4: [('tom_lo', 'x.....o.o.......', 'X..x..x.X..x..x.'), ('tom_hi', '..........o...o.', '..x.xx....x.x.xx'), ('bigdrum', '', 'X.......X.......')],
        6: [('tom_lo', 'x..o..', 'X..x.x'), ('tom_hi', '', '.xx.x.'), ('bigdrum', '', 'X.....')],
        3: [('tom_lo', 'x..', 'X...x.'), ('tom_hi', '', '..xx.x')]},
    'tribal': {
        4: [('conga', '..o...o...o...o.', '..x.xo..x.x.xo.o'), ('tumba', 'x.......o.......', 'X..x....X..x..x.'), ('bongo_hi', '', 'o.oo.oo.o.oo.oo.'), ('bodhran_lo', 'x...............', 'X.......X.......')],
        6: [('conga', '..o..o', '.xx.xo'), ('tumba', 'x.....', 'X..x..'), ('bongo_hi', '', 'o.oo.o')],
        3: [('conga', '..o..o', '.xx.xx'), ('tumba', 'x..', 'X...x.')]},
    'conga': {4: [('conga', '......o.......o.', 'o..x..xxo..x..x.'), ('tumba', 'o...............', '........x.....x.')], 3: [('conga', '..o..o', 'o.x.xx')], 6: [('conga', '..o..o', 'o.xo.x')]},
    'wood': {4: [('wood_lo', 'x.......o.......', 'x..o..x.x..o....'), ('wood_hi', '......o.........', '..x..x....x..xx.'), ('wood', '', '....x.......x...')], 6: [('wood_lo', 'x.....', 'x..x..'), ('wood_hi', '...o..', '..x.xx')], 3: [('wood_lo', 'x..', 'x...x.'), ('wood_hi', '..o', '..x..x')]},
    'clop': {4: [('wood_lo', 'x.......x.......', 'x...x...x...x...'), ('wood_hi', '..o.......o.....', '...o...o...o...o')], 6: [('wood_lo', 'x..x..', 'x..x..'), ('wood_hi', '..o..o', '..o..o')], 3: [('wood_lo', 'x..', 'x.x.x.'), ('wood_hi', '', '...o.o')]},
    'clock': {4: [('wood', 'o...o...o...o...', 'x...o...x...o...'), ('claves', '', '..o...o...o...o.')], 3: [('wood', 'ooo', 'xoo'), ('claves', '', '.o.o.o')], 6: [('wood', 'o..o..', 'x..o..')]},
    'anvil': {4: [('anvil', '....x...........', '....X.......X...'), ('bigdrum', 'x.......', 'X.......X.x.....'), ('tom_lo', '', '..x...x...x...xx')], 6: [('anvil', '...x..', '...X..'), ('bigdrum', 'x.....', 'X.....')], 3: [('anvil', '.x.', '.X.'), ('bigdrum', 'x..', 'X..')]},
    'metal': {4: [('brake', '..o.......o.....', '..x.x...x.x...x.'), ('anvil', '', '....x.......x...'), ('wood_lo', 'x.......x.......', 'X..x..x.X..x..x.')], 6: [('brake', '...o..', '..xx.x'), ('wood_lo', 'x.....', 'X..x..')], 3: [('brake', '..o', '..x.x.'), ('wood_lo', 'x..', 'X..')]},
    'heart': {4: [('bd_soft', 'x..o............', 'x..o....x..o....')], 3: [('bd_soft', 'x.o...', 'x.o...')], 6: [('bd_soft', 'x.o...', 'x.ox.o')]},
    'low': {4: [('bd_soft', 'x...............|................', 'x...............|x.......o.......')], 3: [('bd_soft', 'x..|...', 'x..')], 6: [('bd_soft', 'x.....|......', 'x.....')]},
    'far': {4: [('bigdrum', 'x.....x.........|................', 'X.....x.x.......|x...........x.x.')], 3: [('bigdrum', 'x..|...', 'X...x.')], 6: [('bigdrum', 'x.....', 'X...x.')]},
    'timp': {4: [('timpani@r', 'x...............', 'X.....x.X...x.xx'), ], 3: [('timpani@r', 'x..', 'X...xx')], 6: [('timpani@r', 'x.....', 'X..x.x')]},
    'timpslow': {4: [('timpani@r', 'x...............|........o...o...', 'x.......o.......|x.......o...o...')], 3: [('timpani@r', 'x..|...', 'x..|x.o')], 6: [('timpani@r', 'x.....', 'x..o..')]},
    'snare': {4: [('snare', '....o.......o...', 'x.xxx.x.x.xxx.xx'), ('bd', 'x.......', 'X.....x.X.......')], 6: [('snare', '...o..', 'x.xX.x'), ('bd', 'x.....', 'X.....')], 3: [('snare', '.oo', 'x.xxxx'), ('bd', 'x..', 'X..')]},
    'sleigh': {4: [('sleigh', 'o...o...o...o...', 'x...o...x...o...')], 3: [('sleigh', 'ooo', 'xoo')], 6: [('sleigh', 'o..o..', 'x.ox.o')]},
    'claps': {4: [('clap', '....o.......o...', '....x.......x.x.')], 6: [('clap', '...o..', '...x..')], 3: [('clap', '.oo', '.xx')]},
    'castanets': {4: [('spoons', 'o.......', 'x..ox.oox..ox.oo|x..ox.ooxxxxx...'), ('cajon_lo', 'x.......', 'X.....x.X.......')], 3: [('spoons', 'o..', 'x.oox.')], 6: [('spoons', 'o..o..', 'x.oxoo')]},
}
VEL = {'X': 1.0, 'x': .72, 'o': .42}
