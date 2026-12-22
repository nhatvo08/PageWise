import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DOMParser } from "linkedom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ArtifactPreviewBody, buildArtifactRefinePrompt, buildVersionedStudioArtifacts,
  chartScale, chartSchema, chartTypes, chartWarning, designTemplate, detectStudioArtifactsInMarkdown,
  fitText, makeLayer, overflows, readChartTable, reorderChart, restyle, sceneSchema, toSvg,
} from "@/features/artifacts";
import { buildStudioFormatHint } from "@/features/artifacts/server";

const chart = { labels:["Jan","Feb","Mar"], values:[-5,7,2], name:"A",
  series:[{name:"B",values:[-2,-3,4]},{name:"C",values:[3,2,-8]}] };

describe("Visual artifacts",()=>{
  beforeEach(()=>{vi.stubGlobal("React",React);});
  afterEach(()=>{vi.unstubAllGlobals();});

  it("keeps rows aligned, accepts series-only JSON, and bounds every column",()=>{
    const {labels,series}=chart;
    const parsed=chartSchema.parse({labels,series});
    expect(parsed.values).toEqual(series[0].values);
    expect(reorderChart(parsed,[2,1])).toMatchObject({labels:["Mar","Feb"],values:[4,-3],series:[{values:[-8,2]}]});
    expect(chartSchema.safeParse({...chart,series:[{name:"B",values:[1]}]}).success).toBe(false);
    expect(chartSchema.safeParse({...chart,series:Array(8).fill(series[0])}).success).toBe(false);
    expect(chartSchema.safeParse({labels}).success).toBe(false);
    expect(chartSchema.safeParse({...chart,target:Infinity}).success).toBe(false);
  });

  it("imports complete Excel and quoted CSV tables and rejects missing data",()=>{
    expect(readChartTable("Month\tA\tB\n01\t-1.5\t2\n02\t3\t4")).toEqual({
      labels:["01","02"],columns:[{name:"A",values:[-1.5,3]},{name:"B",values:[2,4]}],
    });
    expect(readChartTable('Label,A\n"Q1, Q2",0')?.labels).toEqual(["Q1, Q2"]);
    expect(readChartTable("Label,A,B\nOne,,2")).toBeNull();
    expect(readChartTable("Label,A\n"+"One,2\n".repeat(101))).toBeNull();
  });

  it("stacks both signs from zero and includes targets in the axis domain",()=>{
    const {bands,ticks,ratio}=chartScale({...chart,type:"stacked",target:15});
    expect(bands[1]).toEqual([{start:-5,end:-7},{start:0,end:-3},{start:2,end:6}]);
    expect(bands[2]).toEqual([{start:0,end:3},{start:7,end:9},{start:0,end:-8}]);
    expect(ticks[0]).toBeLessThanOrEqual(-8);
    expect(ratio(15)).toBeLessThanOrEqual(1);
    expect(chartScale({type:"line",labels:["x"],values:[0]}).ratio(0)).toBe(0);
  });

  it("refuses misleading radial plots without dropping the source data",()=>{
    expect(chartWarning({...chart,type:"pie"})).toBeTruthy();
    expect(chartWarning({labels:["A"],values:[0],type:"donut"})).toBeTruthy();
    expect(chartWarning({...chart,type:"radar"})).toBeTruthy();
  });

  it.each(chartTypes)("renders %s with a standalone SVG and finite coordinates",type=>{
    const code=JSON.stringify({type,labels:chart.labels,values:[1,0,4],unit:"kg",source:"Survey"});
    const [artifact]=buildVersionedStudioArtifacts(detectStudioArtifactsInMarkdown(["```chart",code,"```"].join("\n")));
    const html=renderToStaticMarkup(createElement(ArtifactPreviewBody,{artifact,code,locale:"en",strictCsp:true}));
    expect(html).toContain('role="img"');
    expect(html).toContain("Survey");
    expect(html).not.toMatch(/NaN|Infinity|role="alert"/);
  });

  it.each(["en","vi"] as const)("parses the actual %s AI examples and round trips design edits",locale=>{
    vi.stubGlobal("DOMParser",DOMParser);
    const examples=buildStudioFormatHint(locale).split("\n").filter(line=>/^(design|chart) \{/.test(line));
    expect(examples).toHaveLength(2);
    const [chartArtifact,design]=buildVersionedStudioArtifacts(detectStudioArtifactsInMarkdown(
      examples.map(line=>"```"+line.replace(" {",' title="Example" id="sample"\n{')+"\n```").join("\n")));
    expect(chartSchema.parse(JSON.parse(chartArtifact.code)).series).toHaveLength(1);
    expect(design.kind).toBe("svg");
    expect(design.code).toContain("data-pw-layer");
    const latestCode=toSvg(designTemplate("process","Quy trình 3 bước",locale));
    const prompt=buildArtifactRefinePrompt({artifact:design,instruction:"Improve",latestCode,locale});
    expect(prompt).toContain("```design");
    expect(prompt).not.toContain("data-pw-layer");
    const [edited]=detectStudioArtifactsInMarkdown(prompt);
    expect(edited).toMatchObject({kind:"svg",artifactKey:"sample",code:latestCode});
  });

  it("streams incomplete designs and keeps malformed input available for repair",()=>{
    const source='```design id="card"\n{"width":100,"layers":[';
    expect(detectStudioArtifactsInMarkdown(source,{allowUnclosed:true})[0]).toMatchObject({isStreaming:true,kind:"svg"});
    expect(detectStudioArtifactsInMarkdown(source+"\n```")[0]).toMatchObject({kind:"code",codeLang:"json"});
  });

  it("fits text, preserves locked layers and validates each layout",()=>{
    const text=makeLayer("text",10,10,{w:220,h:80,size:72,text:"Learning in small steps"});
    expect(overflows(text)).toBe(true);
    expect(overflows(fitText(text))).toBe(false);
    for (const layout of ["process","story","cover","quote","banner","poster","square","blank"] as const) {
      const scene=designTemplate(layout,"Learning in small steps","vi");
      scene.layers.push({...text,locked:true});
      const next=restyle(scene,"studioNight");
      expect(next.layers.at(-1)).toEqual(scene.layers.at(-1));
      expect(sceneSchema.safeParse(next).success).toBe(true);
    }
  });
});
