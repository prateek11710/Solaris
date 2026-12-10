
importScripts(
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.js'
);

const { FilesetResolver, HandLandmarker } = Vision;

let landmarker = null;

self.onmessage = async (event) => {
  const { type } = event.data;

  if (type === 'INIT') {
    try {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm'
      );

      landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
      });

      self.postMessage({ type: 'READY' });
    } catch (error) {
      self.postMessage({
        type: 'ERROR',
        message: error.message || 'Initialization failed',
      });
    }
  }

  if (type === 'FRAME') {
    const { bitmap, timestamp } = event.data;

    if (!landmarker) {
      bitmap.close();
      return;
    }

    try {
      const result = landmarker.detectForVideo(bitmap, timestamp);

      self.postMessage({
        type: 'RESULT',
        landmarks: result.landmarks?.[0] || null,
      });
    } catch (error) {
      self.postMessage({
        type: 'ERROR',
        message: error.message || 'Detection failed',
      });
    } finally {
      bitmap.close();
    }
  }
};
