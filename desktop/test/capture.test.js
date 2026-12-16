const test = require("node:test");
const assert = require("node:assert/strict");
const createCapture = require("../lib/capture");

function media() {
  const track = new EventTarget();
  track.stop = () => {
    track.stopped = true;
  };
  return { track, getTracks: () => [track], getVideoTracks: () => [track] };
}

function setup(t, open, send) {
  const video = { videoWidth: 10, videoHeight: 10, play() {} };
  const ended = [];
  const capture = createCapture({
    video,
    open,
    send,
    onEnd: (name) => ended.push(name),
    readFrame: (hash) => ({ hash: "abc", payload: hash }),
  });
  t.after(capture.stop);
  return { video, capture, ended };
}

test("旧窗口延迟授权时释放旧轨道，不覆盖新窗口", async (t) => {
  const old = media(),
    next = media();
  const pending = Promise.withResolvers();
  const queue = [pending.promise, next];
  const { capture, video, ended } = setup(
    t,
    () => queue.shift(),
    () => 1000,
  );
  const first = capture.start("old");
  await capture.start("new");
  pending.resolve(old);
  await first;
  assert.equal(old.track.stopped, true);
  assert.equal(video.srcObject, next);
  next.track.dispatchEvent(new Event("ended"));
  assert.deepEqual(ended, ["new"]);
  assert.equal(video.srcObject, null);
});

test("重启后忽略旧窗口的结束事件和迟到的帧响应", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const old = media(),
    next = media();
  const queue = [old, next];
  const pending = Promise.withResolvers();
  const frames = [];
  const { capture, ended } = setup(
    t,
    () => queue.shift(),
    (hash) => {
      frames.push(hash);
      return frames.length === 1 ? pending.promise : 1000;
    },
  );
  await capture.start("old");
  await capture.start("new");
  old.track.dispatchEvent(new Event("ended"));
  pending.resolve(500);
  await Promise.resolve();
  t.mock.timers.tick(1000);
  assert.deepEqual(ended, []);
  assert.deepEqual(frames, ["", "", "abc"]);
});

test("暂停期间不发送新帧，恢复后继续采样且不重新请求窗口", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const stream = media();
  const frames = [];
  let opens = 0;
  const { capture } = setup(
    t,
    () => {
      opens++;
      return stream;
    },
    (hash) => {
      frames.push(hash);
      return 1000;
    },
  );
  await capture.start("game");
  capture.setPaused(true);
  t.mock.timers.tick(1000);
  assert.equal(frames.length, 1);
  capture.setPaused(false);
  t.mock.timers.tick(200);
  assert.equal(frames.length, 2);
  assert.equal(opens, 1);
  assert.ok(!stream.track.stopped);
});
