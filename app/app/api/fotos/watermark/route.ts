import { NextRequest, NextResponse } from "next/server";
import { verifyGalleryWatermarkToken } from "../../../../lib/gallery-watermark-token";
import { protectedPhotoUrl } from "../../../../lib/gallery-watermark-config";
export const dynamic="force-dynamic";
// Legacy links must pass the current gallery authorization and configuration.
export async function GET(req:NextRequest){
 try{
  const token=verifyGalleryWatermarkToken(req.nextUrl.searchParams.get("token"));
  if(!token)return NextResponse.json({error:"Prévia inválida."},{status:401});
  return NextResponse.redirect(new URL(protectedPhotoUrl(token.g,token.f),req.url),{status:307,headers:{"Cache-Control":"private, no-store"}});
 }catch{return NextResponse.json({error:"Prévia indisponível."},{status:503});}
}
