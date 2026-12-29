import { buildSub } from './sub-model.ts';

self.onmessage = ({ data: { data, width, height } }: MessageEvent<ImageData>) => {
  const sub = buildSub(data, width, height);
  const transfer = [sub.hull, sub.prop].flatMap(v => [v.cells.buffer, v.paint.buffer, v.normal.buffer]);
  self.postMessage(sub, { transfer });
};
