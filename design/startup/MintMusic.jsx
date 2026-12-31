// After Effects 2026 · Mint Music / 字标启动片
// 在空工程中运行。每个字母的笔画、修剪路径、间距与节奏都可以在 AE 中单独调整。
// 源画布透明，正常亮度和暗色界面共用同一套笔画。无外部字体、图片或插件。
(function () {
  if (app.project && (app.project.file || app.project.numItems)) {
    alert("请在空白工程中运行。当前工程未更改。");
    return;
  }
  var project = app.project || app.newProject();
  var base = new File($.fileName).parent.fsName + "/";
  var fps = 60, frames = 82, W = 1664, H = 448;
  var render = new Folder(base + "frames-dark").exists && new Folder(base + "frames-light").exists;
  function rgb(hex) {
    return [parseInt(hex.slice(0,2),16)/255,parseInt(hex.slice(2,4),16)/255,parseInt(hex.slice(4,6),16)/255];
  }
  function k(prop, tick, value, bias) {
    prop.setValueAtTime(tick/fps,value);
    var i = prop.nearestKeyIndex(tick/fps), n = prop.keyInTemporalEase(i).length;
    var a = [], b = [];
    for (var j = 0; j < n; j++) {
      a.push(new KeyframeEase(0,bias || 59));
      b.push(new KeyframeEase(0,bias || 59));
    }
    prop.setTemporalEaseAtKey(i,a,b);
    prop.setInterpolationTypeAtKey(i,KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
    if (prop.isSpatial) {
      prop.setSpatialAutoBezierAtKey(i, false);
      prop.setSpatialContinuousAtKey(i, false);
      var tangent = prop.keyInSpatialTangent(i);
      for (var h=0; h<tangent.length; h++) tangent[h]=0;
      prop.setSpatialTangentsAtKey(i,tangent,tangent);
    }
  }
  // 折线与三次贝塞尔控制点均按字高 100 的字格编排。
  function path(points) {
    var shape = new Shape(), v = [], ins = [], outs = [];
    for (var j=0; j<points.length; j++) {
      var p = points[j];
      if (p.length === 6) {
        var prior = v[v.length-1];
        outs[outs.length-1] = [p[0]-prior[0],p[1]-prior[1]];
        v.push([p[4],p[5]]); ins.push([p[2]-p[4],p[3]-p[5]]);
      } else { v.push(p); ins.push([0,0]); }
      outs.push([0,0]);
    }
    shape.vertices=v; shape.inTangents=ins; shape.outTangents=outs; shape.closed=false;
    return shape;
  }
  var M = [[0,100],[0,0],[45,64],[90,0],[90,100]];
  var characters = [
    ["M",0,0,[[0,27,M]]],
    ["i",122,4,[[1,17,[[0,100],[0,32]]]],true],
    ["n",154,6,[[0,14,[[0,100],[0,32]]],[5,21,[[0,65],[0,44,11,30,30,30],[48,30,55,42,55,62],[55,100]]]]],
    ["t",246,8,[[0,21,[[0,8],[0,77],[0,98,10,105,28,99]]],[7,12,[[-14,33],[25,33]]]]],
    ["M",343,10,[[0,28,M]]],
    ["u",464,13,[[0,23,[[0,32],[0,72],[0,92,9,102,26,102],[43,102,55,88,55,68]]],[8,15,[[55,32],[55,100]]]]],
    ["s",547,15,[[0,24,[[47,38],[36,26,1,26,1,48],[1,69,50,59,50,83],[50,103,16,108,0,93]]]]],
    ["i",625,18,[[0,15,[[0,100],[0,32]]]],true],
    ["c",653,19,[[0,22,[[59,40],[38,19,0,33,0,66],[0,98,37,114,59,91]]]]]
  ];
  function makeComp(theme) {
    var dark = theme === "dark", comp = project.items.addComp("Mint Music - " + (dark ? "Dark" : "Light"), W,H,1,frames/fps,fps);
    comp.bgColor=rgb(dark?"121413":"FAFBFA");
    comp.motionBlur=false;
    for(var i=characters.length-1;i>=0;i--) {
      var d=characters[i],x=(d[1]-356)*2+W/2,t=d[2], y=H/2-100;
      var layer=comp.layers.addShape();
      layer.name=(i<4?"Mint":"Music")+"  /  "+d[0]+"  "+(i+1);
      layer.label=i<4?9:14;
      var root=layer.property("ADBE Root Vectors Group");
      var tr=layer.property("ADBE Transform Group"), pos=tr.property("ADBE Position");
      tr.property("ADBE Scale").setValue([200,200]);
      var accent=rgb(dark?"58E5B6":"008769"), color=i<4?accent:rgb(dark?"F3F6F5":"192321");
      var weight = i<4?19:14;
      // 字距由宽收拢，同一单词的字母依次起落，结尾完整停稳。
      k(pos,t,[x+(i-4)*18,y+(i%2?36:-26)],38);
      k(pos,t+20,[x-(i-4)*1.8,y+(i%2?-3:3)],65);
      k(pos,t+33,[x,y],64);
      k(tr.property("ADBE Opacity"),t,0,32);
      k(tr.property("ADBE Opacity"),t+6,100,42);
      for(var j=0;j<d[3].length;j++) {
        var model=d[3][j], group=root.addProperty("ADBE Vector Group");
        group.name="Stroke " + (j+1);
        var g=group.property("ADBE Vectors Group");
        var line=g.addProperty("ADBE Vector Shape - Group");
        line.property("ADBE Vector Shape").setValue(path(model[2]));
        var stroke=g.addProperty("ADBE Vector Graphic - Stroke");
        stroke.property("ADBE Vector Stroke Color").setValue(color);
        stroke.property("ADBE Vector Stroke Width").setValue(weight);
        stroke.property("ADBE Vector Stroke Line Cap").setValue(2);
        stroke.property("ADBE Vector Stroke Line Join").setValue(2);
        var trim=g.addProperty("ADBE Vector Filter - Trim");
        var end=trim.property("ADBE Vector Trim End");
        k(end,t+model[0],0,30);
        k(end,t+model[0]+model[1],100,72);
      }
      if(d[4]){
        var dot=root.addProperty("ADBE Vector Group");
        dot.name="Dot";
        var dc=dot.property("ADBE Vectors Group");
        var oval=dc.addProperty("ADBE Vector Shape - Ellipse");
        oval.property("ADBE Vector Ellipse Size").setValue([weight+3,weight+3]);
        var fill=dc.addProperty("ADBE Vector Graphic - Fill");
        fill.property("ADBE Vector Fill Color").setValue(i===7?accent:color);
        var dotTr=dot.property("ADBE Vector Transform Group");
        var dp=dotTr.property("ADBE Vector Position"),ds=dotTr.property("ADBE Vector Scale");
        k(dp,t+10,[0,27],30); k(dp,t+19,[0,-11],52); k(dp,t+27,[0,2],43); k(dp,t+34,[0,0],68);
        k(ds,t+10,[0,0],30); k(ds,t+19,[105,105],55); k(ds,t+27,[110,86],46); k(ds,t+34,[100,100],58);
      }
    }
    comp.time=58/fps;
    return comp;
  }
  try {
    if(render) app.beginSuppressDialogs();
    var dark=makeComp("dark"), light=makeComp("light");
    var file=new File(base+"Mint Music.aep");
    if(file.exists) file=new File(base+"Mint Music "+(new Date()).getTime()+".aep");
    project.save(file);
    function enqueue(comp,suffix) {
      var rq=project.renderQueue.items.add(comp), out=rq.outputModule(1), options=out.templates;
      for(var m=0;m<options.length;m++) if(/TIFF/i.test(options[m]) && /Alpha/i.test(options[m])) {
        out.applyTemplate(options[m]);
        out.file=new File(base+"frames-"+suffix+"/Mint-[#####].tif");
        return;
      }
      throw new Error("Missing TIFF Alpha output module");
    }
    if(render) {
      enqueue(dark,"dark"); enqueue(light,"light");
      project.renderQueue.render();
    } else dark.openInViewer();
  } catch(e) {
    if (render) project.save(new File(base+"error-"+e.line+"-"+String(e).replace(/[\\\/:*?"<>|]/g,"-").slice(0,80)+".aep"));
    else alert(String(e)+" at line "+e.line);
  } finally {
    if(render) app.endSuppressDialogs(false);
  }
})();
