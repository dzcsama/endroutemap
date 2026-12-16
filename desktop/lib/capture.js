// 每次启动独占一个会话。异步操作返回时，旧会话只能释放自己的资源。
function createCapture({ video, open, readFrame, send, onEnd }) {
  let current = null;

  function release(media) {
    for (const track of media.getTracks()) track.stop();
  }

  function stop() {
    const session = current;
    current = null;
    if (!session) return;
    clearTimeout(session.timer);
    if (session.media) release(session.media);
    video.srcObject = null;
  }

  function finish(session, error) {
    if (session !== current) return;
    stop();
    onEnd(session.name, error);
  }

  async function tick(session) {
    if (session !== current) return;
    if (session.paused) {
      session.timer = setTimeout(() => tick(session), 200);
      return;
    }
    let delay = 400;
    if (video.videoWidth && video.videoHeight) {
      try {
        const frame = readFrame(session.hash);
        delay = await send(frame.payload) || 1000;
        session.hash = frame.hash;
      } catch {
        session.hash = "";
        delay = 2000;
      }
    }
    if (session === current) session.timer = setTimeout(() => tick(session), delay);
  }

  async function start(name) {
    stop();
    const session = { name, hash: "" };
    current = session;
    try {
      const media = await open();
      if (session !== current) return release(media);
      session.media = media;
      const track = media.getVideoTracks()[0];
      if (!track || track.readyState === "ended") throw new Error("视频轨道不可用");
      track.addEventListener("ended", () => finish(session), { once: true });
      video.srcObject = media;
      await video.play();
      tick(session);
    } catch (error) {
      finish(session, error);
    }
  }

  function setPaused(value) {
    if (current) current.paused = value;
  }
  return { start, stop, setPaused };
}

if (typeof module !== "undefined") module.exports = createCapture;
