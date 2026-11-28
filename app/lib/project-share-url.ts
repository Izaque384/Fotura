/** Share parameters do not grant access. Preserve existing query and fragment. */
export function versionProjectShareUrl(url: string, version?: string | null): string {
  if (!url || !version || !/^[a-f0-9]{16}$/.test(version)) return url;
  const hashIndex=url.indexOf("#");
  const fragment=hashIndex<0?"":url.slice(hashIndex);
  const path=hashIndex<0?url:url.slice(0,hashIndex);
  const queryIndex=path.indexOf("?");
  const base=queryIndex<0?path:path.slice(0,queryIndex);
  const params=new URLSearchParams(queryIndex<0?"":path.slice(queryIndex+1));
  params.set("preview",version);
  return base+"?"+params.toString()+fragment;
}
