import { expect, test } from "@playwright/test";
import { DEFAULT_SOCIAL_CROP, readSocialCrop, socialCropRect, validateSocialCrop } from "../../lib/project-social-crop";
test("crop de retrato pode enquadrar a parte superior, centro ou inferior",()=>{
  const upper=socialCropRect(1000,1500,{...DEFAULT_SOCIAL_CROP,y:0});
  const middle=socialCropRect(1000,1500,DEFAULT_SOCIAL_CROP);
  const lower=socialCropRect(1000,1500,{...DEFAULT_SOCIAL_CROP,y:100});
  expect(upper).toEqual({width:1000,height:525,left:0,top:0});
  expect(middle.top).toBe(488);
  expect(lower.top).toBe(975);
});
test("zoom e posição mantêm o retângulo dentro da imagem",()=>{
  for(const [w,h] of [[1600,900],[800,1200],[1200,630]]) for(const zoom of [1,2,3]) for(const x of [0,50,100]) for(const y of [0,50,100]){
    const r=socialCropRect(w,h,{foto:null,zoom,x,y});
    expect(r.left+r.width).toBeLessThanOrEqual(w);
    expect(r.top+r.height).toBeLessThanOrEqual(h);
    expect(r.left).toBeGreaterThanOrEqual(0);
    expect(r.top).toBeGreaterThanOrEqual(0);
  }
});
test("configurações antigas mantêm a capa centralizada e parâmetros inválidos são rejeitados",()=>{
  expect(readSocialCrop({ativo:true})).toEqual(DEFAULT_SOCIAL_CROP);
  expect(validateSocialCrop({...DEFAULT_SOCIAL_CROP,zoom:0})).toBeNull();
  expect(validateSocialCrop({...DEFAULT_SOCIAL_CROP,x:101})).toBeNull();
  expect(validateSocialCrop({...DEFAULT_SOCIAL_CROP,foto:{pastaId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",arquivo:"../foto.jpg"}})).toBeNull();
  expect(readSocialCrop({socialPreview:{...DEFAULT_SOCIAL_CROP,y:15}}).y).toBe(15);
});
