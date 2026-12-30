import { useVideoPlayer, VideoView } from 'expo-video';
import React from 'react';

/** Video giới thiệu sản phẩm, dùng điều khiển phát có sẵn của hệ điều hành. */
export function ProductVideo({ uri, size }: { uri: string; size: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
  });
  return <VideoView player={player} style={{ width: size, height: size, backgroundColor: '#000' }} contentFit="contain" nativeControls />;
}
