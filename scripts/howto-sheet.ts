// Looks at a "how to build" Short without rendering it: contact sheets of its world in projects/<id>/stills/.
//   npx tsx scripts/howto-sheet.ts <project id> [every nth frame = 15] [scale = 0.25]
import { dir, load } from "../server/project.ts";
import { lookAt } from "../server/bots/howto.ts";
import { bundleFor, dropBundle, propsOf } from "../server/bots/remotion.ts";
import { readVoiced } from "../server/bots/voice.ts";

async function main([id, every = "15", scale = "0.25"]: string[]) {
  const serveUrl = await bundleFor(dir(id));
  try {
    console.log(JSON.stringify(await lookAt(id, propsOf(readVoiced(id), id, [], load(id).layout), serveUrl, () => {}, new AbortController().signal, Number(every), Number(scale)), null, 1));
  } finally {
    dropBundle(serveUrl);
  }
}
void main(process.argv.slice(2));
