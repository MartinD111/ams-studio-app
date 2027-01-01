import zlib from 'node:zlib';

// Minimal zero-dependency ZIP writer/reader (uses Node 24 zlib.crc32).
export function createZip(entries){
 const localParts=[],centralParts=[];
 let offset=0;
 for(const entry of entries){
  const nameBuf=Buffer.from(entry.name.replaceAll('\\','/'),'utf8');
  const raw=Buffer.isBuffer(entry.data)?entry.data:Buffer.from(entry.data);
  const crc=zlib.crc32(raw)>>>0;
  const compress=/\.(json|txt|md)$/i.test(entry.name)&&raw.length>256;
  const payload=compress?zlib.deflateRawSync(raw):raw;
  const method=compress?8:0;

  const lfh=Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50,0);
  lfh.writeUInt16LE(20,4);
  lfh.writeUInt16LE(0x0800,6); // UTF-8
  lfh.writeUInt16LE(method,8);
  lfh.writeUInt16LE(0,10);lfh.writeUInt16LE(0,12);
  lfh.writeUInt32LE(crc,14);
  lfh.writeUInt32LE(payload.length,18);
  lfh.writeUInt32LE(raw.length,22);
  lfh.writeUInt16LE(nameBuf.length,26);
  lfh.writeUInt16LE(0,28);
  localParts.push(lfh,nameBuf,payload);

  const cdh=Buffer.alloc(46);
  cdh.writeUInt32LE(0x02014b50,0);
  cdh.writeUInt16LE(20,4);cdh.writeUInt16LE(20,6);
  cdh.writeUInt16LE(0x0800,8);
  cdh.writeUInt16LE(method,10);
  cdh.writeUInt16LE(0,12);cdh.writeUInt16LE(0,14);
  cdh.writeUInt32LE(crc,16);
  cdh.writeUInt32LE(payload.length,20);
  cdh.writeUInt32LE(raw.length,24);
  cdh.writeUInt16LE(nameBuf.length,28);
  cdh.writeUInt16LE(0,30);cdh.writeUInt16LE(0,32);cdh.writeUInt16LE(0,34);
  cdh.writeUInt16LE(0,36);cdh.writeUInt32LE(0,38);
  cdh.writeUInt32LE(offset,42);
  centralParts.push(cdh,nameBuf);

  offset+=lfh.length+nameBuf.length+payload.length;
 }
 const centralSize=centralParts.reduce((a,b)=>a+b.length,0);
 const eocd=Buffer.alloc(22);
 eocd.writeUInt32LE(0x06054b50,0);
 eocd.writeUInt16LE(0,4);eocd.writeUInt16LE(0,6);
 eocd.writeUInt16LE(entries.length,8);eocd.writeUInt16LE(entries.length,10);
 eocd.writeUInt32LE(centralSize,12);
 eocd.writeUInt32LE(offset,16);
 eocd.writeUInt16LE(0,20);
 return Buffer.concat([...localParts,...centralParts,eocd]);
}

export function readZip(buf){
 let eocd=-1;
 for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--){
  if(buf.readUInt32LE(i)===0x06054b50){eocd=i;break}
 }
 if(eocd<0)throw Error('Datoteka ni veljaven paket .ams / ZIP.');
 const count=buf.readUInt16LE(eocd+10);
 let pos=buf.readUInt32LE(eocd+16);
 const entries=[];
 for(let i=0;i<count;i++){
  if(pos+46>buf.length||buf.readUInt32LE(pos)!==0x02014b50)throw Error('Poškodovan kazalnik paketa ZIP.');
  const method=buf.readUInt16LE(pos+10);
  const crc=buf.readUInt32LE(pos+16);
  const compSize=buf.readUInt32LE(pos+20);
  const nameLen=buf.readUInt16LE(pos+28);
  const extraLen=buf.readUInt16LE(pos+30);
  const commentLen=buf.readUInt16LE(pos+32);
  const localOff=buf.readUInt32LE(pos+42);
  const name=buf.subarray(pos+46,pos+46+nameLen).toString('utf8');
  pos+=46+nameLen+extraLen+commentLen;
  if(name.endsWith('/')||name.includes('..')||name.startsWith('/')||/^[a-z]:/i.test(name))continue;
  if(localOff+30>buf.length||buf.readUInt32LE(localOff)!==0x04034b50)throw Error('Poškodovan zapis v paketu: '+name);
  const lNameLen=buf.readUInt16LE(localOff+26);
  const lExtraLen=buf.readUInt16LE(localOff+28);
  const start=localOff+30+lNameLen+lExtraLen;
  const comp=buf.subarray(start,start+compSize);
  const data=method===0?Buffer.from(comp):method===8?zlib.inflateRawSync(comp):null;
  if(!data)throw Error('Nepodprto stiskanje v paketu ZIP.');
  if((zlib.crc32(data)>>>0)!==crc)throw Error('Napaka kontrolne vsote (CRC): '+name);
  entries.push({name,data});
 }
 return entries;
}
