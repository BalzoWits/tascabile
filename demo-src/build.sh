#!/bin/sh
# Serve gcc-arm-none-eabi. Produce ../demo/lucciole.gba
set -e
cd "$(dirname "$0")"
python3 gen.py
arm-none-eabi-gcc -mthumb -mthumb-interwork -mcpu=arm7tdmi -O2 -nostartfiles -ffreestanding -T gba.ld crt0.s main.c -lgcc -o lucciole.elf
arm-none-eabi-objcopy -O binary lucciole.elf ../demo/lucciole.gba
python3 - <<'P'
p='../demo/lucciole.gba'; d=bytearray(open(p,'rb').read())
d[0xBD]=(-(0x19+sum(d[0xA0:0xBD])))&255; assert d[0xB2]==0x96
open(p,'wb').write(d); print(len(d),'byte')
P
rm lucciole.elf gfx.h
