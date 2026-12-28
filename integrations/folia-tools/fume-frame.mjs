// SPDX-License-Identifier: AGPL-3.0-only
// 在浮名原镜头选取焦点之后约束取景范围。保留段落间的运镜和尾奏全景。
export function frameBlock(block, viewport, x, y, scale) {
  let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity
  for(const row of block.renderLines){
    if(!(row.width>0))continue
    left=Math.min(left,row.left)
    right=Math.max(right,row.left+row.width)
    top=Math.min(top,row.top)
    bottom=Math.max(bottom,row.top+block.lineHeight)
  }
  if(!Number.isFinite(left))return {x,y,scale}
  const midX=block.x+(left+right)/2
  const midY=block.y+(top+bottom)/2
  const w=right-left+block.fontPx*.36,h=bottom-top+block.fontPx*.3
  // 上下为标题栏与播放条留出空间。短句仍稍微跟随字进度，不从每行的首字开始居中。
  scale=Math.max(.22,Math.min(scale,viewport.width*.81/w,viewport.height*.64/h))
  const dx=Math.max(0,viewport.width*.415/scale-w/2)
  const dy=Math.max(0,viewport.height*.34/scale-h/2)
  const shift=(offset,radius)=>Math.max(-radius,Math.min(radius,offset*.28))
  return {x:midX+shift(x-midX,dx),y:midY+shift(y-midY,dy)+viewport.height*.016/scale,scale}
}
export function patchFume(code,id){
  function edit(from,to){
    if(!code.includes(from))throw Error("浮名源码不匹配 "+id)
    code=code.replace(from,to)
  }
  if(id.endsWith('/fume/fumeCameraStep.ts')){
    edit('if (didRetargetThisFrame) {',[
    'if (focusBlock && !shouldShowOverview) {',
    'const safe = ('+frameBlock.toString()+')(focusBlock,viewport,targetCameraX,targetCameraY,targetCameraScale);',
    'targetCameraX=safe.x; targetCameraY=safe.y; targetCameraScale=safe.scale;',
    '}',
    'const previous = state.mintFrame;',
    'state.mintFrame={time,article,w:viewport.width,h:viewport.height};',
    'if(input.paused || !previous || previous.article!==article || time < previous.time-.08 || Math.abs(time-previous.time)>.45 || previous.w!==viewport.width || previous.h!==viewport.height){',
    'Object.assign(state.camera,{x:targetCameraX,y:targetCameraY,scale:targetCameraScale,focusX:targetCameraX,focusY:targetCameraY,focusScale:targetCameraScale,velocityX:0,velocityY:0,velocityScale:0});',
    'state.retarget.bridgeMode="none";state.retarget.startedAt=time-state.retarget.duration;',
    'return {shouldShowOverview,overviewTextRestoreProgress:shouldShowOverview?1:0};',
    '}',
    'if (didRetargetThisFrame) {'].join('\n'))
  } else if(id.endsWith('/fume/useFumeCanvasStage.ts')){
    edit('lineIndex: driver.getLineIndex(),','paused, lineIndex: driver.getLineIndex(),')
    edit('draw();\n        return () => {','draw();\n        const stopSeek = paused ? currentTime.on("change",()=>{window.cancelAnimationFrame(frameId);frameId=window.requestAnimationFrame(draw)}) : null;\n        return () => {\n            stopSeek?.();')
  }else return
  return code
}
