import { Image, type ImageStyle, type StyleProp, type ViewStyle } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import { mediaUrl } from "./api";
function Video({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) { const player = useVideoPlayer(uri); return <VideoView player={player} style={style} contentFit="contain" nativeControls fullscreenOptions={{ enable: true }} />; }
export default function MediaPreview({ uri, style }: { uri: string; style?: StyleProp<ImageStyle> }) { return /\.(mp4|webm)(\?|$)/i.test(uri) ? <Video uri={mediaUrl(uri)!} style={style as StyleProp<ViewStyle>} /> : <Image source={{ uri: mediaUrl(uri) }} style={style} resizeMode="contain" />; }
