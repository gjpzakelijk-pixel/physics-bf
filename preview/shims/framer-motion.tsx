// PREVIEW-ONLY stand-in for framer-motion: renders plain elements with a CSS enter animation.
import { createElement, forwardRef, type ReactNode } from 'react';
const STRIP = ['initial', 'animate', 'exit', 'transition', 'layout', 'layoutId', 'whileTap', 'whileHover', 'variants'];
const cache: Record<string, any> = {};
export const motion: any = new Proxy({}, {
  get(_, tag: string) {
    if (!cache[tag]) {
      cache[tag] = forwardRef<any, any>((props, ref) => {
        const rest: any = {};
        for (const k of Object.keys(props)) if (!STRIP.includes(k)) rest[k] = props[k];
        if (props.initial && !props.layoutId) rest.className = `${props.className ?? ''} fm-in`;
        return createElement(tag, { ...rest, ref });
      });
    }
    return cache[tag];
  },
});
export function AnimatePresence({ children }: { children?: ReactNode; mode?: string }) { return <>{children}</>; }
