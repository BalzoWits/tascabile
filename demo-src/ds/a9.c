typedef unsigned short u16; typedef unsigned int u32;
#define R16(a) (*(volatile u16*)(a))
#define R32(a) (*(volatile u32*)(a))
#define T ((volatile u16*)0x027FF000)
#define CNT R16(0x040001A0)
static int spi(int v,int last){CNT=last?0xA000:0xA040;R16(0x040001A2)=v;while(CNT&0x80);return R16(0x040001A2)&255;}
static int count(void){R16(0x04000204)&=~0x800;spi(3,0);spi(0,0);spi(0,0);int n=(spi(0,1)+1)&255;spi(6,1);spi(2,0);spi(0,0);spi(0,0);spi(n,1);spi(4,1);CNT=0;return n;}
void main9(void){
 count();
 R16(0x04000304)=0x8203; *(volatile unsigned char*)0x04000240=0x80; *(volatile unsigned char*)0x04000242=0x84;
 R32(0x04000000)=0x20000; R32(0x04001000)=0x10805; R16(0x0400100E)=0x4084;
 R16(0x04001030)=0x100;R16(0x04001032)=0;R16(0x04001034)=0;R16(0x04001036)=0x100;R32(0x04001038)=0;R32(0x0400103C)=0;
 volatile u16*A=(void*)0x06800000,*B=(void*)0x06200000;
 for(int y=0;y<192;y++)for(int x=0;x<256;x++)B[y*256+x]=0x8000|((x&31)&&(y&31)?0x2843:0x5EF7);
 int f=0;for(;;){while(R16(0x04000006)>=192);while(R16(0x04000006)<192);f++;
  int k=~R16(0x04000130)&0x3FF; for(int y=0;y<192;y++){int c=((y+f)>>2)&31;for(int x=0;x<256;x++)A[y*256+x]=(T[3]&1)?0x83E0:(T[3]&2)?0xFFFF:k?(c<<5|31):(c<<10|(x>>3));}
  if(T[0]){int tx=T[1],ty=T[2];for(int y=-4;y<5;y++)for(int x=-4;x<5;x++){int a=tx+x,b=ty+y;if(a>=0&&a<256&&b>=0&&b<192)B[b*256+a]=0x83FF;}}
 }}
