import React, { useCallback, useImperativeHandle, useMemo, useRef, useState, forwardRef } from "react";
import { View, StyleSheet, Text, PanResponder } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, radius } from "@/src/theme";

export type SignaturePadHandle = {
  clear: () => void;
  getPaths: () => string[];
  getDimensions: () => { width: number; height: number };
};

export const SignaturePad = forwardRef<SignaturePadHandle, { height?: number; testID?: string }>(
  function SignaturePad({ height = 220, testID }, ref) {
    const [paths, setPaths] = useState<string[]>([]);
    const [, force] = useState(0);
    const currentRef = useRef<string>("");
    const pointsRef = useRef<{ x: number; y: number }[]>([]);
    const dimensions = useRef({ width: 0, height });
    const pathsRef = useRef<string[]>([]);

    pathsRef.current = paths;

    useImperativeHandle(ref, () => ({
      clear: () => {
        currentRef.current = "";
        pointsRef.current = [];
        setPaths([]);
      },
      getPaths: () => [...pathsRef.current, currentRef.current].filter(Boolean),
      getDimensions: () => ({ width: dimensions.current.width || 320, height: dimensions.current.height }),
    }));

    const buildPath = (pts: { x: number; y: number }[]): string => {
      if (pts.length === 0) return "";
      if (pts.length === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
      let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        d += ` L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
      }
      return d;
    };

    const panResponder = useMemo(
      () =>
        PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onStartShouldSetPanResponderCapture: () => true,
          onMoveShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponderCapture: () => true,
          onPanResponderTerminationRequest: () => false,
          onShouldBlockNativeResponder: () => true,
          onPanResponderGrant: (evt) => {
            const { locationX, locationY } = evt.nativeEvent;
            pointsRef.current = [{ x: locationX, y: locationY }];
            currentRef.current = buildPath(pointsRef.current);
            force((n) => n + 1);
          },
          onPanResponderMove: (evt) => {
            const { locationX, locationY } = evt.nativeEvent;
            pointsRef.current.push({ x: locationX, y: locationY });
            currentRef.current = buildPath(pointsRef.current);
            force((n) => n + 1);
          },
          onPanResponderRelease: () => {
            if (currentRef.current) {
              const finalized = currentRef.current;
              currentRef.current = "";
              pointsRef.current = [];
              setPaths((p) => [...p, finalized]);
            }
          },
          onPanResponderTerminate: () => {
            if (currentRef.current) {
              const finalized = currentRef.current;
              currentRef.current = "";
              pointsRef.current = [];
              setPaths((p) => [...p, finalized]);
            }
          },
        }),
      [],
    );

    return (
      <View
        testID={testID}
        style={[styles.pad, { height }]}
        onLayout={(e) => {
          dimensions.current.width = e.nativeEvent.layout.width;
        }}
        {...panResponder.panHandlers}
      >
        <Svg width="100%" height="100%" pointerEvents="none">
          {paths.map((p, idx) => (
            <Path
              key={idx}
              d={p}
              stroke={colors.textPrimary}
              strokeWidth={2.4}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {!!currentRef.current && (
            <Path
              d={currentRef.current}
              stroke={colors.textPrimary}
              strokeWidth={2.4}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </Svg>
        {paths.length === 0 && !currentRef.current && (
          <View pointerEvents="none" style={styles.placeholder}>
            <Text style={styles.placeholderText}>Sign here</Text>
          </View>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  pad: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
    position: "relative",
  },
  placeholder: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  placeholderText: { color: colors.textTertiary, fontSize: 16, letterSpacing: 1 },
});
