/* Lucciole: un piccolo gioco per GBA. Acchiappa le lucciole, evita i pipistrelli.
   Codice e grafica originali, pubblico dominio (CC0). */
#include "gfx.h"
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32;
#define R16(a) (*(volatile u16 *)(a))
#define IO(o) R16(0x04000000 + (o))
#define VRAM ((volatile u16 *)0x06000000)
#define OAM ((volatile u16 *)0x07000000)
#define SRAM ((volatile u8 *)0x0E000000)
__attribute__((used)) static const char save_id[] __attribute__((aligned(4))) = "SRAM_V113";

#define NF 5
#define NB 4
typedef struct { int x, y, vx, vy, on; } Obj;
static Obj fly[NF], bat[NB];
static int px, py, score, best, lives, hurt, frame, play, left;
static u32 seed = 1;

static int rnd(int n) { seed = seed * 1103515245 + 12345; return (seed >> 16) % n; }
static void copy(volatile u16 *d, const void *s, int bytes) { const u16 *p = s; for (bytes /= 2; bytes--;) *d++ = *p++; }
static void vsync(void) { while (IO(6) >= 160); while (IO(6) < 160); }
static void text(int x, int y, const char *s) { volatile u16 *m = VRAM + 0x7000 + y * 32 + x; while (*s) *m++ = (*s++ - 32 + 256) | 0x1000; }
static void num(int x, int y, int v) { char b[5]; b[4] = 0; for (int i = 3; i >= 0; i--) { b[i] = '0' + v % 10; v /= 10; } text(x, y, b); }
static void clear(void) { for (int i = 0; i < 1024; i++) VRAM[0x7000 + i] = 0x1100; }
static void beep(int freq, int decay) { IO(0x60) = 0x16; IO(0x62) = 0xF080 | decay << 8; IO(0x64) = 0x8000 | freq; }
static void buzz(void) { IO(0x78) = 0xF300; IO(0x7C) = 0x8063; }

static void sprite(int i, int on, int x, int y, int tile, int flip) {
  OAM[i * 4] = on ? (y & 255) : 0x200;
  OAM[i * 4 + 1] = (x & 511) | 0x4000 | (flip ? 0x1000 : 0);
  OAM[i * 4 + 2] = tile;
}
static void spawn(Obj *o, int danger) {
  int side = rnd(2), speed = danger ? 200 + score * 4 : 90;
  if (speed > 520) speed = 520;
  o->x = (side ? 240 : -16) << 8; o->y = (12 + rnd(118)) << 8;
  o->vx = (speed + rnd(120)) * (side ? -1 : 1); o->vy = rnd(200) - 100; o->on = 1;
}
static void hud(void) { text(0, 0, "PUNTI"); num(6, 0, score); text(11, 0, "RECORD"); num(18, 0, best); char l[2] = { '0' + lives, 0 }; text(24, 0, "VITE"); text(28, 0, l); }
static void record(void) { if (score > best) { best = score; SRAM[2] = best; SRAM[3] = best >> 8; SRAM[0] = 'L'; SRAM[1] = 'U'; } }
static void title(int over) {
  clear();
  if (over) { text(10, 6, "FINE GIOCO"); text(9, 8, "PUNTI"); num(16, 8, score); }
  else { text(11, 6, "LUCCIOLE"); text(4, 8, "ACCHIAPPA LE LUCCIOLE"); text(5, 10, "EVITA I PIPISTRELLI"); }
  text(9, 12, "RECORD"); num(16, 12, best);
  text(8, 15, "PREMI START"); play = 0;
}
static void start(void) {
  clear(); score = 0; lives = 3; hurt = 60; px = 112 << 8; py = 110 << 8; play = 1;
  for (int i = 0; i < NF; i++) spawn(&fly[i], 0);
  for (int i = 0; i < NB; i++) bat[i].on = 0;
  hud(); beep(1700, 3);
}
static void move(Obj *o, int danger) {
  if (danger) { o->vy += (py > o->y) ? 5 : -5; if (o->vy > 260) o->vy = 260; if (o->vy < -260) o->vy = -260; } /* i pipistrelli ti puntano */
  o->x += o->vx; o->y += o->vy + ((frame & 32) ? 80 : -80);
  if (o->y < 8 << 8 || o->y > 136 << 8) o->vy = -o->vy;
  if (o->x < -20 << 8 || o->x > 244 << 8) { o->on = 0; if (!danger) spawn(o, 0); }
}
static int hit(Obj *o, int r) { int dx = (o->x - px) >> 8, dy = (o->y - py) >> 8; return dx * dx + dy * dy < r * r; }

int main(void) {
  IO(0x204) = 0x4317;
  IO(0) = 0x80;
  copy((void *)0x05000000, pal_bg, sizeof pal_bg);
  R16(0x05000022) = 0x7FFF; R16(0x05000024) = 0x1405;
  copy((void *)0x05000200, pal_obj, sizeof pal_obj);
  copy(VRAM, bg, sizeof bg);
  copy(VRAM + 0x5000, font, sizeof font);          /* tile 256+ del charblock 2 */
  copy((void *)0x06010000, sprites, sizeof sprites);
  for (int i = 0; i < 1024; i++) VRAM[0x6800 + i] = 0;
  for (int y = 0; y < 20; y++) for (int x = 0; x < 30; x++) VRAM[0x6800 + y * 32 + x] = y * 30 + x;
  for (int i = 0; i < 128; i++) sprite(i, 0, 0, 0, 0, 0);
  IO(0x12) = 508;                                 /* testo 4 px piu in basso */
  IO(8) = 0x0000 | 2 << 2 | 28 << 8;               /* BG0 testo */
  IO(0xA) = 0x0001 | 0 << 2 | 26 << 8;             /* BG1 paesaggio */
  IO(0x84) = 0x80; IO(0x80) = 0xFF77; IO(0x82) = 2;
  if (SRAM[0] == 'L' && SRAM[1] == 'U') best = SRAM[2] | SRAM[3] << 8;
  title(0);
  IO(0) = 0x1340;
  u16 old = 0;
  for (;;) {
    vsync(); frame++;
    u16 k = ~IO(0x130) & 0x3FF, hitk = k & ~old; old = k; seed += k;
    if (!play) {
      if (hitk & 9) { seed += frame; start(); }
      sprite(0, 1, 112, 128, 0, left);
      for (int i = 0; i < NF + NB; i++) sprite(i + 1, 0, 0, 0, 0, 0);
      continue;
    }
    int v = (k & 1) ? 700 : 400;                   /* A: corsa */
    if (k & 0x10) { px += v; left = 0; } if (k & 0x20) { px -= v; left = 1; }
    if (k & 0x40) py -= v; if (k & 0x80) py += v;
    if (px < 0) px = 0; if (px > 224 << 8) px = 224 << 8;
    if (py < 8 << 8) py = 8 << 8; if (py > 142 << 8) py = 142 << 8;
    for (int i = 0; i < NF; i++) {
      move(&fly[i], 0);
      if (hit(&fly[i], 13)) { score++; record(); beep(1750 + (score % 8) * 24, 2); spawn(&fly[i], 0); hud(); }
      sprite(i + 1, 1, fly[i].x >> 8, fly[i].y >> 8, (frame & 8) ? 4 : 8, fly[i].vx < 0);
    }
    int nb = 1 + score / 8; if (nb > NB) nb = NB;
    for (int i = 0; i < NB; i++) {
      if (!bat[i].on && i < nb && rnd(60) == 0) spawn(&bat[i], 1);
      if (bat[i].on) move(&bat[i], 1);
      if (bat[i].on && !hurt && hit(&bat[i], 11)) { lives--; hurt = 90; buzz(); hud(); }
      sprite(i + 1 + NF, bat[i].on, bat[i].x >> 8, bat[i].y >> 8, (frame & 8) ? 12 : 16, 0);
    }
    if (hurt) hurt--;
    sprite(0, !(hurt & 4), px >> 8, py >> 8, 0, left);
    if (lives <= 0) {
      title(1);
    }
  }
}
