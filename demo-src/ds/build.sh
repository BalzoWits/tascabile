#!/bin/sh
# ROM di prova per Nintendo DS: due schermi, tocco, X/Y e un contatore nel salvataggio. Serve arm-none-eabi-gcc.
set -e; cd "$(dirname "$0")"
b() { printf '.section .init,"ax"\n.arm\n.global _start\n_start: ldr sp,=%s\n ldr r0,=main%s\n bx r0\n' $2 $1 > s$1.s
 arm-none-eabi-gcc -mthumb -mthumb-interwork -mcpu=$3 -O2 -nostartfiles -ffreestanding -T l$1.ld s$1.s a$1.c -lgcc -o $1.elf; arm-none-eabi-objcopy -O binary $1.elf $1.bin; }
b 9 0x023F0000 arm946e-s; b 7 0x0380F000 arm7tdmi; python3 pack.py; rm -f s?.s ?.elf ?.bin
