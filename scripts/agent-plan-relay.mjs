// Local-only bridge for the static AI Pose website. No secret in source or logs.
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createElevenLabsHandler } from './elevenlabs-local.mjs';

const host = '127.0.0.1', port = 8787;
const origin = 'https://oss.an-hao.top';
const imageEndpoint = 'https://ark.cn-beijing.volces.com/api/plan/v3/images/generations';
const voiceEndpoint = 'https://openspeech.bytedance.com/api/v3/plan/tts/unidirectional';
let pending = 0;
const elevenLabs = createElevenLabsHandler(globalThis.fetch, [], { host: `${host}:${port}`, origin });
const server = http.createServer((req, res) => void elevenLabs(req, res, () => forwardArk(req, res)));
async function forwardArk(req, res) {
  const fail = (code, message) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify({error:{message}})); };
  if (req.headers.host !== `${host}:${port}` || req.headers.origin !== origin) return fail(403, '来源不匹配。');
  const isVoice = req.url === '/api/voice/tts';
  if (!isVoice && req.url !== '/api/v3/images/generations') return fail(404, '不支持此接口。');
  const limit = isVoice ? 65536 : 32 * 1024 * 1024;
  res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary','Origin');
  res.setHeader('Cache-Control','no-store');
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Private-Network':'true','Access-Control-Allow-Headers': isVoice ? 'X-Api-Key, Content-Type' : 'Authorization, Content-Type'}); return res.end();
  }
  if (req.method !== 'POST') return fail(405, '仅允许 POST。');
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return fail(415,'需要 JSON。');
  const voiceKey = req.headers['x-api-key'];
  if (isVoice ? (typeof voiceKey !== 'string' || !/^\S{1,256}$/u.test(voiceKey)) : !/^Bearer \S+$/.test(req.headers.authorization || '')) return fail(401,'缺少专属 API Key。');
  if (pending >= 3) return fail(429,'请等待当前任务结束。');
  if (Number(req.headers['content-length'] || 0) > limit) return fail(413,'参考图总量过大。');
  pending++;
  try {
    const chunks = []; let bytes = 0;
    for await (const chunk of req) { bytes += chunk.length; if (bytes > limit) return fail(413,'参考图总量过大。'); chunks.push(chunk); }
    const headers = isVoice ? {'Content-Type':'application/json','X-Api-Key':voiceKey,'X-Api-Resource-Id':'seed-tts-2.0','X-Api-Request-Id':randomUUID()} : {'Content-Type':'application/json',Authorization:req.headers.authorization};
    const upstream = await fetch(isVoice?voiceEndpoint:imageEndpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(isVoice?120_000:300_000),headers,body:Buffer.concat(chunks)});
    const responseHeaders = {'Content-Type':upstream.headers.get('content-type') || 'application/json'};
    const logId = isVoice && upstream.headers.get('x-tt-logid');
    if (logId && /^[\w-]{1,128}$/.test(logId)) {
      responseHeaders['X-Tt-Logid'] = logId;
      responseHeaders['Access-Control-Expose-Headers'] = 'X-Tt-Logid';
    }
    res.writeHead(upstream.status,responseHeaders);
    if (upstream.body) await pipeline(Readable.fromWeb(upstream.body),res); else res.end();
  } catch { if (!res.headersSent && !res.destroyed) fail(502,'未能取得完整响应；先检查套餐用量再重试。'); else res.destroy(); }
  finally { pending--; }
}
server.on('error', error => {console.error(error.code === 'EADDRINUSE' ? '8787 端口已占用；如果已有转发正在运行，不要重复启动。' : '本地转发启动失败。'); process.exitCode=1;});
server.listen(port,host,()=>console.log(`AI Pose 本机转发已运行：http://${host}:${port}，仅接受 ${origin}。按 Ctrl+C 停止。`));
