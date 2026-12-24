// The static landscape is cached. Only the rotors are redrawn for each frame.
export function windFarm() {
  const canvas = document.createElement('canvas');
  const backdrop = document.createElement('canvas');
  canvas.width = backdrop.width = 1280;
  canvas.height = backdrop.height = 720;
  let ctx = backdrop.getContext('2d');
  let seed = 132;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function gradient(x,y,X,Y,...colors) {
    const g = ctx.createLinearGradient(x,y,X,Y);
    colors.forEach((c,i) => g.addColorStop(i/(colors.length-1),c));
    return g;
  }
  function poly(fill,...points) {
    ctx.beginPath();
    for (let i=0; i<points.length; i+=2) ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function disc(x,y,r,color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
  }
  ctx.fillStyle=gradient(0,0,0,440,'#4989aa','#9ed1da','#ffdfab');
  ctx.fillRect(0,0,1280,720);
  const glow=ctx.createRadialGradient(265,310,20,265,310,550);
  glow.addColorStop(0,'#fff8cb');
  glow.addColorStop(.35,'#ffe5b777');
  glow.addColorStop(1,'#fff3c300');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,1280,540);
  disc(265,310,39,'#fffde5');
  for(let i=0;i<26;i++){
    const x=random()*1350,y=50+random()*280;
    for(let j=0;j<35;j++){
      ctx.beginPath();
      ctx.ellipse(x+random()*170,y+random()*19,10+random()*56,random()*7,-.055,0,Math.PI*2);
      ctx.fillStyle='#fff6e20b';
      ctx.fill();
    }
  }
  function ridge(y,phase,rough,top,base,trees=0) {
    const curve=x=>y+33*Math.sin(x/207+phase)+13*Math.sin(x/105+phase)
      +rough*(Math.sin(x/28)+.5*Math.cos(x/13)+.2*Math.sin(x/5)+random()*.35);
    const points=[0,720];
    for(let x=0;x<=1280;x+=2) points.push(x,curve(x));
    poly(gradient(0,y-35,0,y+120,top,base),...points,1280,720);
    if(trees) for(let i=0;i<1550;i++){
      const x=random()*1280,h=trees*(.15+random())*(1+.55*Math.sin(x/45)),b=curve(x)+3;
      poly(random()<.5?top:base,x-h*.29,b,x,b-h,x+h*.29,b);
    }
  }
  ridge(391,.2,7,'#839fa1','#efd6ae');
  ridge(426,1.9,5,'#618587','#c6ceac');
  ridge(473,3.2,2,'#416c70','#88a48a',9);
  ridge(528,5,1,'#385c54','#698958',18);
  ridge(560,1,0,'#d6ca72','#78955e');
  ridge(620,3,0,'#91ac54','#305f46');
  ctx.fillStyle=gradient(0,550,0,720,'#dbce86','#d2b873');
  ctx.beginPath();
  ctx.moveTo(865,548);
  ctx.bezierCurveTo(1020,586,510,586,460,720);
  ctx.lineTo(575,720);
  ctx.bezierCurveTo(560,625,1050,589,875,548);
  ctx.fill();
  for(let i=0;i<16000;i++){
    const x=random()*1280,y=548+random()*172;
    ctx.fillStyle=random()<.5?'#ffef861c':'#163d2918';
    ctx.fillRect(x,y,1+random()*6,1+random()*2);
  }
  const turbines=[[95,463,.34],[380,478,.48],[578,503,.68],[1184,476,.57],[887,551,1.08]];
  for (const [x,y,s] of turbines) {
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    poly('#1b423d45',-14,0,14,-4,290,37,275,40);
    poly(gradient(-13,0,15,0,'#fff7c8','#fffefa','#c1ced1','#586f7a'),-14,0,-7,-281,7,-281,14,0);
    poly('#c35c46',-13,-51,13,-51,13,-44,-13,-44);
    ctx.fillStyle=gradient(0,-294,0,-268,'#fffbe2','#8297a2');
    ctx.fillRect(-7,-294,43,21);
    ctx.restore();
  }
  ctx=canvas.getContext('2d',{alpha:false});
  function draw() {
    const time=performance.now()/1000;
    ctx.drawImage(backdrop,0,0);
    turbines.forEach(([x,y,s],index)=>{
      ctx.save();ctx.translate(x,y-283*s);ctx.scale(s*.94,s);
      ctx.rotate(time*(.76+index*.035)+index*1.7);
      for(let b=0;b<3;b++){
        ctx.rotate(Math.PI*2/3);
        poly(gradient(-10,0,10,0,'#fff4cc','#fffefa','#c1d3d9','#748c98'),-5,1,-10,-47,-2,-208,1,-211,9,-52,5,0);
        poly('#d4624a',-3.5,-178,2.5,-178,2,-188,-3,-188);
        poly('#d4624a',-2.6,-197,1.7,-197,1,-211,-2,-208);
      }
      ctx.restore();
      const hub=ctx.createRadialGradient(x-5*s,y-288*s,0,x,y-283*s,14*s);
      hub.addColorStop(0,'#ffffef');hub.addColorStop(1,'#6d8895');
      disc(x,y-283*s,13*s,hub);
    });
  }
  draw();
  const handle=setInterval(draw,1000/24);
  const stream=canvas.captureStream(24);
  return {stream, dispose:()=>clearInterval(handle)};
}
