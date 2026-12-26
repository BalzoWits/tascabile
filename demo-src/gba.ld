MEMORY { rom : ORIGIN = 0x08000000, LENGTH = 32M  ram : ORIGIN = 0x03000000, LENGTH = 30K }
ENTRY(_start)
SECTIONS {
 .text : { KEEP(*(.init)) *(.text*) *(.rodata*) . = ALIGN(4); } > rom
 __data_lma__ = LOADADDR(.data);
 .data : { __data_start__ = .; *(.data*) . = ALIGN(4); __data_end__ = .; } > ram AT > rom
 .bss (NOLOAD) : { __bss_start__ = .; *(.bss*) *(COMMON) . = ALIGN(4); __bss_end__ = .; } > ram
}
