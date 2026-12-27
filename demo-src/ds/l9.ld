SECTIONS{ . = 0x02000000; .text : { *(.init) *(.text*) *(.rodata*) *(.data*) *(.bss*) } }
