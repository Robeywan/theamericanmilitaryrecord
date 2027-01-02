// Workers Static Assets serves full files. Browser video players also need
// byte ranges to seek. Only this public recording is routed here first.
export const recording='/assets/plugin/codex-review.webm';
export function interval(header,size) {
  if (!header) return null;
  const pair=/^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  // Ignore unsupported ranges and serve the complete representation.
  if (!pair || (!pair[1]&&!pair[2])) return null;
  const start=pair[1] ? Number(pair[1]) : Math.max(0,size-Number(pair[2]));
  const end=pair[1] && pair[2] ? Math.min(size-1,Number(pair[2])) : size-1;
  if (!Number.isSafeInteger(start) || start>=size || start>end) return false;
  return [start,end];
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if (url.pathname!==recording || !['GET','HEAD'].includes(request.method)) return env.ASSETS.fetch(request);
    const headers=new Headers(request.headers);
    const range=headers.get('Range'), condition=headers.get('If-Range');
    headers.delete('Range');
    headers.delete('If-Range');
    headers.set('Accept-Encoding','identity');
    const asset=await env.ASSETS.fetch(new Request(request.url,{method:request.method,headers}));
    if (asset.status!==200) return asset;
    const out=new Headers(asset.headers);
    out.set('Accept-Ranges','bytes');
    if (request.method==='HEAD' || !range ||
        (condition && condition!==out.get('ETag') && condition!==out.get('Last-Modified'))) {
      return new Response(asset.body,{headers:out});
    }
    const data=await asset.arrayBuffer();
    const size=data.byteLength;
    const slice=interval(range,size);
    if (slice===null) return new Response(data,{headers:out});
    out.delete('Content-Length');
    if (!slice) {
      out.set('Content-Range','bytes */'+size);
      return new Response(null,{status:416,headers:out});
    }
    const [start,end]=slice;
    out.set('Content-Range','bytes '+start+'-'+end+'/'+size);
    out.set('Content-Length',String(end-start+1));
    return new Response(data.slice(start,end+1),{status:206,headers:out});
  }
};
