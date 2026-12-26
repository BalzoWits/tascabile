.section .init,"ax"
.arm
.global _start
_start: b go
.space 156
.ascii "LUCCIOLE\0\0\0\0"
.ascii "ZZLC00"
.byte 0x96,0,0
.space 7
.byte 0,0      @ versione, checksum (scritto da build.sh)
.space 2
.space 32
go: ldr sp,=0x03007F00
 ldr r0,=__bss_start__
 ldr r1,=__bss_end__
 mov r2,#0
1: cmp r0,r1
 strlo r2,[r0],#4
 blo 1b
 ldr r0,=__data_start__
 ldr r1,=__data_end__
 ldr r3,=__data_lma__
2: cmp r0,r1
 ldrlo r2,[r3],#4
 strlo r2,[r0],#4
 blo 2b
 ldr r0,=main
 bx r0
