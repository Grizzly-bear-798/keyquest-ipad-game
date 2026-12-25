import { deflateSync, crc32 } from 'node:zlib';
import { Buffer } from 'node:buffer';

const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
const chunk=(id,data)=>{
  const payload=Buffer.concat([Buffer.from(id),data]);
  return Buffer.concat([u32(data.length),payload,u32(crc32(payload))]);
};

function png(size,pixel) {
  const bytes = Buffer.alloc(size*(size*4+1));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const color=pixel(x,y);
    if(color!==undefined)bytes.writeUInt32BE((color*256+255)>>>0,y*(size*4+1)+1+x*4);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(size),u32(size),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(bytes)),chunk('IEND',Buffer.alloc(0))]);
}

export const heart=png(12,(x,y)=>{
  const sprite=[
    '............', '.###...###..', '#hhh#.#rrr#.', '#hrrr#rrrr#.',
    '#rrrrrrrrr#.','#rrrrrrrrd#.','.#rrrrrrd#..','..#rrrrd#...',
    '...#rrd#....','....#d#.....','.....#......','............'
  ];
  return ({'#':0x932f42,h:0xffaf90,r:0xff4956,d:0xdb2747})[sprite[y][x]];
});

const ship=[
  '..........NN..........',
  '.........NWWN.........',
  '.........NWWN.........',
  '........NWWWWN........',
  '........NWCCWN........',
  '.......NWBCCBWN.......',
  '......NWWBCCBWWN......',
  '.....NYWWNBBNWWYN.....',
  '....NTYWWWNNWWWYTN....',
  '..NNTTYWWWWWWWWYTTNN..',
  '.NTTTTYWWWTTWWWYTTTTN.',
  'NTTTWWWWWNTTNWWWWWTTTN',
  'NWWWWNNNWNTTNWNNNWWWWN',
  'NNNNN...NGTTGN...NNNNN',
  '.......NYNTTNYN.......',
  '......NWWNTTNWWN......',
  '.....NTTWNNNNWTTN.....',
  '.....NNNNNYYNNNNN.....',
  '.........NYYN.........',
  '..........YY..........'
];
const colors={N:0x123453,W:0xfffef3,T:0x0bbba5,B:0x2269a0,C:0x56e3ff,Y:0xffcc47,G:0x4597ae};
export function badge(size,transparent=false) {
  return png(size,(x,y)=>{
    const p=Math.floor(x/size*(transparent?22:32))-(transparent?0:5);
    const q=Math.floor(y/size*(transparent?22:32))-(transparent?1:6);
    const color=colors[ship[q]?.[p]];
    if(color!==undefined||transparent)return color;
    if((p-15)**2+(q-3)**2<17)return 0xffe471;
    if(q===16&&p<2||q===11&&p>15||q===5&&p<4)return 0xc1faff;
    return q>13?0x0aaeb6:q>4?0x77ddff:0x52c8fc;
  });
}
