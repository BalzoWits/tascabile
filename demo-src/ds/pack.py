import struct,sys
a9=open('9.bin','rb').read();a7=open('7.bin','rb').read();al=lambda b:b+b'\0'*(-len(b)%512)
h=bytearray(0x4000);h[0:12]=b'PROVADS\0\0\0\0\0';h[12:16]=b'ZZPI';h[16:18]=b'00'
o9=0x8000;o7=o9+len(al(a9));end=o7+len(al(a7))
struct.pack_into('<8I',h,0x20,o9,0x02000000,0x02000000,len(al(a9)),o7,0x02380000,0x02380000,len(al(a7)))
struct.pack_into('<4I',h,0x40,end,16,end+512,0);struct.pack_into('<II',h,0x60,0x00586000,0x001808F8);struct.pack_into('<II',h,0x80,end+1024,0x4000)
def crc(d):
    c=0xffff
    for b in d:
        c^=b
        for _ in range(8): c=(c>>1)^(0xA001 if c&1 else 0)
    return c
struct.pack_into('<H',h,0x15C,crc(h[0xC0:0x15C]));struct.pack_into('<H',h,0x15E,crc(h[:0x15E]))
r=bytes(h)+b'\0'*0x4000+al(a9)+al(a7)+struct.pack('<IHH',8,0,1)+b'\0'*1016
open('prova.nds','wb').write(r+b'\xff'*(131072-len(r)))
