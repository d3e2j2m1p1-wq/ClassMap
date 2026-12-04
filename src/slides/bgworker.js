// ClassMap Slides: "Remove background" runs here, off the page, so the editor stays smooth.
// U²-Net small (public/ml/u2netp.onnx, Apache 2.0) with onnxruntime-web (MIT), all in this browser.
import * as ort from 'onnxruntime-web/wasm';

ort.env.wasm.numThreads = 1;   // threads need a special page setup (cross-origin isolation); one is fast enough
let session = null;
self.onmessage = async e => {
  const { id, model, input, size } = e.data;
  try {
    if (!session) {
      const res = await fetch(model);
      if (!res.ok) throw new Error('model ' + res.status);
      session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'] });
    }
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, size, size]) });
    const mask = Float32Array.from(out[session.outputNames[0]].data);
    self.postMessage({ id, mask }, [mask.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
