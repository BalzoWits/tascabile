typedef unsigned short u16; typedef unsigned int u32;
#define R16(a) (*(volatile u16*)(a))
#define R32(a) (*(volatile u32*)(a))
#define T ((volatile u16*)0x027FF000)
void main9(void){
 R16(0x04000304)=0x8203; *(volatile unsigned char*)0x04000240=0x80; *(volatile unsigned char*)0x04000242=0x84;
 R32(0x04000000)=0x20000; R32(0x04001000)=0x10805; R16(0x0400100E)=0x4084;
 R16(0x04001030)=0x100;R16(0x04001032)=0;R16(0x04001034)=0;R16(0x04001036)=0x100;R32(0x04001038)=0;R32(0x0400103C)=0;
 volatile u16*A=(void*)0x06800000,*B=(void*)0x06200000;
 for(int y=0;y<192;y++)for(int x=0;x<256;x++)B[y*256+x]=0x8000|((x&31)&&(y&31)?0x2843:0x5EF7);
 int f=0;for(;;){while(R16(0x04000006)>=192);while(R16(0x04000006)<192);f++;
  int k=~R16(0x04000130)&0x3FF; for(int y=0;y<192;y++){int c=((y+f)>>2)&31;for(int x=0;x<256;x++)A[y*256+x]=k?(c<<5|31):(c<<10|(x>>3));}
  if(T[0]){int tx=T[1],ty=T[2];for(int y=-4;y<5;y++)for(int x=-4;x<5;x++){int a=tx+x,b=ty+y;if(a>=0&&a<256&&b>=0&&b<192)B[b*256+a]=0x83FF;}}
 }}
