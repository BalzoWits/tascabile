"""Genera gfx.h (sprite, font, sfondo) per il gioco demo. Grafica originale."""
import math, random
random.seed(7)
FONT = {
'A':'01110 10001 10001 11111 10001 10001 10001','B':'11110 10001 11110 10001 10001 10001 11110','C':'01111 10000 10000 10000 10000 10000 01111',
'D':'11110 10001 10001 10001 10001 10001 11110','E':'11111 10000 11110 10000 10000 10000 11111','F':'11111 10000 11110 10000 10000 10000 10000',
'G':'01111 10000 10000 10011 10001 10001 01111','H':'10001 10001 11111 10001 10001 10001 10001','I':'01110 00100 00100 00100 00100 00100 01110',
'L':'10000 10000 10000 10000 10000 10000 11111','M':'10001 11011 10101 10101 10001 10001 10001','N':'10001 11001 10101 10011 10001 10001 10001',
'O':'01110 10001 10001 10001 10001 10001 01110','P':'11110 10001 10001 11110 10000 10000 10000','Q':'01110 10001 10001 10001 10101 10010 01101',
'R':'11110 10001 10001 11110 10100 10010 10001','S':'01111 10000 01110 00001 00001 00001 11110','T':'11111 00100 00100 00100 00100 00100 00100',
'U':'10001 10001 10001 10001 10001 10001 01110','V':'10001 10001 10001 10001 01010 01010 00100','Z':'11111 00001 00010 00100 01000 10000 11111',
'0':'01110 10011 10101 10101 11001 10001 01110','1':'00100 01100 00100 00100 00100 00100 01110','2':'01110 10001 00001 00110 01000 10000 11111',
'3':'11110 00001 00110 00001 00001 00001 11110','4':'10010 10010 10010 11111 00010 00010 00010','5':'11111 10000 11110 00001 00001 00001 11110',
'6':'01110 10000 11110 10001 10001 10001 01110','7':'11111 00001 00010 00100 00100 00100 00100','8':'01110 10001 01110 10001 10001 10001 01110',
'9':'01110 10001 10001 01111 00001 00001 01110',':':'00000 00100 00000 00000 00000 00100 00000','.':'00000 00000 00000 00000 00000 00000 00100'}
def words(rows):                       # 8x8, 4bpp -> 8 u32
    return [sum(p << (4*i) for i, p in enumerate(r)) for r in rows]
out = []
font = []
for c in range(32, 96):
    g = [[0]*8 for _ in range(8)]
    if chr(c) in FONT:
        for y, r in enumerate(FONT[chr(c)].split()):
            for x, b in enumerate(r):
                if b == '1':
                    g[y][x+1] = 1
        for y in range(7, 0, -1):      # ombra
            for x in range(7, 0, -1):
                if g[y][x] == 0 and g[y-1][x-1] == 1: g[y][x] = 2
    font += words(g)
out.append(('font', 'unsigned int', font))
def spr(art, key):
    px = [[key[c] for c in l.ljust(16, '.')] for l in art.strip('\n').split('\n')]
    assert len(px) == 16 and all(len(r) == 16 for r in px), art
    w = []
    for ty in (0, 8):
        for tx in (0, 8):
            w += words([r[tx:tx+8] for r in px[ty:ty+8]])
    return w
K = {'.':0,'k':1,'o':2,'w':3,'p':4,'y':5,'g':6,'b':7,'r':8,'d':9}
CAT = '''
..kk........kk..
.kook......kook.
.kopok....kopok.
.koookkkkkkoook.
.koooooooooooook
.koooooooooooook
.kookkoooookkook
.kookwoooookwook
.koooooppooooooo
.koowwwkkkwwwook
..kowwwwwwwwwok.
..kkoowwwwwookk.
.kookkkkkkkkook.
.koooowwwwooook.
.kwwkkkkkkkkwwk.
..kk........kk..'''
CAT = '\n'.join(l[:16] for l in CAT.strip('\n').split('\n'))
FLY1 = '''
................
................
................
...ww......ww...
..wbbw....wbbw..
..wbbbw..wbbbw..
...wbbwkkwbbw...
....wwkkkkww....
......kyyk......
.....yyyyyy.....
.....ywwyyy.....
.....yyyyyy.....
......yyyy......
.......yy.......
................
................'''
FLY2 = '''
................
................
................
................
................
................
.......kk.......
..wwwwkkkkwwww..
.wbbbwkyykwbbbw.
..wwwyyyyyywww..
.....ywwyyy.....
.....yyyyyy.....
......yyyy......
.......yy.......
................
................'''
BAT1 = '''
................
................
.k............k.
.kk....kk....kk.
.kdk..kddk..kdk.
.kddkkddddkkddk.
.kddddrddrddddk.
.kdddddddddddddk
..kddddwwddddk..
..kdkkddddkkdk..
...k..kddk..k...
.......kk.......
................
................
................
................'''
BAT1 = '\n'.join(l[:16] for l in BAT1.strip('\n').split('\n'))
BAT2 = '''
................
................
................
................
......k..k......
.....kdkkdk.....
.kkkkkddddkkkkk.
kddddkrddrkddddk
kdddddddddddddddk
kddkddkwwkddkddk
kdk.kkkddkkk.kdk
kk....kddk....kk
.......kk.......
................
................
................'''
BAT2 = '\n'.join(l[:16] for l in BAT2.strip('\n').split('\n'))
sp = []
for a in (CAT, FLY1, FLY2, BAT1, BAT2): sp += spr(a, K)
out.append(('sprites', 'unsigned int', sp))
def rgb(h):
    r, g, b = (int(h[i:i+2], 16) for i in (0, 2, 4))
    return (r >> 3) | (g >> 3) << 5 | (b >> 3) << 10
out.append(('pal_obj', 'unsigned short', [rgb(x) for x in
  '000000 1a1030 ff9838 ffffff ff7088 fff060 60d070 a8d8ff ff3050 7850b8'.split()]))
# sfondo 240x160: cielo, luna, colline, erba. 4bpp, 600 tile.
W, H = 240, 160
P = [[0]*W for _ in range(H)]
B = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]]
for y in range(H):
    for x in range(W):
        t = y/112*4
        P[y][x] = 1 + min(4, int(t + B[y & 3][x & 3]/16))
for _ in range(70):
    P[random.randrange(80)][random.randrange(W)] = 6
for y in range(H):
    for x in range(W):
        d = math.hypot(x-186, y-38)
        if d < 20: P[y][x] = 7 if math.hypot(x-180, y-34) < 18 else 8
for y in range(H):
    for x in range(W):
        if y > 100 + 12*math.sin(x/31) + 5*math.sin(x/11): P[y][x] = 9
        if y > 119 + 9*math.sin(x/43+2) + 3*math.sin(x/9): P[y][x] = 10
        if y > 139 + 3*math.sin(x/25+1) - (x*7 % 5)*.8: P[y][x] = 11
        if y > 146 + 2*math.sin(x/19) - (x*3 % 4): P[y][x] = 12
bg = []
for ty in range(20):
    for tx in range(30):
        bg += words([P[ty*8+j][tx*8:tx*8+8] for j in range(8)])
out.append(('bg', 'unsigned int', bg))
out.append(('pal_bg', 'unsigned short', [rgb(x) for x in
  '000000 141040 28206a 4c3490 8c4ca0 d870a0 fff0c8 fff4d0 e8c890 4a3078 2c2460 184850 0c2c38'.split()]))
with open('gfx.h', 'w') as f:
    for n, t, d in out:
        f.write(f'static const {t} {n}[{len(d)}] = {{{",".join(map(hex, d))}}};\n')
