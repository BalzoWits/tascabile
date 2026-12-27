typedef unsigned short u16;
#define R16(a) (*(volatile u16*)(a))
#define T ((volatile u16*)0x027FF000)
static int sp(int d){R16(0x040001C2)=d;while(R16(0x040001C0)&0x80);return R16(0x040001C2)&255;}
static int rd(int c){while(R16(0x040001C0)&0x80);R16(0x040001C0)=0x8A01;sp(c);int h=sp(0);R16(0x040001C0)=0x8201;int l=sp(0);return((h&127)<<5)|(l>>3);}
void main7(void){T[0]=0;T[3]=0;for(;;){T[3]=~R16(0x04000136)&3;if(!(R16(0x04000136)&0x40)){int x=rd(0xD1)>>4,y=rd(0x91)>>4;T[1]=x;T[2]=y;T[0]=1;}else T[0]=0;for(volatile int i=0;i<3000;i++);}}
