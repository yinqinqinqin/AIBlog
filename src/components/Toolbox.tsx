import { useState } from "react";
import { ArrowUpRight, AudioLines, Gauge, Orbit, Rotate3d, Layers3, Pipette, Sparkles } from "lucide-react";
import "./Toolbox.css";

const studio = "/ai-pose/index.html#/";
const formats = { RGBA8: 32, BC7: 8, BC1: 4 };

function GroupTitle({ index, title }: { index: string; title: string }) {
  return (
    <header className="tool-category__header">
      <div className="tool-category__title">
        <span aria-hidden="true">{index}</span>
        <h2>{title}</h2>
      </div>
    </header>
  );
}

function ColorTool() {
  const [hex, setHex] = useState("#B497CF");
  const valid = /^#?[0-9a-f]{6}$/i.test(hex);
  const color = valid ? "#" + hex.slice(-6) : "#000000";
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  return (
    <article className="tool-panel">
      <h3><Pipette />颜色转换</h3>
      <div className="tool-fields">
        <input type="color" aria-label="选择颜色" value={color} onChange={e => setHex(e.target.value.toUpperCase())} />
        <input aria-label="HEX 色值" value={hex} maxLength={7} aria-invalid={!valid} onChange={e => setHex(e.target.value)} />
      </div>
      <output>{valid ? "RGB (" + rgb.join(", ") + ")" : "请输入六位 HEX 色值"}</output>
    </article>
  );
}

function TextureTool() {
  const [side, setSide] = useState(2048);
  const [format, setFormat] = useState<keyof typeof formats>("BC7");
  return (
    <article className="tool-panel">
      <h3><Layers3 />贴图显存</h3>
      <div className="tool-fields">
        <select aria-label="贴图边长" value={side} onChange={e => setSide(+e.target.value)}>
          {[256, 512, 1024, 2048, 4096, 8192].map(n => <option key={n} value={n}>{n} × {n}</option>)}
        </select>
        <select aria-label="贴图格式" value={format} onChange={e => setFormat(e.target.value as keyof typeof formats)}>
          {Object.keys(formats).map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      <output>{side * side * formats[format] / 8388608} MiB <small>不含 Mipmaps</small></output>
    </article>
  );
}

function FrameTool() {
  const [fps, setFps] = useState("60");
  return (
    <article className="tool-panel">
      <h3><Gauge />帧时换算</h3>
      <label className="tool-fields">
        <input type="number" aria-label="帧率" step="any" min="0" value={fps} onChange={e => setFps(e.target.value)} />
        FPS
      </label>
      <output>{+fps > 0 ? (1000 / +fps).toFixed(2) + " ms / 帧" : "请输入大于零的帧率"}</output>
    </article>
  );
}

export default function Toolbox() {
  return (
    <section className="tool-catalog toolbox" aria-label="工具分类">
      <section className="tool-category">
        <GroupTitle index="01" title="AI 创作" />
        <div className="tool-panels">
          <article className="tool-panel tool-feature">
            <div className="tool-art tool-figure" aria-hidden="true">
              <svg viewBox="0 0 180 180" fill="none" stroke="currentColor">
                <circle cx="90" cy="90" r="72" opacity=".45" strokeDasharray="3 5" />
                <circle cx="90" cy="90" r="56" opacity=".34" />
                <path d="M26 55V26H55M125 26H154V55M154 125V154H125M55 154H26V125" strokeWidth="2" />
                <g strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="100" cy="44" r="10" />
                  <path d="M37 63L55 79L88 65L119 79L140 55M88 65L78 101L110 111L128 143M78 101L64 128L37 136" />
                </g>
                {[[37,63],[55,79],[88,65],[119,79],[140,55],[78,101],[110,111],[128,143],[64,128],[37,136]].map(([x,y]) =>
                  <circle key={x + "-" + y} cx={x} cy={y} r="4" fill="var(--bg-elevated)" strokeWidth="2" />)}
              </svg>
            </div>
            <h3><Sparkles />角色合成台</h3>
            <p>组合角色、姿势与服装，生成角色图。</p>
            <div className="tool-actions">
              <a className="tool-open" href={studio + "studio"}>进入合成台 <ArrowUpRight /></a>
              <a href={studio + "collection"}>提示词库</a>
              {import.meta.env.DEV && <a href="http://127.0.0.1:57155/studio">本机版</a>}
            </div>
          </article>
          <article className="tool-panel tool-feature">
            <div className="tool-art tool-figure" aria-hidden="true">
              <svg viewBox="0 0 180 180" fill="none" stroke="currentColor" strokeLinecap="round">
                <circle cx="90" cy="90" r="72" opacity=".4" strokeDasharray="3 6" />
                <circle cx="90" cy="90" r="54" opacity=".28" />
                {[16,32,55,82,57,30,16].map((h,i)=><path key={i} d={`M${42+i*16} ${90-h/2}v${h}`} strokeWidth="4" />)}
              </svg>
            </div>
            <h3><AudioLines />AI 配音</h3>
            <p>输入旁白、台词或解说文案，选择音色，生成可试听和下载的配音。</p>
            <div className="tool-actions">
              <a className="tool-open" href="/ai-voice/index.html">进入配音台 <ArrowUpRight /></a>
            </div>
          </article>
          <article className="tool-panel tool-feature tool-gallery">
            <div className="tool-art tool-figure" aria-hidden="true">
              <svg viewBox="0 0 180 180" fill="none" stroke="currentColor" strokeWidth="2">
                <ellipse cx="90" cy="90" rx="80" ry="37" strokeDasharray="4 6" />
                <path d="M60 68 90 51l30 17v40l-30 17-30-17zM60 68l30 17 30-17M90 85v40" strokeWidth="3"/>
                <path d="M16 99c8 33 116 42 148 0l-2 14m2-14-14 4" strokeWidth="3"/>
              </svg>
            </div>
            <h3><Rotate3d />多视图转视频</h3>
            <p>上传单张图片，生成八视图，再用本地 H3 制作旋转视频。</p>
            <div className="tool-actions">
              <a className="tool-open" href={studio + "turntable"}>制作旋转视频 <ArrowUpRight /></a>
            </div>
          </article>
          <article className="tool-panel tool-feature">
            <div className="tool-art tool-figure" aria-hidden="true">
              <svg viewBox="0 0 180 180" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="90" cy="90" r="75" opacity=".32" strokeDasharray="3 6" />
                <ellipse cx="90" cy="90" rx="65" ry="26" transform="rotate(-26 90 90)" />
                <ellipse cx="90" cy="90" rx="63" ry="24" transform="rotate(43 90 90)" opacity=".78" />
                <path d="M90 58 115 89 90 121 65 89Z M65 89h50 M90 58v63" strokeWidth="2.5" />
                <circle cx="43" cy="115" r="5" fill="currentColor" /><circle cx="126" cy="50" r="4" fill="currentColor" />
              </svg>
            </div>
            <h3><Orbit />3D 高斯展示</h3>
            <p>在浏览器中旋转、缩放高斯模型，也可打开自己的 3DGS 文件。</p>
            <div className="tool-actions">
              <a className="tool-open" href="/ai-gaussian/index.html">进入高斯展示 <ArrowUpRight /></a>
            </div>
          </article>
        </div>
      </section>
      <section className="tool-category">
        <GroupTitle index="02" title="技术美术" />
        <div className="tool-panels tool-panels--small">
          <ColorTool />
          <TextureTool />
          <FrameTool />
        </div>
      </section>
    </section>
  );
}
