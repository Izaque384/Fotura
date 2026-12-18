"use client";
import {useLayoutEffect,useRef} from "react";
import {animate} from "motion/mini";
import {motion, useReducedMotion} from "motion/react";

let previous: {left:number;width:number;viewport:number}|undefined;
export function ActiveLine(){
 const ref=useRef<HTMLSpanElement>(null);
 const reduced=useReducedMotion();
 useLayoutEffect(()=>{
  const el=ref.current!;
  const {left,width}=el.getBoundingClientRect();
  const last=previous;
  previous={left,width,viewport:innerWidth};
  if(!last||last.viewport!==innerWidth||reduced||!width||last.left===left)return;
  const a=animate(el,{transform:[`translateX(${last.left-left}px) scaleX(${last.width/width})`,"none"]},{duration:.25,ease:[.22,1,.36,1]});
  return ()=>a.cancel();
 },[reduced]);
 return <span aria-hidden ref={ref} style={{position:"absolute",inset:"auto 0 -2px",height:2,background:"currentColor",transformOrigin:"left"}}/>
}
export function ChartBar({height,children}:{height:string;children:React.ReactNode}){
 const reduced=useReducedMotion();
 return <motion.div initial={reduced?false:{height:0}} animate={{height}} transition={{duration:reduced?0:.55,ease:[.22,1,.36,1]}}>{children}</motion.div>
}
export function useDirectoryMotion(){
 const reduced=useReducedMotion();
 return {initial:reduced?false as const:{opacity:0,y:6},animate:{opacity:1,y:0},transition:{duration:reduced?0:.24,ease:[.22,1,.36,1] as const}}
}
