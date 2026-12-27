// 每次交付 1024 帧。没有输入时不传输静音块。
class MintSink extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(2048);
    this.index = 0;
    this.active = false;
    this.port.onmessage = ({ data }) => {
      this.active = data;
    };
  }
  process(inputs) {
    const channels = inputs[0];
    if (!this.active || !channels.length) {
      this.index = 0;
      return true;
    }
    const [left, right = left] = channels;
    for (let i = 0; i < left.length; i++) {
      this.samples[this.index++] = left[i];
      this.samples[this.index++] = right[i];
      if (this.index === 2048) {
        this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
        this.samples = new Float32Array(2048);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor("mint-sink", MintSink);
