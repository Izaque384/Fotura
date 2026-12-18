import { readBoundedRequestText, RequestBodyTooLargeError } from "./limited-request-body";

// Transport budget and expanded budget are separate to bound decompression.
export async function selectionBody<T>(req: Request):Promise<T>{
  const compressed=req.headers.get("content-type")?.split(";")[0]==="application/gzip";
  let body=req.body;
  if(compressed && body){
    let bytes=0;
    body=body.pipeThrough(new TransformStream<Uint8Array,Uint8Array<ArrayBuffer>>({
      transform(chunk,controller){
        bytes+=chunk.byteLength;
        if(bytes>4*1024*1024)throw new RequestBodyTooLargeError();
        controller.enqueue(new Uint8Array(chunk));
      }
    })).pipeThrough(new DecompressionStream("gzip"));
  }
  const text=await readBoundedRequestText(compressed?{headers:new Headers(),body}:req,
    (compressed?16:4)*1024*1024);
  const value=JSON.parse(text);
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("JSON inválido");
  return value;
}
export { RequestBodyTooLargeError };
