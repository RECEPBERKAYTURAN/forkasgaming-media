import React from "react";
import { Composition, registerRoot } from "remotion";
import { BirVsX, Props, Veri } from "./BirVsX";
import woxic from "../veri/woxic-1v4.json";

const videolar = [woxic as unknown as Veri];

const Kok: React.FC = () => (
  <>
    {videolar.flatMap((veri) =>
      (["ig", "tt"] as const).map((surum) => (
        <Composition key={veri.id + surum} id={`${veri.id}-${surum}`} component={BirVsX} width={1080} height={1920} fps={30}
          durationInFrames={Math.round(veri.bitis * 30)} defaultProps={{ veri, surum } as Props} />
      )),
    )}
  </>
);
registerRoot(Kok);
