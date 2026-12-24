import OSS from "ali-oss";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.argv[2];
if (!root) throw new Error("请提供 CharacterStudio 目录");
const read = name => readFile(path.join(root, name));
const manifest = (await read("gallery-assets.txt")).toString().trim().split(/\r?\n/);
const output = "tools/ai-pose/src/lib/hostedImages.json";
const hosted = JSON.parse(await readFile(output, "utf8"));
const env = process.env;
const client = new OSS({
  bucket: env.ALI_OSS_BUCKET,
  region: env.ALI_OSS_REGION || "oss-cn-shanghai",
  endpoint: env.ALI_OSS_ENDPOINT || "oss-cn-shanghai.aliyuncs.com",
  accessKeyId: env.ALI_OSS_ACCESS_KEY_ID,
  accessKeySecret: env.ALI_OSS_ACCESS_KEY_SECRET,
  secure: true,
});
const folders = { character: "characters", costume: "costumes", portrait: "portraits", depth: "depth", "costumes/shisei": "costumes/shisei" };
let uploaded = 0;
let failed = 0;
async function sync() {
  while (manifest.length) {
    const line = manifest.pop();
    const source = line.slice(41);
    const custom = /^img\/open-pose-custom\/(pose|costume|character)\/(originals|images|thumbnails)\/([\w.-]+\.(?:jpg|jpeg|png|webp))$/.exec(source);
    const match = /^(img|thumbs)\/(?:(character|costume|portrait|depth|costumes\/shisei)\/)?([\w.-]+\.(?:jpg|png|webp))$/.exec(source);
    if ((!match && !custom) || hosted[source]) continue;
    const bytes = await read(source).catch(error => {
      if (error.code !== "ENOENT") throw error;
    });
    if (!bytes) continue;
    const hash = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
    if (hash !== line.slice(0, 40)) throw new Error("图片校验失败 " + source);
    const key = custom
      ? `img/ai-pose/open-pose-custom/${custom[1]}/${custom[2]}/${custom[3]}`
      : ["img/ai-pose", folders[match[2]] || "poses", match[1] === "img" ? "originals" : "thumbnails", match[3]].join("/");
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await client.put(key, bytes, { headers: { "x-oss-forbid-overwrite": "true", "Cache-Control": "public,max-age=2592000" } });
        uploaded++;
        hosted[source] = key;
        break;
      } catch (error) {
        if (error.status === 409) {
          const existing = await client.get(key);
          if (bytes.equals(existing.content)) {
            hosted[source] = key;
            break;
          }
        }
        if (attempt === 2) {
          console.error(source, error.code);
          failed++;
        }
      }
    }
  }
}
await Promise.all(Array.from({ length: 8 }, sync));
await writeFile(output, JSON.stringify(Object.fromEntries(Object.entries(hosted).sort()), null, 2) + "\n");
console.log({ uploaded, total: Object.keys(hosted).length, failed });
if (failed) process.exitCode = 1;
