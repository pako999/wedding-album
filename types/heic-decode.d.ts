declare module "heic-decode" {
  interface HeicDecodeResult {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }

  function decode(options: {
    buffer: Buffer | Uint8Array;
  }): Promise<HeicDecodeResult>;

  export default decode;
}
