import { execFile } from "node:child_process";
import { Writable } from "node:stream";
import { rasterizeEventInfographicSvg } from "../../lib/event-infographic";

jest.mock("sharp", () => {
  throw new Error("Unsupported CPU: Prebuilt binaries for Linux x64 require v2 microarchitecture");
});

jest.mock("node:child_process", () => ({ execFile: jest.fn() }));

const mockExecFile = execFile as unknown as jest.Mock;
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"/>';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const linuxTest = process.platform === "linux" ? test : test.skip;

describe("infographic rasterizer on legacy Linux CPUs", () => {
  beforeEach(() => { mockExecFile.mockReset(); });

  linuxTest("uses system librsvg when Sharp cannot load, retaining the existing 2x PNG size", async () => {
    let received = "";
    mockExecFile.mockImplementation((_command, _args, _options, callback) => {
      const stdin = new Writable({
        write(chunk, _encoding, done) {
          received += chunk.toString();
          done();
        },
      });
      stdin.on("finish", () => callback(null, png, Buffer.alloc(0)));
      return { stdin };
    });

    await expect(rasterizeEventInfographicSvg(svg)).resolves.toEqual(png);
    expect(received).toBe(svg);
    expect(mockExecFile).toHaveBeenCalledWith(
      "rsvg-convert",
      ["--format=png", "--width=2160", "--height=2700"],
      expect.objectContaining({ encoding: "buffer", timeout: 60_000 }),
      expect.any(Function),
    );
  });

  linuxTest("reports the install command if the system renderer is missing", async () => {
    mockExecFile.mockImplementation((_command, _args, _options, callback) => {
      const error = Object.assign(new Error("spawn rsvg-convert ENOENT"), { code: "ENOENT" });
      process.nextTick(() => callback(error));
      return { stdin: null };
    });

    await expect(rasterizeEventInfographicSvg(svg)).rejects.toThrow(
      "sudo apt install librsvg2-bin",
    );
  });
});
