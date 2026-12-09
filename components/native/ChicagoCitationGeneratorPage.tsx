import StyleToolPage from "./StyleToolPage";
import type { NativeRouteProps } from "./registry";

export default function ChicagoCitationGeneratorPage(props: NativeRouteProps) {
  return <StyleToolPage {...props} defaultStyle="chicago" />;
}
