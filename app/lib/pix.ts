export function pixKey(input:string) {
  const key=input.trim().toLowerCase();
  if (/^[\x21-\x7e]{1,77}$/.test(key) && /^[^@]+@[^@]+\.[^@]+$/.test(key)) return key;
  if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(key)) return key;
  const digits=key.replace(/[.()\s/-]/g,"");
  if (/^\+[1-9]\d{7,14}$/.test(digits)) return digits;
  if (!/^(?:\d{11}|\d{14})$/.test(digits)||/^(\d)\1+$/.test(digits)) return "";
  for(let i=digits.length-2;i<digits.length;i++){
    const sum=digits.slice(0,i).split("").reduce((n,d,j)=>n+Number(d)*(digits.length===11?i+1-j:2+(i-1-j)%8),0);
    if(Number(digits[i])!==(sum%11<2?0:11-sum%11))return "";
  }
  return digits;
}

function field(tag:string,value:string) {
  if(value.length>99)throw Error("Campo PIX inválido");
  return tag+String(value.length).padStart(2,"0")+value;
}

export function pixPayload(key:string,cents:number,name:string,id:string) {
  const recipient=name.normalize("NFD").replace(/[^a-zA-Z0-9 ]/g,"").trim().toUpperCase().slice(0,25);
  if(!pixKey(key)||!recipient||!Number.isSafeInteger(cents)||cents<100||cents>2147483647)throw Error("Dados PIX inválidos");
  const txid=id.replaceAll("-","").slice(0,25);
  const text="000201"+field("26",field("00","br.gov.bcb.pix")+field("01",pixKey(key)))+
    "520400005303986"+field("54",(cents/100).toFixed(2))+"5802BR"+field("59",recipient)+
    field("60","BRASIL")+field("62",field("05",txid))+"6304";
  let crc=0xffff;
  for(const char of text){
    crc^=char.charCodeAt(0)<<8;
    for(let j=0;j<8;j++)crc=((crc<<1)^(crc&0x8000?0x1021:0))&0xffff;
  }
  return text+crc.toString(16).toUpperCase().padStart(4,"0");
}
