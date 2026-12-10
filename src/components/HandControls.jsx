
import { useEffect, useRef, useState } from 'react';

export default function HandControls({ gestureRef }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [status, setStatus] = useState('Initializing...');
  const [handDetected, setHandDetected] = useState(false);

  useEffect(() => {
    let active = true;
    let stream = null;
    let worker = null;
    let animationId = null;
    let busy = false;
    let lastVideoTime = -1;
    let smoothLandmarks = null;
    let workerReady = false;

    const smoothing = 0.96;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: 320,
            height: 240,
          },
        });

        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        if (!active) return;

        setStatus('Starting detection worker...');
 
         worker = new Worker(
         new URL('./handLandmarker.worker.js', import.meta.url)
          );

        worker.onmessage = (event) => {
          if (!active) return;

          const { type, landmarks, message } = event.data;

          if (type === 'READY') {
             workerReady = true;
            setStatus('Show your hand to SOLARIS');
            return;
          }

          if (type === 'ERROR') {
            busy = false;
            setStatus(`Detection error: ${message}`);
            console.error('SOLARIS worker:', message);
            return;
          }

          if (type === 'RESULT') {
            busy = false;

            if (landmarks) {
             
if (!smoothLandmarks) {
  smoothLandmarks = landmarks.map(point => ({ ...point }));
} else {
  smoothLandmarks = landmarks.map((point, i) => {
    const previous = smoothLandmarks[i];

    const distance = Math.hypot(
      point.x - previous.x,
      point.y - previous.y,
      point.z - previous.z
    );

    // Smooth tiny fluctuations, respond faster to real movement
    const alpha = Math.min(
      0.75,
      Math.max(0.35, distance * 12)
    );

    return {
      x: previous.x + (point.x - previous.x) * alpha,
      y: previous.y + (point.y - previous.y) * alpha,
      z: previous.z + (point.z - previous.z) * alpha,
    };
  });
}

const lm = smoothLandmarks;

// Check whether the four fingers are extended
const indexOpen = lm[8].y < lm[6].y;
const middleOpen = lm[12].y < lm[10].y;
const ringOpen = lm[16].y < lm[14].y;
const pinkyOpen = lm[20].y < lm[18].y;

// Check whether the thumb is spread away from the palm
const thumbSpread = Math.hypot(
  lm[4].x - lm[5].x,
  lm[4].y - lm[5].y
);

const palmWidth = Math.hypot(
  lm[5].x - lm[17].x,
  lm[5].y - lm[17].y
);

const thumbOpen = thumbSpread > palmWidth * 0.8;
// Zoom gestures
const zoomIn =
  thumbOpen && indexOpen && middleOpen && !ringOpen && !pinkyOpen;

const zoomOut =
  thumbOpen && !indexOpen && !middleOpen && !ringOpen && pinkyOpen;

  // Back gesture: closed fist
const isFist =
  !indexOpen &&
  !middleOpen &&
  !ringOpen &&
  !pinkyOpen;

gestureRef.current.back = isFist;

gestureRef.current.zoom = zoomIn ? 'in' : zoomOut ? 'out' : null;

const openPalm =
  indexOpen &&
  middleOpen &&
  ringOpen &&
  pinkyOpen &&
  thumbOpen;
// Peace sign: cursor control
const isPointing =
  indexOpen &&
  middleOpen &&
  !ringOpen &&
  !pinkyOpen &&
  !thumbOpen;

gestureRef.current.pointing = isPointing;

gestureRef.current.pointerPoint = isPointing
  ? { x: lm[8].x, y: lm[8].y }
  : null;


gestureRef.current.hand = smoothLandmarks;
gestureRef.current.openPalm = openPalm;

gestureRef.current.palm = {
  x: (lm[0].x + lm[9].x) / 2,
  y: (lm[0].y + lm[9].y) / 2,
};

              setHandDetected(true);
            } else {
              smoothLandmarks = null;
              gestureRef.current.hand = null;
              gestureRef.current.openPalm = false;
              gestureRef.current.zoom = null;
              gestureRef.current.back = false;
gestureRef.current.palm = null;
              setHandDetected(false);
             gestureRef.current.pointing = false;
gestureRef.current.pointerPoint = null;
            }
          

            drawLandmarks();
          }
        };

        worker.onerror = (error) => {
          busy = false;
          setStatus('Worker failed. Check console.');
          console.error('SOLARIS worker error:', error);
        };

        worker.postMessage({ type: 'INIT' });

        function drawLandmarks() {
          const canvas = canvasRef.current;
          if (!canvas) return;

          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (!smoothLandmarks) return;

          for (const point of smoothLandmarks) {
            ctx.beginPath();
            ctx.arc(
              point.x * canvas.width,
              point.y * canvas.height,
              5,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = '#00ffae';
            ctx.fill();
          }
        }

        function captureFrame() {
          if (!active) return;

          const video = videoRef.current;

          if (
             workerReady &&
            !busy &&
            video?.readyState >= 2 &&
            video.currentTime !== lastVideoTime
          ) {
            lastVideoTime = video.currentTime;
            busy = true;

            createImageBitmap(video)
              .then(bitmap => {
                if (!active || !worker) {
                  bitmap.close();
                  busy = false;
                  return;
                }

                worker.postMessage(
                  {
                    type: 'FRAME',
                    bitmap,
                    timestamp: performance.now(),
                  },
                  [bitmap]
                );
              })
              .catch(error => {
                busy = false;
                console.error('Frame capture error:', error);
              });
          }

          animationId = requestAnimationFrame(captureFrame);
        }

        captureFrame();
      } catch (error) {
        console.error('SOLARIS hand tracking:', error);
        setStatus(error.message || 'Hand tracking failed');
      }
    }

    start();

    return () => {
      active = false;
      cancelAnimationFrame(animationId);
      stream?.getTracks().forEach(track => track.stop());
      worker?.terminate();

      if (gestureRef.current) {
        gestureRef.current.hand = null;
      }
    };
  }, [gestureRef]);

  return (
    <div style={{
      position: 'fixed',
      bottom: 24,
      right: 24,
      width: 240,
      padding: 12,
      zIndex: 2000,
      border: '1px solid rgba(0,220,255,0.4)',
      borderRadius: 12,
      background: 'rgba(3,10,24,0.94)',
      color: '#d9f5ff',
      fontFamily: 'monospace',
    }}>
      <div style={{ marginBottom: 8, fontWeight: 'bold' }}>
        SOLARIS / HAND TRACKING
      </div>

      <div style={{ position: 'relative' }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            width: '100%',
            display: 'block',
            borderRadius: 8,
            transform: 'scaleX(-1)',
          }}
        />

        <canvas
          ref={canvasRef}
          width={320}
          height={240}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transform: 'scaleX(-1)',
            pointerEvents: 'none',
          }}
        />
      </div>

      <div style={{ marginTop: 10 }}>{status}</div>

      <div style={{
        marginTop: 6,
        color: handDetected ? '#00ffae' : '#ffbd65',
      }}>
        {handDetected ? '● HAND DETECTED' : '○ NO HAND DETECTED'}
      </div>
    </div>
  );
}
