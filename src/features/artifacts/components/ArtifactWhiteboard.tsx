"use client";

import { boardSchema, parseArtifactData } from "../formats";
import { makeLayer } from "../scene";
import { ArtifactSceneEditor } from "./ArtifactSceneEditor";
import { InvalidArtifact, type ViewerProps } from "./ArtifactViewerCommon";

const colors = { yellow: "#ffeb9d", pink: "#ffd0dd", blue: "#bfdeff", green: "#bcf1d7" };

export function ArtifactWhiteboard({ code, title, locale, onChangeCode }: ViewerProps) {
  const board = parseArtifactData(code, boardSchema);
  if (!board) return <InvalidArtifact kind="whiteboard" locale={locale}/>;
  const layers = board.layers ?? board.cards.map(card =>
    makeLayer("note",card.x,card.y,{text:card.text, fill:colors[card.color]}));
  return <ArtifactSceneEditor variant="board" scene={{width:2400,height:2200,background:"none",layers}}
    locale={locale} title={title} onChange={scene=> {
      const cards = scene.layers.filter(l=>l.type==="note").slice(0,100).map(l=>({
        text:l.text,x:Math.min(2000,l.x),y:Math.min(2000,l.y),
        color:Object.entries(colors).find(([,value])=>value===l.fill)?.[0] ?? "yellow",
      }));
      onChangeCode(JSON.stringify({cards,layers:scene.layers},null,2));
    }}/>;
}
