import { Composition } from "remotion";
import { Explainer, calculateMetadata, type ExplainerProps } from "./Explainer.tsx";
import { FPS, H, W } from "./theme.ts";
import { BRAND } from "./Brand.tsx";
import { Thumbnail, thumbnailMetadata, type ThumbnailProps } from "./Thumbnail.tsx";
import fixtureMono from "./fixture-mono.json";
import { ThreeShort, ThreeTest, threeShortMetadata, threeTestMetadata } from "./ThreeTest.tsx";

// The app renders this with a project's scenes.json as input props; the fixture is for Studio and smoke tests.
export function Root() {
  return (
    <>
      <Composition
        id="Explainer"
        component={Explainer}
        width={W}
        height={H}
        fps={FPS}
        durationInFrames={300}
        defaultProps={fixtureMono as unknown as ExplainerProps}
        calculateMetadata={calculateMetadata}
      />
      <Composition
        id="Thumbnail"
        component={Thumbnail}
        width={W}
        height={H}
        fps={FPS}
        durationInFrames={300}
        calculateMetadata={thumbnailMetadata}
        defaultProps={{ video: fixtureMono, title: "Why discipline beats motivation" } as unknown as ThumbnailProps}
      />
      <Composition id="ThreeTest" component={ThreeTest} width={1080} height={1920} fps={30} durationInFrames={80} defaultProps={{ part: "1" }} calculateMetadata={threeTestMetadata} />
      <Composition id="ThreeOffice" component={ThreeTest} width={1080} height={1920} fps={30} durationInFrames={780} defaultProps={{ part: "4-12" }} calculateMetadata={threeTestMetadata} />
      {/* the app's preview before the Blender render: the Short the build step last exported */}
      <Composition id="ThreeShort" component={ThreeShort} width={1080} height={1920} fps={30} durationInFrames={1} calculateMetadata={threeShortMetadata} />
      {BRAND.map((b) => <Composition key={b.id} {...b} fps={FPS} durationInFrames={1} />)}
    </>
  );
}
