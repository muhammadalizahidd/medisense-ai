"use client";

import { useCallback, useState } from "react";

export type DeviceTest = {
  camera: boolean | null;
  microphone: boolean | null;
  /** 0 to 1: the loudest the microphone was while testing; near 0 means it picked up nothing. */
  level: number;
  testing: boolean;
  tested: boolean;
  test: () => Promise<void>;
};

const LISTEN_MS = 1500;

/**
 * Asks for the camera and microphone, listens briefly for sound, then lets go of both. One place
 * for the patient's waiting room and the clinician's room, so they report the same things.
 */
export function useDeviceTest(): DeviceTest {
  const [camera, setCamera] = useState<boolean | null>(null);
  const [microphone, setMicrophone] = useState<boolean | null>(null);
  const [level, setLevel] = useState(0);
  const [testing, setTesting] = useState(false);

  const test = useCallback(async () => {
    setTesting(true);
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setCamera(stream.getVideoTracks().length > 0);
      const hasMic = stream.getAudioTracks().length > 0;
      setMicrophone(hasMic);
      if (hasMic) {
        context = new AudioContext();
        const analyser = context.createAnalyser();
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        let loudest = 0;
        const until = Date.now() + LISTEN_MS;
        while (Date.now() < until) {
          analyser.getByteTimeDomainData(samples);
          for (const s of samples) loudest = Math.max(loudest, Math.abs(s - 128) / 128);
          await new Promise((r) => setTimeout(r, 50));
        }
        setLevel(Math.min(1, loudest));
      }
    } catch {
      setCamera(false);
      setMicrophone(false);
      setLevel(0);
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      await context?.close().catch(() => undefined);
      setTesting(false);
    }
  }, []);

  return { camera, microphone, level, testing, tested: camera !== null, test };
}
