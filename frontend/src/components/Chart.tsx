import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Path, Line } from "react-native-svg";
import { colors } from "@/src/theme";

export function MiniBarChart({ data, height = 80, color = colors.primary }: { data: number[]; height?: number; color?: string }) {
  const max = Math.max(1, ...data);
  const w = 100;
  const barWidth = w / Math.max(data.length, 1);
  return (
    <View style={[styles.box, { height }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        {data.map((v, i) => {
          const h = (v / max) * (height - 8);
          const x = i * barWidth + barWidth * 0.15;
          const bw = barWidth * 0.7;
          return (
            <Path key={i} d={`M${x},${height - h} h${bw} v${h} h-${bw} Z`} fill={color} opacity={0.85} />
          );
        })}
      </Svg>
    </View>
  );
}

export function MiniLineChart({ data, height = 80, color = colors.primary }: { data: number[]; height?: number; color?: string }) {
  if (data.length === 0) return <View style={[styles.box, { height }]} />;
  const max = Math.max(1, ...data);
  const w = 100;
  const step = w / Math.max(data.length - 1, 1);
  const points = data.map((v, i) => ({ x: i * step, y: height - 8 - (v / max) * (height - 16) }));
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  return (
    <View style={[styles.box, { height }]}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
        <Line x1={0} x2={w} y1={height - 4} y2={height - 4} stroke={colors.borderLight} strokeWidth={0.5} />
        <Path d={d} stroke={color} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: "100%" },
});
